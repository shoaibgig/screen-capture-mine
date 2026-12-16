import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../core/auth';
import { Flash } from '../../core/flash';
import { Org } from '../../core/models';
import { Store } from '../../core/store';
import { UserAdmin } from '../../core/user-admin';
import { fullName } from '../../core/users';
import { RE, isoFromDmy, validPhone } from '../../core/util';
import { BannerComponent } from '../../shared/banner/banner.component';
import { ConfirmComponent } from '../../shared/confirm/confirm.component';
import { DateRangeComponent } from '../../shared/date-range/date-range.component';
import { PhoneInputDirective } from '../../shared/phone-input.directive';

interface OrgForm {
  name: string;
  code: string;
  prefix: string;
  first: string;
  middle: string;
  last: string;
  suffix: string;
  email: string;
  phone: string;
  same: boolean;
  dPrefix: string;
  dFirst: string;
  dMiddle: string;
  dLast: string;
  dSuffix: string;
  dEmail: string;
}
const blank = (): OrgForm => ({
  name: '',
  code: '',
  prefix: '',
  first: '',
  middle: '',
  last: '',
  suffix: '',
  email: '',
  phone: '',
  same: false,
  dPrefix: '',
  dFirst: '',
  dMiddle: '',
  dLast: '',
  dSuffix: '',
  dEmail: '',
});

