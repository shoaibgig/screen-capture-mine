import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../core/auth';
import { DashState } from '../../core/dash-state';
import { Flash } from '../../core/flash';
import { Claim, Party } from '../../core/models';
import { Requests } from '../../core/requests';
import { Store, list } from '../../core/store';
import { addDays, dmy, isoFromDmy, todayIso } from '../../core/util';
import { AddContactComponent } from '../../shared/add-contact/add-contact.component';
import { ConfirmComponent } from '../../shared/confirm/confirm.component';
import { DateRangeComponent } from '../../shared/date-range/date-range.component';
import { MultiSelectComponent } from '../../shared/multi-select/multi-select.component';
import { SendDialogComponent } from '../../shared/send-dialog/send-dialog.component';

const KEY = 'sc';
const CARDS = ['All parties', 'Not sent', 'Sent', 'Failed', 'Submitted', 'Approved'] as const;
const SORTS = ['File number', 'Claim number', 'Loss date', 'Referral date', 'Adjuster'] as const;
interface View {
  from: string;
  to: string;
  q: string;
  fGroup: string[];
  fBrand: string[];
  fAdj: string[];
  fChan: string[];
  lFrom: string;
  lTo: string;
  card: string;
  sort: string;
  asc: boolean;
  size: number;
  page: number;
}
const fresh = (): View => ({
  from: addDays(-29), to: todayIso(), q: '', fGroup: [], fBrand: [], fAdj: [], fChan: [],
  lFrom: '', lTo: '', card: 'All parties', sort: 'File number', asc: false, size: 25, page: 1,
});
/** ISO referral date; claims made before referral dates existed fall back to the created date. */
export const refIso = (c: Claim) =>
  c.referral && /^\d{4}-/.test(c.referral) ? c.referral : isoFromDmy(c.referral || c.created);
const compact = (s: string) => s.toLowerCase().replace(/\s+/g, '');

import { PagerComponent } from '../../shared/pager/pager.component';
import { SortThComponent } from '../../shared/sort-th/sort-th.component';
@Component({
  selector: 'sc-sc-dashboard',
  imports: [PagerComponent, SortThComponent, FormsModule, RouterLink, DateRangeComponent, MultiSelectComponent, SendDialogComponent, AddContactComponent, ConfirmComponent],
  templateUrl: './sc-dashboard.component.html',
  styleUrl: './sc-dashboard.component.scss',
})
export class ScDashboardComponent implements OnDestroy {
  readonly store = inject(Store);
  readonly auth = inject(Auth);
  readonly req = inject(Requests);
  private flash = inject(Flash);
  private ds = inject(DashState);
  private router = inject(Router);
  readonly cards = CARDS;
  readonly sorts = SORTS;
  readonly v = signal<View>(this.initial());
  readonly sel = signal<Record<string, boolean>>({});
  readonly dlg = signal<{ kind: 'send' | 'again' | 'add'; c: string; i: number } | null>(null);
  readonly bulkOpen = signal(false);
  readonly banner = signal('');
  min = Math.min;

  private initial(): View {
    const st = this.router.getCurrentNavigation()?.extras.state as { fresh?: boolean } | undefined;
    if (st?.fresh) this.ds.clear(KEY);
    return this.ds.get<View>(KEY) ?? fresh();
  }
  ngOnDestroy() {
    this.ds.set(KEY, this.v());
  }
  set<K extends keyof View>(k: K, val: View[K]) {
    this.v.update((x) => ({ ...x, [k]: val, ...(k === 'page' || k === 'sort' || k === 'asc' ? {} : { page: 1 }) }));
    this.sel.set({});
  }
  setRange(from: string, to: string) {
    this.v.update((x) => ({ ...x, from, to, page: 1 }));
    this.sel.set({});
  }
  setLoss(lFrom: string, lTo: string) {
    this.v.update((x) => ({ ...x, lFrom, lTo, page: 1 }));
    this.sel.set({});
  }

