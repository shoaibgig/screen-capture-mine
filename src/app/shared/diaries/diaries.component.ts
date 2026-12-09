import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Auth } from '../../core/auth';
import { Diary } from '../../core/models';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';
import { dmy, todayIso } from '../../core/util';

type Tab = 'overdue' | 'today' | 'upcoming' | 'open' | 'done';
/** Diaries list used on the dashboard (all claims) and on a claim's Diaries tab (claimId set). */
@Component({
  selector: 'sc-diaries',
  imports: [FormsModule, RouterLink],
  templateUrl: './diaries.component.html',
  styleUrl: './diaries.component.scss',
})
export class DiariesComponent {
  claimId = input<string | null>(null);
  readonly store = inject(Store);
  readonly auth = inject(Auth);
  private toast = inject(Toast);
  readonly today = todayIso();
  dmy = dmy;
  type = '';
  readonly tab = signal<Tab>('open');
  readonly form = signal<Partial<Diary> | null>(null);
  readonly done = signal<Diary | null>(null);
  readonly del = signal<Diary | null>(null);
  readonly view = signal<Diary | null>(null);
  fe: Record<string, string> = {};
  origDue = '';
  reason = '';
  repeat = 'Does not repeat';
  outcome = '';
  outErr = false;
  private base = computed(() =>
    this.store
      .diaries()
      .filter(
        (d) =>
          this.auth.claimIds().has(d.claimId) && (!this.claimId() || d.claimId === this.claimId()),
      ),
  );
  state(x: Diary) {
    return !x.open
      ? 'Done'
      : x.due < this.today
        ? 'Overdue'
        : x.due === this.today
          ? 'Due today'
          : 'Upcoming';
  }
  cls(x: Diary) {
    return ({ Overdue: 's-err', 'Due today': 's-rc', Upcoming: 's-ni', Done: 's-co' } as any)[
      this.state(x)
    ];
  }
  readonly tabs = computed(() => {
    const o = this.base().filter((d) => d.open),
      c = (k: string) => o.filter((d) => this.state(d) === k).length;
    return this.claimId()
      ? [
          { k: 'open' as Tab, label: `Open (${o.length})` },
          { k: 'done' as Tab, label: `Completed (${this.base().length - o.length})` },
        ]
      : [
          { k: 'open' as Tab, label: `All open (${o.length})` },
          { k: 'overdue' as Tab, label: `Overdue (${c('Overdue')})` },
          { k: 'today' as Tab, label: `Due today (${c('Due today')})` },
          { k: 'upcoming' as Tab, label: `Upcoming (${c('Upcoming')})` },
          { k: 'done' as Tab, label: `Completed (${this.base().length - o.length})` },
        ];
  });
  readonly summary = computed(() => {
    const o = this.base().filter((d) => d.open);
    return `${o.length} open · ${o.filter((d) => this.state(d) === 'Overdue').length} overdue`;
  });
  list() {
    const t = this.tab();
    const m: any = { overdue: 'Overdue', today: 'Due today', upcoming: 'Upcoming' };
    return this.base()
      .filter(
        (d) =>
          (!this.type || d.type === this.type) &&
          (t === 'done' ? !d.open : d.open && (t === 'open' || this.state(d) === m[t])),
      )
      .sort((a, b) => (t === 'done' ? b.due.localeCompare(a.due) : a.due.localeCompare(b.due)));
  }
  file(id: string) {
    return this.store.claim(id)?.file || id;
  }
  owners() {
    return this.store
      .users()
      .filter(
        (u) =>
          u.status === 'Active' && u.role === 'Adjuster' && u.orgId === this.auth.user()?.orgId,
      )
      .map((u) => `${u.first} ${u.last}`)
      .concat('Recoveries team');
  }
  partiesOf(id?: string) {
    return (this.store.claim(id || '')?.parties || []).map((p) => p.role);
  }
  openAdd() {
    this.fe = {};
    this.repeat = 'Does not repeat';
    this.form.set({
      claimId: this.claimId() || '',
      title: '',
      due: '',
      owner: this.auth.name(),
      party: '—',
      note: '',
    });
  }
  startEdit(x: Diary) {
    this.fe = {};
    this.reason = '';
    this.origDue = x.due;
    this.form.set({ ...x });
  }
  saveForm() {
    const f = this.form()!;
    this.fe = {};
    if (!f.claimId) this.fe['claim'] = 'Choose the claim this diary is for.';
    if (!(f.title || '').trim() || f.title!.trim().length < 3)
      this.fe['title'] = 'Enter what needs doing (at least 3 characters).';
    if (!f.due) this.fe['due'] = 'Choose a due date.';
    else if (!f.id && f.due < this.today) this.fe['due'] = 'The due date can’t be in the past.';
    if (f.id && f.due! > this.origDue && !this.reason.trim())
      this.fe['reason'] = 'Add a reason for moving the due date later.';
    if (Object.keys(this.fe).length) return;
    this.store.mut((s) => {
      if (f.id) {
        const d = s.diaries.find((x) => x.id === f.id)!;
        if (d.due !== f.due)
          d.hist.push(
            `Due date moved ${dmy(d.due)} → ${dmy(f.due!)} by ${this.auth.name()}${this.reason ? ': ' + this.reason : ''}`,
          );
        if (d.owner !== f.owner) d.hist.push(`Owner changed ${d.owner} → ${f.owner}`);
        Object.assign(d, {
          title: f.title!.trim(),
          due: f.due,
          owner: f.owner,
          party: f.party,
          note: f.note,
        });
      } else
        s.diaries.push({
          id: Date.now(),
          claimId: f.claimId!,
          title: f.title!.trim(),
          due: f.due!,
          type: 'Manual',
          source: 'Added by ' + this.auth.name(),
          party: f.party || '—',
          owner: f.owner || this.auth.name(),
          note: [
            f.note,
            this.repeat !== 'Does not repeat' ? 'Repeats ' + this.repeat.toLowerCase() : '',
          ]
            .filter(Boolean)
            .join(' · '),
          open: true,
          hist: [],
        });
    });
    this.toast.show(
      f.id
        ? 'Diary updated. Changes are recorded in its history.'
        : `Diary added, due ${dmy(f.due!)}.`,
    );
    this.form.set(null);
  }
  startDone(x: Diary) {
    this.outcome = '';
    this.outErr = false;
    this.done.set(x);
  }
  complete() {
    const x = this.done()!;
    if (this.outcome.trim().length < 3) {
      this.outErr = true;
      return;
    }
    this.store.mut((s) => {
      const d = s.diaries.find((q) => q.id === x.id)!;
      d.open = false;
      d.outcome = this.outcome.trim();
      d.by = `${this.auth.name()} · ${dmy(this.today)}`;
    });
    this.done.set(null);
    this.toast.show('Diary completed.');
  }
  remove(x: Diary) {
    this.store.mut((s) => (s.diaries = s.diaries.filter((d) => d.id !== x.id)));
    this.del.set(null);
    this.toast.show('Diary deleted.', 'info');
  }
}
