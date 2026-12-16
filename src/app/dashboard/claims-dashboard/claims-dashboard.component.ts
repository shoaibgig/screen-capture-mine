import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../core/auth';
import { DashState } from '../../core/dash-state';
import { Flash } from '../../core/flash';
import { Claim } from '../../core/models';
import { Store } from '../../core/store';
import { addDays, dmy, isoFromDmy, todayIso } from '../../core/util';
import { DateRangeComponent } from '../../shared/date-range/date-range.component';
import { MultiSelectComponent } from '../../shared/multi-select/multi-select.component';
import { refIso } from '../sc-dashboard/sc-dashboard.component';

const KEY = 'claims';
const CARDS = ['Total claims', 'Allocated', 'Pending allocation'] as const;
const SORTS = ['File number', 'Claim number', 'Insured name', 'Rego', 'Group', 'Brand', 'Date of loss', 'Referral date', 'Claim status', 'Adjuster', 'Created on', 'Last updated'] as const;
interface View {
  from: string; to: string; q: string;
  fGroup: string[]; fBrand: string[]; fStatus: string[]; fAdj: string[] | null;
  lFrom: string; lTo: string; card: string; sort: string; asc: boolean; size: number; page: number;
}
const fresh = (): View => ({
  from: addDays(-29), to: todayIso(), q: '', fGroup: [], fBrand: [], fStatus: [], fAdj: null,
  lFrom: '', lTo: '', card: 'Total claims', sort: 'File number', asc: false, size: 25, page: 1,
});
const iso = (s: string) => (/^\d{4}-/.test(s) ? s : isoFromDmy(s));

import { PagerComponent } from '../../shared/pager/pager.component';
import { SortThComponent } from '../../shared/sort-th/sort-th.component';
@Component({
  selector: 'sc-claims-dashboard',
  imports: [PagerComponent, SortThComponent, FormsModule, RouterLink, DateRangeComponent, MultiSelectComponent],
  templateUrl: './claims-dashboard.component.html',
  styleUrl: '../sc-dashboard/sc-dashboard.component.scss',
})
export class ClaimsDashboardComponent implements OnDestroy {
  readonly store = inject(Store);
  readonly auth = inject(Auth);
  private flash = inject(Flash);
  private ds = inject(DashState);
  private router = inject(Router);
  readonly cards = CARDS;
  readonly sorts = SORTS;
  toggleSort(k: string) {
    const v = this.v();
    this.upd(v.sort === k ? { asc: !v.asc } : { sort: k, asc: true }, true);
  }
  readonly v = signal<View>(this.initial());
  readonly banner = signal('');
  readonly alloc = signal<{ c: Claim; pick: string } | null>(null);
  readonly UN = 'Unallocated';

  private initial(): View {
    const st = this.router.getCurrentNavigation()?.extras.state as { fresh?: boolean } | undefined;
    if (st?.fresh) this.ds.clear(KEY);
    return this.ds.get<View>(KEY) ?? fresh();
  }
  ngOnDestroy() {
    this.ds.set(KEY, this.v());
  }
  readonly showCards = computed(() => this.auth.can('Allocate claim') || this.auth.can('Reallocate claim'));
  upd(patch: Partial<View>, keepPage = false) {
    this.v.update((x) => ({ ...x, ...patch, ...(keepPage ? {} : { page: 1 }) }));
  }
  /** Adjuster filter: with Reallocate claim it starts as "All"; otherwise my name (locked) and Unallocated. */
  adjValue() {
    return this.v().fAdj ?? (this.auth.can('Reallocate claim') ? [] : [this.auth.name(), this.UN]);
  }
  setAdj(v: string[]) {
    if (!this.auth.can('Reallocate claim') && !v.includes(this.auth.name())) v = [this.auth.name(), ...v];
    this.upd({ fAdj: v });
  }
  readonly adjOpts = computed(() => {
    const names = this.auth.can('Reallocate claim')
      ? [...new Set(this.auth.claims().map((c) => c.adj).filter(Boolean))].sort((a, b) => a.split(' ').slice(-1)[0].localeCompare(b.split(' ').slice(-1)[0]))
      : [this.auth.name()];
    return [this.UN, ...names];
  });
  readonly groupOpts = computed(() => [...new Set(this.auth.claims().map((c) => c.group))].sort());
  readonly brandOpts = computed(() =>
    [...new Set(this.auth.claims().filter((c) => this.v().fGroup.includes(c.group)).map((c) => c.brand))].sort(),
  );
  readonly statusOpts = computed(() => [...this.store.lovOn('cstatus'), 'Not set']);

