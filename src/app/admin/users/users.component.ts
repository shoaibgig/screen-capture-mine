import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import * as XLSX from 'xlsx';
import { Auth } from '../../core/auth';
import { Flash } from '../../core/flash';
import { Role, User, UserStatus } from '../../core/models';
import { Store } from '../../core/store';
import { NewUser, UserAdmin } from '../../core/user-admin';
import { ROLES, STATUSES, effStatus, fullName } from '../../core/users';
import { RE, dmy, isoFromDmy, todayIso, validPhone } from '../../core/util';
import { BannerComponent } from '../../shared/banner/banner.component';
import { ConfirmComponent } from '../../shared/confirm/confirm.component';
import { DateRangeComponent } from '../../shared/date-range/date-range.component';
import { MultiSelectComponent } from '../../shared/multi-select/multi-select.component';
import { PhoneInputDirective } from '../../shared/phone-input.directive';

interface UserForm {
  first: string;
  last: string;
  email: string;
  phone: string;
  role: Role | '';
  allGroups: boolean;
  access: string[];
}
const blank = (): UserForm => ({
  first: '',
  last: '',
  email: '',
  phone: '',
  role: '',
  allGroups: true,
  access: [],
});
const PICKED_ORG = 'sc-picked-org';
function readPickedOrg(): string {
  try {
    return sessionStorage.getItem(PICKED_ORG) ?? '';
  } catch {
    return '';
  }
}
const TEMPLATE_COLS = [
  'First name',
  'Last name',
  'Email',
  'Phone',
  'Role',
  'Insurer groups and brands',
];
interface BulkRow {
  n: number;
  raw: Record<string, string>;
  errs: string[];
  user: NewUser | null;
}
const statusChip = (s: UserStatus) =>
  ({
    Active: 's-co',
    Invited: 's-rc',
    'Invite expired': 's-err',
    'Invitation cancelled': 's-off',
    Deactivated: 's-off',
  })[s];

/** User management: list, filters, side panel (add, view, edit and the actions), Default Party Admin, bulk add and export. */
import { PagerComponent } from '../../shared/pager/pager.component';
import { SortThComponent } from '../../shared/sort-th/sort-th.component';
@Component({
  selector: 'sc-users',
  imports: [PagerComponent, SortThComponent, 
    FormsModule,
    BannerComponent,
    ConfirmComponent,
    DateRangeComponent,
    MultiSelectComponent,
    PhoneInputDirective,
  ],
  templateUrl: './users.component.html',
  styleUrl: './users.component.scss',
})
export class UsersComponent {
  readonly store = inject(Store);
  readonly auth = inject(Auth);
  readonly flash = inject(Flash);
  private admin = inject(UserAdmin);
  private router = inject(Router);

  readonly roles = ROLES;
  readonly statuses = STATUSES;
  readonly chip = statusChip;
  readonly eff = (u: User) => effStatus(u);
  readonly name = fullName;

  // ---------- which organisation ----------
  readonly isGsa = computed(() => this.auth.has('GSA'));
  /** The organisation chosen by the GSA is remembered for the session. */
  readonly pickedOrg = signal(readPickedOrg());
  readonly orgId = computed(() =>
    this.isGsa() ? this.pickedOrg() : (this.auth.user()?.orgId ?? ''),
  );
  readonly org = computed(() => this.store.orgs().find((o) => o.id === this.orgId()));
  readonly ready = computed(() => !!this.org());
  readonly activeCount = computed(() => this.all().filter((u) => effStatus(u) === 'Active').length);
  readonly invitedCount = computed(
    () => this.all().filter((u) => effStatus(u) === 'Invited').length,
  );
  readonly otherCount = computed(() => this.all().length - this.activeCount() - this.invitedCount());
  readonly defaultAdmin = computed(() =>
    this.store.users().find((u) => u.orgId === this.orgId() && u.isDefault),
  );