/** The GSA's home page: all insurer organisations, with a side panel to create, view, edit, deactivate and reactivate. */
import { PagerComponent } from '../../shared/pager/pager.component';
import { SortThComponent } from '../../shared/sort-th/sort-th.component';
@Component({
  selector: 'sc-organisations',
  imports: [PagerComponent, SortThComponent, 
    FormsModule,
    BannerComponent,
    ConfirmComponent,
    DateRangeComponent,
    PhoneInputDirective,
    RouterLink,
  ],
  templateUrl: './organisations.component.html',
  styleUrl: './organisations.component.scss',
})
export class OrganisationsComponent {
  readonly store = inject(Store);
  private admin = inject(UserAdmin);
  private auth = inject(Auth);
  readonly flash = inject(Flash);
  private router = inject(Router);
  /** `/organisations/:id` opens that organisation's panel, so it can be bookmarked or shared. */
  readonly id = input<string>();

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        if (!id) return this.resetPanel();
        const o = this.store.orgs().find((x) => x.id === id);
        if (!o) {
          this.resetPanel();
          this.router.navigateByUrl('/organisations', { replaceUrl: true });
        } else if (this.sel()?.id !== id) this.openView(o);
      });
    });
  }
  initials(name: string) {
    const w = name.trim().split(/\s+/).filter(Boolean);
    return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[1][0] : (w[0]?.[1] ?? ''))).toUpperCase();
  }

  // ---------- list ----------
  q = signal('');
  status = signal<'All' | 'Active' | 'Deactivated'>('All');
  from = signal('');
  to = signal('');
  readonly page = signal(1);
  readonly size = signal(25);
  readonly sort = signal('name');
  readonly asc = signal(true);
  toggleSort(k: string) {
    if (this.sort() === k) this.asc.update((a) => !a);
    else {
      this.sort.set(k);
      this.asc.set(true);
    }
    this.page.set(1);
  }
  setSize(n: number) {
    this.size.set(n);
    this.page.set(1);
  }
  readonly filtered = computed(() => {
    const q = this.q().trim().toLowerCase(),
      f = this.from(),
      t = this.to(),
      s = this.status();
    return [...this.store.orgs()]
      .filter((o) => {
        const d = isoFromDmy(o.created);
        return (
          (!q || o.name.toLowerCase().includes(q) || o.code.toLowerCase().includes(q)) &&
          (s === 'All' || (s === 'Active') === o.on) &&
          (!f || d >= f) &&
          (!t || d <= t)
        );
      })
      .sort((a, b) => {
        const k = this.sort(),
          dir = this.asc() ? 1 : -1;
        const v = (o: Org): string | number =>
          k === 'code' ? o.code.toLowerCase()
          : k === 'on' ? (o.on ? 0 : 1)
          : k === 'users' ? this.activeUsers(o)
          : k === 'contact' ? this.contact(o).toLowerCase()
          : k === 'created' ? isoFromDmy(o.created)
          : o.name.toLowerCase();
        const x = v(a), y = v(b);
        return (x < y ? -dir : x > y ? dir : 0) || a.name.localeCompare(b.name);
      });
  });
  readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.size())));
  readonly rows = computed(() => {
    const p = Math.min(this.page(), this.pages());
    return this.filtered().slice((p - 1) * this.size(), p * this.size());
  });
  readonly filtering = computed(
    () => !!(this.q() || this.status() !== 'All' || this.from() || this.to()),
  );
  clear() {
    this.q.set('');
    this.status.set('All');
    this.from.set('');
    this.to.set('');
    this.page.set(1);
  }
  activeUsers(o: Org) {
    return this.store.users().filter((u) => u.orgId === o.id && u.status === 'Active').length;
  }
  contact(o: Org) {
    return [o.prefix, o.first, o.middle, o.last, o.suffix].filter(Boolean).join(' ');
  }
  defaultAdmin(o: Org) {
    return this.admin.defaultOf(o.id);
  }
  dname(o: Org) {
    const d = this.defaultAdmin(o);
    return d ? [d.prefix, d.first, d.middle, d.last, d.suffix].filter(Boolean).join(' ') : '—';
  }

  // ---------- side panel ----------
  readonly mode = signal<'create' | 'view' | 'edit' | null>(null);
  readonly sel = signal<Org | null>(null);
  f: OrgForm = blank();
  private orig = '';
  /** Fields the user has visited, and whether Save was attempted: errors show for these. */
  private touched = new Set<string>();
  private tried = false;
  private liveKey = '';
  private liveErrs: Record<string, string> = {};
  readonly panelMsg = signal<{ kind: 'ok' | 'err'; text: string } | null>(null);
  readonly discard = signal<'cancel' | 'close' | null>(null);
  readonly confirm = signal<'deactivate' | 'reactivate' | null>(null);
  private panelTimer: ReturnType<typeof setTimeout> | undefined;

  dirty() {
    return JSON.stringify(this.f) !== this.orig;
  }
  private resetErrors() {
    this.touched.clear();
    this.tried = false;
  }
  /** Marks a field as visited (on blur, or when it is cleared) so its error can show. */
  touch(ev: Event, onlyIfEmpty = false) {
    const el = ev.target as HTMLInputElement | null;
    if (!el?.name || (onlyIfEmpty && el.value !== '')) return;
    this.touched.add(el.name);
  }
  /** Current validation errors, recomputed only when the form or mode changes. */
  private errs(): Record<string, string> {
    const key = this.mode() + JSON.stringify(this.f);
    if (key !== this.liveKey) {
      this.liveKey = key;
      this.liveErrs = this.mode() === 'create' || this.mode() === 'edit' ? this.validate() : {};
    }
    return this.liveErrs;
  }
  err(k: string): string {
    return this.tried || this.touched.has(k) ? (this.errs()[k] ?? '') : '';
  }
  private snapshot() {
    this.orig = JSON.stringify(this.f);
  }
  openCreate() {
    this.f = blank();
    this.snapshot();
    this.resetErrors();
    this.sel.set(null);
    this.panelMsg.set(null);
    this.mode.set('create');
  }
  openView(o: Org) {
    this.sel.set(o);
    this.fillFrom(o);
    this.resetErrors();
    this.panelMsg.set(null);
    this.mode.set('view');
  }
  private fillFrom(o: Org) {
    this.f = {
      ...blank(),
      name: o.name,
      code: o.code,
      prefix: o.prefix ?? '',
      first: o.first,
      middle: o.middle ?? '',
      last: o.last,
      suffix: o.suffix ?? '',
      email: o.email,
      phone: o.phone,
    };
    this.snapshot();
  }
  /** The row being shown, kept fresh from the store. */
  readonly org = computed(() => {
    const s = this.sel();
    return s ? (this.store.orgs().find((o) => o.id === s.id) ?? s) : null;
  });
  startEdit() {
    this.fillFrom(this.org()!);
    this.resetErrors();
    this.mode.set('edit');
  }
  /** Cancel button. */
  cancel() {
    if (this.mode() === 'create') this.dirty() ? this.discard.set('cancel') : this.closePanel();
    else if (this.mode() === 'edit') this.dirty() ? this.discard.set('cancel') : this.backToView();
    else this.closePanel();
  }
  /** The panel's ✕, or a click outside the panel. */
  close() {
    if (this.mode() !== 'view' && this.dirty()) this.discard.set('close');
    else this.closePanel();
  }
  discardChanges() {
    const how = this.discard();
    this.discard.set(null);
    if (how === 'cancel' && this.mode() === 'edit') this.backToView();
    else this.closePanel();
  }
  private backToView() {
    this.fillFrom(this.org()!);
    this.resetErrors();
    this.mode.set('view');
  }
  closePanel() {
    this.resetPanel();
    if (this.id()) this.router.navigateByUrl('/organisations');
  }
  private resetPanel() {
    this.mode.set(null);
    this.sel.set(null);
    this.discard.set(null);
    this.confirm.set(null);
    this.panelMsg.set(null);
  }
  private say(kind: 'ok' | 'err', text: string, autoClose = true) {
    clearTimeout(this.panelTimer);
    this.panelMsg.set({ kind, text });
    if (autoClose) this.panelTimer = setTimeout(() => this.panelMsg.set(null), 7000);
  }

  // ---------- create / edit form ----------
  /** Keeps the Default Party Admin in step with the main contact while "Same as main contact" is ticked. */
  sync() {
    if (!this.f.same) return;
    this.f.dPrefix = this.f.prefix;
    this.f.dFirst = this.f.first;
    this.f.dMiddle = this.f.middle;
    this.f.dLast = this.f.last;
    this.f.dSuffix = this.f.suffix;
    this.f.dEmail = this.f.email;
  }
  canSame() {
    return !!this.f.last.trim() && !!this.f.email.trim();
  }
  toggleSame() {
    if (this.f.same) {
      this.f.same = false;
      this.f.dFirst = this.f.dLast = this.f.dEmail = '';
    } else if (this.canSame()) {
      this.f.same = true;
      this.sync();
    }
  }
  /** Create: disabled until every mandatory field is filled in. Edit: needs a change first. */
  canSave() {
    if (this.mode() === 'edit') return this.dirty();
    const f = this.f;
    return [f.name, f.code, f.last, f.email, f.dLast, f.dEmail].every((v) => !!v.trim());
  }
  validate(): Record<string, string> {
    const f = this.f,
      E: Record<string, string> = {},
      id = this.mode() === 'edit' ? this.org()!.id : '';
    const name = f.name.trim();
    if (name.length < 2 || name.length > 200)
      E['name'] = 'Enter the organisation name (2–200 characters).';
    else if (
      this.store.orgs().some((o) => o.id !== id && o.name.toLowerCase() === name.toLowerCase())
    )
      E['name'] = 'An organisation with this name already exists.';
    if (this.mode() === 'create') {
      if (!/^[A-Za-z0-9-]{2,10}$/.test(f.code.trim())) E['code'] = 'Use 2–10 letters, numbers or hyphens.';
      else if (this.store.orgs().some((o) => o.code.toLowerCase() === f.code.trim().toLowerCase()))
        E['code'] = 'This short code is already in use.';
    }
    if (!f.last.trim()) E['last'] = "Enter the contact's last name.";
    if (!RE.email.test(f.email.trim())) E['email'] = 'Enter a valid email address.';
    if (!validPhone(f.phone.trim())) E['phone'] = 'Enter a valid phone number.';
    if (this.mode() === 'create') {
      if (!f.dLast.trim()) E['dLast'] = "Enter the Default Party Admin's last name.";
      if (!RE.email.test(f.dEmail.trim())) E['dEmail'] = 'Enter a valid email address.';
      else if (this.admin.emailTaken(f.dEmail))
        E['dEmail'] = 'A user with this email already exists.';
    }
    return E;
  }
  save() {
    this.tried = true;
    if (Object.keys(this.validate()).length) return;
    const by = this.auth.user()!,
      f = this.f;
    if (this.mode() === 'create') {
      this.admin.createOrg(f, { prefix: f.dPrefix, first: f.dFirst, middle: f.dMiddle, last: f.dLast, suffix: f.dSuffix, email: f.dEmail }, by);
      this.closePanel();
      this.flash.show('Organisation created.');
    } else {
      this.admin.updateOrg(this.org()!.id, f, by);
      this.fillFrom(this.org()!);
      this.mode.set('view');
      this.say('ok', 'Organisation updated.');
    }
  }

  // ---------- deactivate / reactivate ----------
  readonly stillActive = signal(0);
  deactivate() {
    const n = this.admin.activeNonDefault(this.org()!.id).length;
    if (n) {
      this.stillActive.set(n);
      this.say(
        'err',
        `Deactivate all users except the Default Party Admin first. ${n} user${n === 1 ? ' is' : 's are'} still active.`,
        false,
      );
      return;
    }
    this.panelMsg.set(null);
    this.confirm.set('deactivate');
  }
  doDeactivate() {
    const o = this.org()!;
    this.admin.deactivateOrg(o.id, this.auth.user()!);
    this.closePanel();
    this.flash.show(`${o.name} has been deactivated.`);
  }
  doReactivate() {
    const o = this.org()!;
    this.admin.reactivateOrg(o.id, this.auth.user()!);
    this.closePanel();
    this.flash.show(`${o.name} has been reactivated.`);
  }
}