  // ---------- data ----------
  /** Allocated claims the user can see, within the Referral date range. */
  readonly base = computed(() => {
    const { from, to } = this.v();
    return this.auth.claims().filter((c) => !!c.adj && refIso(c) >= from && refIso(c) <= to);
  });
  readonly counts = computed(() => {
    const ps = this.base().flatMap((c) => c.parties);
    const n = (s: string) => ps.filter((p) => p.status === s).length;
    return {
      'All parties': ps.length,
      'Not sent': n('Not sent'), Sent: n('Sent'), Failed: n('Failed'), Submitted: n('Submitted'), Approved: n('Approved'),
      missing: ps.filter((p) => p.status === 'Not sent' && this.req.noContact(p)).length,
      expired: ps.filter((p) => this.req.linkExpired(p)).length,
    };
  });
  hint(k: string) {
    const c = this.counts();
    if (k === 'Not sent') return c.missing ? `${c.missing} missing contact details` : '';
    if (k === 'Sent') return c.expired ? `${c.expired} links expired` : '';
    if (k === 'Failed') return 'Needs action';
    if (k === 'Submitted') return 'Waiting for review';
    return '';
  }
  count(k: string) {
    return (this.counts() as Record<string, number>)[k];
  }
  readonly groupOpts = computed(() => [...new Set(this.auth.claims().map((c) => c.group))].sort());
  readonly brandOpts = computed(() => {
    const g = this.v().fGroup;
    return [...new Set(this.auth.claims().filter((c) => g.includes(c.group)).map((c) => c.brand))].sort();
  });
  readonly adjOpts = computed(() => {
    if (!this.auth.can('Reallocate claim')) return [this.auth.name()];
    return [...new Set(this.auth.claims().map((c) => c.adj).filter(Boolean))].sort();
  });
  /** Whether a party matches the party-level criteria (search, channel filter, selected card). */
  private partyOk(c: Claim, p: Party, v: View) {
    const q = v.q.trim().toLowerCase(),
      qc = compact(q);
    const claimHit = !q || (c.file + ' ' + c.claim).toLowerCase().includes(q);
    const partyHit =
      !q ||
      claimHit ||
      [p.rego, p.name, p.mobile, p.email].some((x) => (x || '').toLowerCase().includes(q) || compact(x || '').includes(qc));
    const ch = this.req.channel(p).text;
    const chanOk = !v.fChan.length || v.fChan.some((x) => (x === 'None available' ? ch === x : ch.includes(x)));
    const cardOk = v.card === 'All parties' || p.status === v.card;
    return partyHit && chanOk && cardOk;
  }
  private hlActive(v: View) {
    return !!v.q.trim() || v.fChan.length > 0 || v.card !== 'All parties';
  }
  readonly rows = computed(() => {
    const v = this.v();
    const dir = v.asc ? 1 : -1;
    const key = (c: Claim) =>
      v.sort === 'Claim number' ? c.claim.toLowerCase()
      : v.sort === 'Loss date' ? isoFromDmy(c.lossDate)
      : v.sort === 'Referral date' ? refIso(c)
      : v.sort === 'Adjuster' ? c.adj.toLowerCase()
      : c.file;
    return this.base()
      .filter(
        (c) =>
          (!v.fGroup.length || v.fGroup.includes(c.group)) &&
          (!v.fBrand.length || v.fBrand.includes(c.brand)) &&
          (!v.fAdj.length || v.fAdj.includes(c.adj)) &&
          (!v.lFrom || isoFromDmy(c.lossDate) >= v.lFrom) &&
          (!v.lTo || isoFromDmy(c.lossDate) <= v.lTo) &&
          c.parties.some((p) => this.partyOk(c, p, v)),
      )
      .sort((a, b) => (key(a) < key(b) ? -dir : key(a) > key(b) ? dir : a.file < b.file ? 1 : -1));
  });
  readonly pages = computed(() => Math.max(1, Math.ceil(this.rows().length / this.v().size)));
  readonly pageRows = computed(() => {
    const v = this.v();
    return this.rows().slice((v.page - 1) * v.size, v.page * v.size);
  });
  highlight(c: Claim, p: Party) {
    const v = this.v();
    return this.hlActive(v) && this.partyOk(c, p, v);
  }
  filtersOn() {
    const v = this.v();
    return !!v.q || v.fGroup.length || v.fBrand.length || v.fAdj.length || v.fChan.length || v.lFrom || v.lTo || v.card !== 'All parties';
  }
  clear() {
    this.v.update((x) => ({ ...fresh(), from: x.from, to: x.to, sort: x.sort, asc: x.asc, size: x.size }));
    this.sel.set({});
  }
  sortBy(k: string) {
    const v = this.v();
    this.v.update((x) => (v.sort === k ? { ...x, asc: !x.asc } : { ...x, sort: k, asc: true }));
  }
  fmtDate(s: string) {
    return s;
  }
  refDmy(c: Claim) {
    return dmy(refIso(c));
  }

