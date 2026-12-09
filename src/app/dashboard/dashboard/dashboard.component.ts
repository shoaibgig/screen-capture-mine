import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../core/auth';
import { Claim, Party } from '../../core/models';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';
import { RE, addDays, cleanPhone, isoFromDmy, todayIso } from '../../core/util';
import { DiariesComponent } from '../../shared/diaries/diaries.component';

const STATUSES = ['Not initiated', 'Initiated', 'Received', 'Completed'] as const;
@Component({
  selector: 'sc-dashboard',
  imports: [FormsModule, RouterLink, DiariesComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  readonly store = inject(Store);
  private toast = inject(Toast);
  private router = inject(Router);
  readonly auth = inject(Auth);
  /** Adjusters only see their own context, so the adjuster filter/column is for admins. */
  readonly showAdj = computed(() => this.auth.has('Party Admin'));
  /** Why an Adjuster sees no claims at all (empty-state message). */
  readonly noAccess = computed(() => {
    const u = this.auth.user();
    return u?.role === 'Adjuster' && !u.allGroups && !u.access.length;
  });
  readonly statuses = STATUSES;
  q = '';
  fGroup = '';
  fPolicy = '';
  fAdj = '';
  fStatus = '';
  fDate = '';
  dFrom = '';
  dTo = '';
  size = 25;
  readonly page = signal(1);
  readonly sel = signal<Record<string, boolean>>({});
  readonly bulkOpen = signal(false);
  readonly bulkResult = signal<{ sent: number; failed: number; skipped: number } | null>(null);
  readonly contact = signal<{ c: Claim; i: number } | null>(null);
  cMob = '';
  cEmail = '';
  cErr = '';
  min = Math.min;
  chip(p: Party) {
    return (
      ({ 'Not initiated': 's-ni', Initiated: 's-in', Received: 's-rc', Completed: 's-co' } as any)[
        p.status
      ] ?? 's-ni'
    );
  }
  readonly tiles = computed(() => {
    const all = this.auth.claims().flatMap((c) => c.parties);
    return [
      { k: 'Not initiated', label: 'Not initiated' },
      { k: 'Initiated', label: 'Initiated · awaiting party' },
      { k: 'Received', label: 'Received · needs review' },
      { k: 'Completed', label: 'Completed' },
    ].map((t) => ({ ...t, n: all.filter((p) => p.status === t.k).length }));
  });
  adjusters() {
    return [
      ...new Set(
        this.auth
          .claims()
          .map((c) => c.adj)
          .filter(Boolean),
      ),
    ];
  }
  active() {
    return [this.q, this.fGroup, this.fPolicy, this.fAdj, this.fStatus, this.fDate].filter(Boolean)
      .length;
  }
  rows() {
    const q = this.q.toLowerCase(),
      from = this.fDate === 'custom' ? this.dFrom : this.fDate ? addDays(-+this.fDate) : '',
      to = this.fDate === 'custom' ? this.dTo : this.fDate ? todayIso() : '';
    return this.auth
      .claims()
      .filter(
        (c) =>
          (!q ||
            [c.file, c.claim, c.rego, ...c.parties.map((p) => p.name + ' ' + p.rego)]
              .join(' ')
              .toLowerCase()
              .includes(q)) &&
          (!this.fGroup || c.group + '|' + c.brand === this.fGroup) &&
          (!this.fPolicy || c.policy === this.fPolicy) &&
          (!this.fAdj || c.adj === this.fAdj) &&
          (!this.fStatus || c.parties.some((p) => p.status === this.fStatus)) &&
          (!from || isoFromDmy(c.lossDate) >= from) &&
          (!to || isoFromDmy(c.lossDate) <= to),
      );
  }
  pages() {
    return Math.max(1, Math.ceil(this.rows().length / this.size));
  }
  pageRows() {
    return this.rows().slice((this.page() - 1) * this.size, this.page() * this.size);
  }
  clear() {
    this.q =
      this.fGroup =
      this.fPolicy =
      this.fAdj =
      this.fStatus =
      this.fDate =
      this.dFrom =
      this.dTo =
        '';
    this.page.set(1);
  }
  selIds() {
    return Object.keys(this.sel()).filter((k) => this.sel()[k]);
  }
  toggle(id: string, on: boolean) {
    this.sel.update((s) => ({ ...s, [id]: on }));
  }
  allOnPage() {
    const r = this.pageRows();
    return r.length > 0 && r.every((c) => this.sel()[c.id]);
  }
  toggleAll(on: boolean) {
    const s = { ...this.sel() };
    this.pageRows().forEach((c) => (s[c.id] = on));
    this.sel.set(s);
  }
  bulk() {
    let toSend = 0,
      skipped = 0;
    this.selIds().forEach((id) =>
      this.store
        .claim(id)!
        .parties.forEach((p) => (p.status === 'Not initiated' ? toSend++ : skipped++)),
    );
    return { toSend, skipped };
  }
  runBulk() {
    let sent = 0,
      failed = 0;
    const skipped = this.bulk().skipped;
    this.selIds().forEach((id) =>
      this.store.claim(id)!.parties.forEach((p, i) => {
        if (p.status !== 'Not initiated') return;
        this.store.initiate(id, i) ? failed++ : sent++;
      }),
    );
    this.bulkOpen.set(false);
    this.sel.set({});
    this.bulkResult.set({ sent, failed, skipped });
    this.toast.show(
      `${sent} requests sent${failed ? `, ${failed} failed` : ''}.`,
      failed ? 'info' : 'ok',
    );
  }
  initOne(c: Claim, i: number) {
    const e = this.store.initiate(c.id, i);
    e
      ? this.toast.show(
          `Request not sent: ${e.toLowerCase()}. Add contact details to send.`,
          'err',
          6000,
        )
      : this.toast.show(`Request sent to ${c.parties[i].role} on ${c.file}.`);
  }
  openContact(c: Claim, i: number) {
    this.cMob = c.parties[i].mobile;
    this.cEmail = c.parties[i].email;
    this.cErr = '';
    this.contact.set({ c, i });
  }
  saveContact() {
    const { c, i } = this.contact()!;
    const m = cleanPhone(this.cMob),
      e = this.cEmail.trim();
    if (!m && !e) {
      this.cErr = 'Enter a mobile or an email.';
      return;
    }
    if (m && !RE.mobile.test(m)) {
      this.cErr = 'Mobile must be 10 digits starting with 04.';
      return;
    }
    if (e && !RE.email.test(e)) {
      this.cErr = 'Enter a valid email address.';
      return;
    }
    const err = this.store.addContact(c.id, i, m, e);
    this.contact.set(null);
    err
      ? this.toast.show(`Still not sent: ${err}.`, 'err')
      : this.toast.show(`Contact saved and request sent to ${c.parties[i].role}.`);
  }
}