  readonly base = computed(() => {
    const { from, to } = this.v();
    return this.auth.claims().filter((c) => refIso(c) >= from && refIso(c) <= to);
  });
  readonly counts = computed(() => ({
    'Total claims': this.base().length,
    Allocated: this.base().filter((c) => !!c.adj).length,
    'Pending allocation': this.base().filter((c) => !c.adj).length,
  }));
  count(k: string) {
    return (this.counts() as Record<string, number>)[k];
  }
  readonly rows = computed(() => {
    const v = this.v(),
      q = v.q.trim().toLowerCase(),
      qc = q.replace(/\s+/g, ''),
      adj = this.adjValue(),
      dir = v.asc ? 1 : -1;
    const key = (c: Claim): string => {
      switch (v.sort) {
        case 'Claim number': return c.claim.toLowerCase();
        case 'Insured name': return (c.parties[0]?.name || '').toLowerCase();
        case 'Rego': return (c.parties[0]?.rego || c.rego).toLowerCase();
        case 'Group': return c.group.toLowerCase();
        case 'Brand': return c.brand.toLowerCase();
        case 'Date of loss': return isoFromDmy(c.lossDate);
        case 'Referral date': return refIso(c);
        case 'Claim status': return (c.status || '').toLowerCase();
        case 'Adjuster': return (c.adj || '').toLowerCase();
        case 'Created on': return isoFromDmy(c.created);
        case 'Last updated': return isoFromDmy(c.updated);
        default: return c.file;
      }
    };
    return this.base()
      .filter((c) => {
        const ins = c.parties[0];
        return (
          (v.card === 'Total claims' || (v.card === 'Allocated' ? !!c.adj : !c.adj)) &&
          (!q ||
            (c.file + ' ' + c.claim + ' ' + (ins?.name || '')).toLowerCase().includes(q) ||
            (ins?.rego || c.rego).toLowerCase().replace(/\s+/g, '').includes(qc)) &&
          (!v.fGroup.length || v.fGroup.includes(c.group)) &&
          (!v.fBrand.length || v.fBrand.includes(c.brand)) &&
          (!v.fStatus.length || v.fStatus.includes(c.status || 'Not set')) &&
          (!adj.length || adj.includes(c.adj || this.UN)) &&
          (!v.lFrom || isoFromDmy(c.lossDate) >= v.lFrom) &&
          (!v.lTo || isoFromDmy(c.lossDate) <= v.lTo)
        );
      })
      .sort((a, b) => (key(a) < key(b) ? -dir : key(a) > key(b) ? dir : a.file < b.file ? 1 : -1));
  });
  readonly pages = computed(() => Math.max(1, Math.ceil(this.rows().length / this.v().size)));
  readonly pageRows = computed(() => {
    const v = this.v();
    return this.rows().slice((v.page - 1) * v.size, v.page * v.size);
  });
  filtersOn() {
    const v = this.v();
    return !!v.q || v.fGroup.length || v.fBrand.length || v.fStatus.length || v.fAdj || v.lFrom || v.lTo || v.card !== 'Total claims';
  }
  clear() {
    this.v.update((x) => ({ ...fresh(), from: x.from, to: x.to, sort: x.sort, asc: x.asc, size: x.size }));
  }
  insured(c: Claim) {
    return c.parties[0]?.name || '–';
  }
  d(s: string) {
    return /^\d{4}-/.test(s) ? dmy(s) : s;
  }
  refDmy(c: Claim) {
    return dmy(refIso(c));
  }

  // ---------- allocate / reallocate ----------
  eligible(c: Claim) {
    return this.auth.eligibleAdjusters(c.group, c.brand).filter((u) => u.email !== c.adjEmail);
  }
  openAlloc(c: Claim) {
    this.alloc.set({ c, pick: '' });
  }
  doAlloc() {
    const a = this.alloc()!;
    const u = this.store.users().find((x) => x.id === a.pick);
    if (!u) return;
    this.store.allocate(a.c.id, u, this.auth.name());
    this.alloc.set(null);
    this.flash.show(`Claim allocated to ${u.first} ${u.last}.`);
  }

  // ---------- export ----------
  async exportXlsx() {
    this.banner.set('');
    const rows = this.rows();
    if (rows.length > 1000) {
      this.banner.set('The export has more than 1,000 rows. Narrow your filters and try again.');
      return;
    }
    try {
      const XLSX = await import('xlsx');
      const ws = XLSX.utils.aoa_to_sheet([
        ['File number', 'Claim number', 'Insured name', 'Rego', 'Group', 'Brand', 'Date of loss', 'Referral date', 'Claim status', 'Adjuster', 'Created on', 'Last updated'],
        ...rows.map((c) => [c.file, c.claim, this.insured(c), c.parties[0]?.rego || c.rego, c.group, c.brand, c.lossDate, this.refDmy(c), c.status || '–', c.adj || 'Unallocated', this.d(c.created), this.d(c.updated)]),
      ]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Claims');
      XLSX.writeFile(wb, `SceneCapture claims – ${this.auth.org()?.name} – ${dmy(todayIso()).replace(/\//g, '-')}.xlsx`);
      this.store.mut((s) => s.audit.unshift({ at: dmy(todayIso()), by: this.auth.name(), text: `Claims exported (${rows.length} claims)` }));
    } catch {
      this.banner.set('The export couldn’t be created. Try again.');
    }
  }
}