  // ---------- bulk send ----------
  skipReason(c: Claim, p: Party): string {
    if (p.status === 'Sent' || p.status === 'Failed') return this.req.noContact(p) ? 'No mobile or email' : 'Already sent';
    if (p.status === 'Submitted' || p.status === 'Approved') return 'Submitted or approved';
    if (this.req.noContact(p)) return 'No mobile or email';
    return this.store.noChannelReason(p) ? 'No channel available' : '';
  }
  canSelect(c: Claim) {
    return c.parties.some((p) => !this.skipReason(c, p));
  }
  readonly selIds = computed(() => Object.keys(this.sel()).filter((k) => this.sel()[k]));
  readonly bulk = computed(() => {
    const reasons: Record<string, number> = {};
    let send = 0;
    this.selIds().forEach((id) =>
      this.store.claim(id)?.parties.forEach((p) => {
        const r = this.skipReason(this.store.claim(id)!, p);
        r ? (reasons[r] = (reasons[r] || 0) + 1) : send++;
      }),
    );
    const skipped = Object.values(reasons).reduce((a, b) => a + b, 0);
    return { send, skipped, reasons: Object.entries(reasons) };
  });
  toggle(id: string, on: boolean) {
    this.sel.update((s) => ({ ...s, [id]: on }));
  }
  allOnPage() {
    const r = this.pageRows().filter((c) => this.canSelect(c));
    return r.length > 0 && r.every((c) => this.sel()[c.id]);
  }
  toggleAll(on: boolean) {
    const s = { ...this.sel() };
    this.pageRows().filter((c) => this.canSelect(c)).forEach((c) => (s[c.id] = on));
    this.sel.set(s);
  }
  runBulk() {
    let sent = 0,
      changed = 0;
    const claims = this.selIds();
    claims.forEach((id) =>
      this.store.claim(id)!.parties.forEach((p, i) => {
        if (this.skipReason(this.store.claim(id)!, p)) return;
        const r = this.store.send(id, i, { by: this.auth.name() });
        r.err ? changed++ : sent++;
      }),
    );
    this.bulkOpen.set(false);
    this.sel.set({});
    this.flash.show(
      `Requests sent to ${sent} parties.${changed ? ` ${changed} couldn’t be sent because something changed.` : ''}`,
    );
    this.store.mut((s) => s.audit.unshift({ at: dmy(todayIso()), by: this.auth.name(), text: `Bulk send: ${sent} requests on ${claims.length} claims` }));
  }

  // ---------- actions ----------
  act(kind: string, c: Claim, i: number) {
    if (kind === 'view') this.router.navigate(['/claims', c.id, 'scenecapture'], { queryParams: { p: i } });
    else if (kind === 'send' || kind === 'again' || kind === 'add') this.dlg.set({ kind, c: c.id, i });
  }

  // ---------- export ----------
  async exportXlsx() {
    this.banner.set('');
    const out: (string | number)[][] = [];
    this.rows().forEach((c) =>
      c.parties.forEach((p) => {
        const gb = p.role === 'Insured' ? [c.group, c.brand] : [p.group || '–', p.brand || '–'];
        out.push([c.file, c.claim, c.lossDate, this.refDmy(c), c.adj, p.role + (p.name ? ' – ' + p.name : ''), gb[0], gb[1], p.rego || 'No rego', this.req.channel(p).text, p.status, p.status === 'Failed' ? p.err : '', p.lastSent || '', this.req.linkNote(p).startsWith('Link expires') ? this.req.linkNote(p).slice(13) : '']);
      }),
    );
    if (out.length > 1000) {
      this.banner.set('The export has more than 1,000 rows. Narrow your filters and try again.');
      return;
    }
    try {
      const XLSX = await import('xlsx');
      const ws = XLSX.utils.aoa_to_sheet([['File number', 'Claim number', 'Loss date', 'Referral date', 'Adjuster', 'Party', 'Group', 'Brand', 'Rego', 'Channel', 'Status', 'Failure reason', 'Last sent', 'Link expires'], ...out]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Requests');
      XLSX.writeFile(wb, `SceneCapture requests – ${this.auth.org()?.name} – ${dmy(todayIso()).replace(/\//g, '-')}.xlsx`);
      this.store.mut((s) => s.audit.unshift({ at: dmy(todayIso()), by: this.auth.name(), text: `SceneCapture dashboard exported (${out.length} rows)` }));
    } catch {
      this.banner.set('The export couldn’t be created. Try again.');
    }
  }
  readonly list = list;
}