  // ---------- list and filters ----------
  q = signal('');
  fRole = signal<string[]>([]);
  fStatus = signal<string[]>([]);
  fGroup = signal<string[]>([]);
  fBrand = signal<string[]>([]);
  from = signal('');
  to = signal('');
  readonly filtersOpen = signal(false);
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
  readonly groupOptions = computed(() =>
    this.store
      .groups()
      .ins.filter((g) => g.on)
      .map((g) => g.name),
  );
  readonly brandOptions = computed(() =>
    this.store
      .groups()
      .ins.filter((g) => this.fGroup().includes(g.name))
      .flatMap((g) => g.brands.filter((b) => b.on).map((b) => b.name)),
  );
  setGroups(v: string[]) {
    this.fGroup.set(v);
    const ok = this.brandOptions();
    this.fBrand.set(this.fBrand().filter((b) => ok.includes(b)));
    this.page.set(1);
  }
  readonly all = computed(() =>
    this.store.users().filter((u) => u.orgId === this.orgId() && u.role !== 'GSA'),
  );
  readonly filtered = computed(() => {
    const q = this.q().trim().toLowerCase(),
      roles = this.fRole(),
      sts = this.fStatus(),
      gs = this.fGroup(),
      bs = this.fBrand(),
      f = this.from(),
      t = this.to();
    const groups = this.store.groups().ins;
    return this.all()
      .filter((u) => {
        const d = isoFromDmy(u.added);
        if (q && !`${u.first} ${u.last} ${u.email}`.toLowerCase().includes(q)) return false;
        if (roles.length && !roles.includes(u.role)) return false;
        if (sts.length && !sts.includes(effStatus(u))) return false;
        if (f && d < f) return false;
        if (t && d > t) return false;
        const everything = u.role === 'Party Admin' || u.allGroups;
        if (
          gs.length &&
          !everything &&
          !gs.some((g) => u.access.some((k) => k.startsWith(g + '|')))
        )
          return false;
        if (bs.length && !everything) {
          const keys = groups
            .filter((g) => !gs.length || gs.includes(g.name))
            .flatMap((g) =>
              bs.filter((b) => g.brands.some((x) => x.name === b)).map((b) => g.name + '|' + b),
            );
          if (!keys.some((k) => u.access.includes(k))) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const k = this.sort(),
          dir = this.asc() ? 1 : -1;
        const v = (u: User): string =>
          k === 'email' ? u.email.toLowerCase()
          : k === 'role' ? u.role
          : k === 'groups' ? this.accessText(u).toLowerCase()
          : k === 'status' ? effStatus(u)
          : k === 'last' ? (u.lastSeen === 'Never' ? '' : isoFromDmy(u.lastSeen))
          : k === 'added' ? isoFromDmy(u.added)
          : this.sortName(u);
        const x = v(a), y = v(b);
        return (x < y ? -dir : x > y ? dir : 0) || this.sortName(a).localeCompare(this.sortName(b));
      });
  });
  private sortName(u: User) {
    return `${u.first} ${u.last}`.trim().toLowerCase();
  }
  readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.size())));
  readonly rows = computed(() => {
    const p = Math.min(this.page(), this.pages());
    return this.filtered().slice((p - 1) * this.size(), p * this.size());
  });
  readonly filtering = computed(
    () =>
      !!(
        this.q() ||
        this.fRole().length ||
        this.fStatus().length ||
        this.fGroup().length ||
        this.fBrand().length ||
        this.from() ||
        this.to()
      ),
  );
  clear() {
    this.q.set('');
    this.fRole.set([]);
    this.fStatus.set([]);
    this.fGroup.set([]);
    this.fBrand.set([]);
    this.from.set('');
    this.to.set('');
    this.page.set(1);
  }
  pickOrg(id: string) {
    this.pickedOrg.set(id);
    try {
      sessionStorage.setItem(PICKED_ORG, id);
    } catch {
      /* ignore */
    }
    this.clear();
    this.closePanel();
    this.cancelChange();
  }
  initials(u: User) {
    const s =
      ((u.first || '').charAt(0) + (u.last || '').charAt(0)).trim() || (u.email || '?').charAt(0);
    return s.toUpperCase();
  }
  accessText(u: User) {
    if (u.role === 'Party Admin' || u.allGroups) return 'All groups';
    return (
      this.store
        .groups()
        .ins.map((g) => {
          const b = g.brands
            .filter((x) => u.access.includes(g.name + '|' + x.name))
            .map((x) => x.name);
          return b.length === g.brands.length && b.length
            ? g.name + ' (all brands)'
            : b.length
              ? g.name + ' · ' + b.join(', ')
              : '';
        })
        .filter(Boolean)
        .join('; ') || 'None'
    );
  }

  // ---------- who can do what ----------
  private get me() {
    return this.auth.user()!;
  }
  isSelf(u: User) {
    return u.id === this.me.id;
  }
  canEdit(u: User) {
    if (this.isGsa()) return true;
    return u.isDefault ? this.isSelf(u) : true;
  }
  /** Only the GSA, and only for a Default Party Admin who hasn't signed in yet. */
  canEditEmail(u: User) {
    return this.isGsa() && u.isDefault && ['Invited', 'Invite expired'].includes(effStatus(u));
  }
  roleLocked(u: User) {
    return u.isDefault || this.isSelf(u);
  }
  canResend(u: User) {
    const s = effStatus(u);
    if (!['Invited', 'Invite expired', 'Invitation cancelled'].includes(s)) return false;
    if (!this.org()?.on) return false;
    return u.isDefault ? this.isGsa() : true;
  }
  canCancelInvite(u: User) {
    return effStatus(u) === 'Invited' && !u.isDefault;
  }
  canDeactivate(u: User) {
    return effStatus(u) === 'Active' && !u.isDefault;
  }
  canReactivate(u: User) {
    return effStatus(u) === 'Deactivated' && !!this.org()?.on;
  }
  canDelete(u: User) {
    return (
      !u.isDefault &&
      ['Invite expired', 'Invitation cancelled', 'Deactivated'].includes(effStatus(u))
    );
  }

  // ---------- side panel ----------
  readonly mode = signal<'add' | 'view' | 'edit' | null>(null);
  readonly selId = signal('');
  readonly sel = computed(() => this.store.users().find((u) => u.id === this.selId()));
  f: UserForm = blank();
  private orig = '';
  /** Fields the user has visited, and whether Save was attempted: errors show for these. */
  private touched = new Set<string>();
  private tried = false;
  private liveKey = '';
  private liveErrs: Record<string, string> = {};
  hint = '';
  readonly panelMsg = signal<{ kind: 'ok' | 'err'; text: string } | null>(null);
  readonly discard = signal<'cancel' | 'close' | null>(null);
  readonly confirm = signal<
    'resend' | 'cancelInvite' | 'deactivate' | 'reactivate' | 'delete' | 'defaultEmail' | null
  >(null);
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
  /** Current validation errors, recomputed only when the form, mode or selection changes. */
  private errs(): Record<string, string> {
    const key = this.mode() + this.selId() + JSON.stringify(this.f);
    if (key !== this.liveKey) {
      this.liveKey = key;
      this.liveErrs = this.mode() === 'add' || this.mode() === 'edit' ? this.validate() : {};
    }
    return this.liveErrs;
  }
  err(k: string): string {
    // The access error depends on choices made in the form (not a typed field), so it shows at once.
    return this.tried || this.touched.has(k) || k === 'acc' ? (this.errs()[k] ?? '') : '';
  }
  /** Add is always clickable (Save shows what's wrong); edit needs a change first. */
  canSaveForm() {
    return this.mode() === 'add' ? true : this.dirty();
  }
  private snap() {
    this.orig = JSON.stringify(this.f);
  }
  private say(kind: 'ok' | 'err', text: string, auto = true) {
    clearTimeout(this.panelTimer);
    this.panelMsg.set({ kind, text });
    if (auto) this.panelTimer = setTimeout(() => this.panelMsg.set(null), 7000);
  }
  openAdd() {
    if (!this.ready()) return;
    this.f = blank();
    this.snap();
    this.resetErrors();
    this.hint = '';
    this.panelMsg.set(null);
    this.selId.set('');
    this.mode.set('add');
  }
  view(u: User) {
    this.selId.set(u.id);
    this.fill(u);
    this.resetErrors();
    this.panelMsg.set(null);
    this.mode.set('view');
  }
  private fill(u: User) {
    this.f = {
      first: u.first,
      last: u.last,
      email: u.email,
      phone: u.phone,
      role: u.role,
      allGroups: u.role === 'Party Admin' ? true : u.allGroups,
      access: [...u.access],
    };
    this.snap();
  }
  startEdit() {
    this.fill(this.sel()!);
    this.resetErrors();
    this.mode.set('edit');
  }
  cancel() {
    if (this.mode() === 'add') this.dirty() ? this.discard.set('cancel') : this.closePanel();
    else if (this.mode() === 'edit') this.dirty() ? this.discard.set('cancel') : this.backToView();
    else this.closePanel();
  }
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
    this.fill(this.sel()!);
    this.resetErrors();
    this.mode.set('view');
  }
  closePanel() {
    this.mode.set(null);
    this.selId.set('');
    this.discard.set(null);
    this.confirm.set(null);
    this.panelMsg.set(null);
    this.bulkOpen.set(false);
  }
  /** The role being edited or added. For a Party Admin, access is always All groups. */
  get roleNow(): Role | '' {
    return this.f.role;
  }
  isAdjusterForm() {
    return this.f.role === 'Adjuster';
  }
  setRole(r: Role | '') {
    this.f.role = r;
    if (r === 'Party Admin') {
      this.f.allGroups = true;
      this.f.access = [];
    }
  }
  canSaveAdd() {
    const f = this.f;
    return !!(f.last.trim() && f.email.trim() && f.role);
  }

  // ---------- insurer group tree ----------
  readonly tree = computed(() =>
    this.store
      .groups()
      .ins.filter((g) => g.on)
      .map((g) => ({ name: g.name, brands: g.brands.filter((b) => b.on).map((b) => b.name) })),
  );
  allOf(g: string) {
    const gr = this.tree().find((x) => x.name === g);
    return (
      !!gr && gr.brands.length > 0 && gr.brands.every((b) => this.f.access.includes(g + '|' + b))
    );
  }
  grp(g: string) {
    const gr = this.tree().find((x) => x.name === g)!,
      on = !this.allOf(g);
    this.f.access = this.f.access.filter((k) => !k.startsWith(g + '|'));
    if (on) gr.brands.forEach((b) => this.f.access.push(g + '|' + b));
  }
  brand(k: string) {
    this.f.access = this.f.access.includes(k)
      ? this.f.access.filter((x) => x !== k)
      : [...this.f.access, k];
  }

  // ---------- validation and save ----------
  validate(): Record<string, string> {
    const f = this.f,
      E: Record<string, string> = {},
      u = this.mode() === 'edit' ? this.sel()! : null;
    if (!f.last.trim()) E['last'] = 'Enter the user’s last name.';
    if (!validPhone(f.phone.trim())) E['phone'] = 'Enter a valid phone number.';
    if (!u || this.canEditEmail(u)) {
      if (!RE.email.test(f.email.trim()) || f.email.trim().length > 254)
        E['email'] = 'Enter a valid email address.';
      else if (this.admin.emailTaken(f.email, u?.id)) {
        E['email'] = 'A user with this email already exists.';
        const x = this.store
          .users()
          .find((q) => q.email.toLowerCase() === f.email.trim().toLowerCase());
        this.hint =
          x && effStatus(x) === 'Invitation cancelled' && x.orgId === this.orgId()
            ? 'Their invitation was cancelled. Find them in the list and resend it instead.'
            : '';
      }
    }
    if (!f.role) E['role'] = 'Choose a role.';
    if (f.role === 'Adjuster' && !f.allGroups && !f.access.length)
      E['acc'] = 'Choose at least one insurer group or brand.';
    if (u && !E['acc'] && f.role === 'Adjuster' && u.role === 'Adjuster')
      E['acc'] = this.removedWithClaims(u);
    if (!E['acc']) delete E['acc'];
    return E;
  }
  /** Blocks removing a group or brand where the Adjuster has open claims. */
  private removedWithClaims(u: User): string {
    const groups = this.store.groups().ins;
    const had = (g: string, b: string) => u.allGroups || u.access.includes(g + '|' + b);
    const has = (g: string, b: string) => this.f.allGroups || this.f.access.includes(g + '|' + b);
    for (const g of groups)
      for (const b of g.brands) {
        if (!had(g.name, b.name) || has(g.name, b.name)) continue;
        const n = this.admin
          .openClaims(u)
          .filter((c) => c.group === g.name && c.brand === b.name).length;
        if (n)
          return `${fullName(u)} has ${n} open claim${n === 1 ? '' : 's'} in ${g.name} · ${b.name}. Reassign them before removing access.`;
      }
    return '';
  }
  save() {
    this.tried = true;
    if (Object.keys(this.validate()).length) return;
    const u = this.sel();
    if (
      this.mode() === 'edit' &&
      u &&
      this.canEditEmail(u) &&
      this.f.email.trim().toLowerCase() !== u.email.toLowerCase()
    ) {
      this.confirm.set('defaultEmail');
      return;
    }
    this.commit(false);
  }
  commit(emailChanged: boolean) {
    const by = this.me,
      f = this.f;
    this.confirm.set(null);
    if (this.mode() === 'add') {
      this.admin.addUser(
        this.orgId(),
        {
          first: f.first,
          last: f.last,
          email: f.email,
          phone: f.phone,
          role: f.role as Role,
          allGroups: f.allGroups,
          access: f.access,
        },
        by,
      );
      this.closePanel();
      this.flash.show('User added. A welcome email has been sent.');
      return;
    }
    const u = this.sel()!;
    const self = this.isSelf(u);
    const patch: Partial<NewUser> =
      self || u.isDefault
        ? { first: f.first, last: f.last, phone: f.phone }
        : {
            first: f.first,
            last: f.last,
            phone: f.phone,
            role: f.role as Role,
            allGroups: f.allGroups,
            access: f.access,
          };
    if (emailChanged) patch.email = f.email;
    this.admin.updateUser(u.id, patch, by, emailChanged);
    this.fill(this.sel()!);
    this.mode.set('view');
    this.say(
      'ok',
      emailChanged
        ? `User updated. A welcome email has been sent to ${f.email.trim()}.`
        : 'User updated.',
    );
  }

  // ---------- actions in the side panel ----------
  deactivate() {
    const u = this.sel()!,
      n = this.admin.openClaims(u).length;
    if (n) {
      this.say(
        'err',
        `${fullName(u)} has ${n} open claim${n === 1 ? '' : 's'}. Reassign them before deactivating.`,
        false,
      );
      return;
    }
    this.panelMsg.set(null);
    this.confirm.set('deactivate');
  }
  run() {
    const u = this.sel()!,
      by = this.me,
      n = fullName(u),
      c = this.confirm();
    this.confirm.set(null);
    if (c === 'resend') {
      this.admin.resend(u.id, by);
      this.closePanel();
      this.flash.show(`Invitation sent to ${u.email}.`);
    } else if (c === 'cancelInvite') {
      this.admin.cancelInvite(u.id, by);
      this.closePanel();
      this.flash.show(`Invitation for ${u.email} cancelled.`);
    } else if (c === 'deactivate') {
      const self = this.isSelf(u);
      this.admin.deactivate(u.id, by);
      this.closePanel();
      if (self) {
        this.auth.logout('');
        this.router.navigateByUrl('/login', { replaceUrl: true });
      } else this.flash.show(`${n} has been deactivated.`);
    } else if (c === 'reactivate') {
      this.admin.reactivate(u.id, by);
      this.closePanel();
      this.flash.show(`${n} has been reactivated.`);
    } else if (c === 'delete') {
      this.admin.delete(u.id, by);
      this.closePanel();
      this.flash.show(`${n} has been deleted.`);
    }
  }

  // ---------- Default Party Admin ----------
  readonly changing = signal(false);
  readonly newDefault = signal('');
  readonly confirmDefault = signal(false);
  readonly defaultChoices = computed(() =>
    this.all().filter((u) => effStatus(u) === 'Active' && !u.isDefault),
  );
  cancelChange() {
    this.changing.set(false);
    this.newDefault.set('');
    this.confirmDefault.set(false);
  }
  newDefaultUser() {
    return this.store.users().find((u) => u.id === this.newDefault());
  }
  doChangeDefault() {
    const u = this.newDefaultUser()!;
    this.admin.setDefault(this.orgId(), u.id, this.me);
    this.cancelChange();
    this.flash.show(`${fullName(u)} is now the Default Party Admin.`);
  }

  // ---------- export ----------
  readonly pageErr = signal('');
  export() {
    if (!this.filtered().length || !this.ready()) return;
    try {
      const rows = this.filtered().map((u) => {
        const r: Record<string, string> = {
          Name: fullName(u),
          Email: u.email,
          Role: u.isDefault ? 'Party Admin (Default)' : u.role,
        };
        if (this.isGsa()) r['Organisation'] = this.org()!.name;
        r['Insurer groups'] = this.accessText(u);
        r['Status'] = effStatus(u);
        r['Last active'] = u.lastSeen;
        r['Date added'] = u.added;
        return r;
      });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Users');
      const d = dmy(todayIso()).replace(/\//g, '-');
      XLSX.writeFile(wb, `SceneCapture users – ${this.org()!.name} – ${d}.xlsx`);
      this.store.mut((s) =>
        this.admin.log(s, fullName(this.me), `User list exported (${rows.length} users)`),
      );
      this.pageErr.set('');
    } catch {
      this.pageErr.set('The export couldn’t be created. Try again.');
    }
  }

  // ---------- bulk add ----------
  readonly bulkOpen = signal(false);
  readonly bulkErr = signal('');
  readonly bulkRows = signal<BulkRow[] | null>(null);
  readonly bulkDiscard = signal(false);
  bulkFile = '';
  openBulk() {
    if (!this.ready()) return;
    this.closePanel();
    this.bulkRows.set(null);
    this.bulkErr.set('');
    this.bulkFile = '';
    this.bulkOpen.set(true);
  }
  closeBulk() {
    if (this.bulkRows()) this.bulkDiscard.set(true);
    else this.bulkOpen.set(false);
  }
  discardBulk() {
    this.bulkDiscard.set(false);
    this.bulkOpen.set(false);
    this.bulkRows.set(null);
  }
  readonly bulkOk = computed(() => (this.bulkRows() ?? []).filter((r) => !r.errs.length));
  readonly bulkBad = computed(() => (this.bulkRows() ?? []).filter((r) => r.errs.length));
  template(kind: 'csv' | 'xlsx') {
    const ws = XLSX.utils.aoa_to_sheet([
      TEMPLATE_COLS,
      [
        'Jane',
        'Citizen',
        'jane@example.com',
        '0400 000 000',
        'Adjuster',
        'Group A; Group B – Brand 3',
      ],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Users');
    XLSX.writeFile(wb, `SceneCapture users template.${kind}`, { bookType: kind });
  }
  async onFile(ev: Event) {
    const input = ev.target as HTMLInputElement,
      file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const msg =
      'Upload a CSV or Excel file using the template, with up to 500 users and no larger than 5 MB.';
    this.bulkRows.set(null);
    if (!/\.(csv|xlsx|xls)$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
      this.bulkErr.set(msg);
      return;
    }
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], {
        defval: '',
        raw: false,
      });
      const cols = data.length
        ? Object.keys(data[0])
        : (XLSX.utils.sheet_to_json<string[]>(wb.Sheets[wb.SheetNames[0]], { header: 1 })[0] ?? []);
      const same = TEMPLATE_COLS.every((c) =>
        cols.map((x) => String(x).trim().toLowerCase()).includes(c.toLowerCase()),
      );
      if (!same || data.length > 500 || !data.length) {
        this.bulkErr.set(msg);
        return;
      }
      this.bulkErr.set('');
      this.bulkFile = file.name;
      this.bulkRows.set(this.check(data));
    } catch {
      this.bulkErr.set(msg);
    }
  }
  private check(data: Record<string, unknown>[]): BulkRow[] {
    const seen = new Set<string>();
    const groups = this.store.groups().ins.filter((g) => g.on);
    return data.map((row, i) => {
      const get = (c: string) => {
        const k = Object.keys(row).find((x) => x.trim().toLowerCase() === c.toLowerCase());
        return k ? String(row[k] ?? '').trim() : '';
      };
      const raw: Record<string, string> = {};
      TEMPLATE_COLS.forEach((c) => (raw[c] = get(c)));
      const errs: string[] = [],
        first = raw['First name'],
        last = raw['Last name'],
        email = raw['Email'],
        phone = raw['Phone'],
        roleIn = raw['Role'].toLowerCase(),
        grp = raw['Insurer groups and brands'];
      if (first.length > 200) errs.push('First name is longer than 200 characters.');
      if (!last) errs.push('Last name is missing.');
      else if (last.length > 200) errs.push('Last name is longer than 200 characters.');
      if (!email) errs.push('Email is missing.');
      else if (!RE.email.test(email) || email.length > 254) errs.push('Email isn’t valid.');
      else {
        const ex = this.store.users().find((u) => u.email.toLowerCase() === email.toLowerCase());
        if (ex)
          errs.push(
            `Email belongs to an existing user (${effStatus(ex)}). Resend their invitation instead, if needed.`,
          );
        else if (seen.has(email.toLowerCase()))
          errs.push('Email appears more than once in this file.');
        seen.add(email.toLowerCase());
      }
      if (!validPhone(phone)) errs.push('Phone number isn’t valid.');
      const role: Role | '' =
        roleIn === 'party admin' ? 'Party Admin' : roleIn === 'adjuster' ? 'Adjuster' : '';
      if (!role) errs.push('Role must be Party Admin or Adjuster.');
      const access: string[] = [];
      if (role === 'Adjuster' && grp) {
        for (const part of grp
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean)) {
          const [gName, bName] = part.split(/\s+[–-]\s+/).map((s) => s.trim());
          const g = groups.find((x) => x.name.toLowerCase() === (gName || '').toLowerCase());
          const bs = g
            ? g.brands.filter(
                (b) => b.on && (!bName || b.name.toLowerCase() === bName.toLowerCase()),
              )
            : [];
          if (!g || !bs.length) errs.push(`Insurer group or brand not found: ${part}.`);
          else bs.forEach((b) => access.push(g.name + '|' + b.name));
        }
      }
      const user: NewUser | null = errs.length
        ? null
        : {
            first,
            last,
            email,
            phone,
            role: role as Role,
            allGroups: role === 'Adjuster' && !!grp ? false : true,
            access: role === 'Adjuster' && grp ? [...new Set(access)] : [],
          };
      return { n: i + 2, raw, errs, user };
    });
  }
  errorReport() {
    const rows = this.bulkBad().map((r) => ({ Row: r.n, ...r.raw, Error: r.errs.join(' ') }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Errors');
    XLSX.writeFile(wb, 'SceneCapture users error report.xlsx');
  }
  addBulk() {
    const ok = this.bulkOk();
    if (!ok.length) return;
    this.admin.addUsers(
      this.orgId(),
      ok.map((r) => r.user!),
      this.me,
    );
    this.bulkOpen.set(false);
    this.bulkRows.set(null);
    this.flash.show(`${ok.length} users added. Welcome emails have been sent.`);
  }
}
