import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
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

interface OrgForm {
  name: string;
  code: string;
  first: string;
  last: string;
  email: string;
  phone: string;
  same: boolean;
  dFirst: string;
  dLast: string;
  dEmail: string;
}
const blank = (): OrgForm => ({
  name: '',
  code: '',
  first: '',
  last: '',
  email: '',
  phone: '',
  same: false,
  dFirst: '',
  dLast: '',
  dEmail: '',
});

/** The GSA's home page: all insurer organisations, with a side panel to create, view, edit, deactivate and reactivate. */
@Component({
  selector: 'sc-organisations',
  imports: [FormsModule, BannerComponent, ConfirmComponent, DateRangeComponent],
  templateUrl: './organisations.component.html',
  styleUrl: './organisations.component.scss',
})
export class OrganisationsComponent {
  readonly store = inject(Store);
  private admin = inject(UserAdmin);
  private auth = inject(Auth);
  readonly flash = inject(Flash);

  // ---------- list ----------
  q = signal('');
  status = signal<'All' | 'Active' | 'Deactivated'>('All');
  from = signal('');
  to = signal('');
  readonly page = signal(1);
  readonly size = 25;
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
      .sort((a, b) => a.name.localeCompare(b.name));
  });
  readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.size)));
  readonly rows = computed(() => {
    const p = Math.min(this.page(), this.pages());
    return this.filtered().slice((p - 1) * this.size, p * this.size);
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
    return [o.first, o.last].filter(Boolean).join(' ');
  }
  defaultAdmin(o: Org) {
    return this.admin.defaultOf(o.id);
  }
  dname(o: Org) {
    const d = this.defaultAdmin(o);
    return d ? fullName(d) : '—';
  }

  // ---------- side panel ----------
  readonly mode = signal<'create' | 'view' | 'edit' | null>(null);
  readonly sel = signal<Org | null>(null);
  f: OrgForm = blank();
  private orig = '';
  E: Record<string, string> = {};
  readonly panelMsg = signal<{ kind: 'ok' | 'err'; text: string } | null>(null);
  readonly discard = signal<'cancel' | 'close' | null>(null);
  readonly confirm = signal<'deactivate' | 'reactivate' | null>(null);
  private panelTimer: ReturnType<typeof setTimeout> | undefined;

  dirty() {
    return JSON.stringify(this.f) !== this.orig;
  }
  private snapshot() {
    this.orig = JSON.stringify(this.f);
  }
  openCreate() {
    this.f = blank();
    this.snapshot();
    this.E = {};
    this.sel.set(null);
    this.panelMsg.set(null);
    this.mode.set('create');
  }
  openView(o: Org) {
    this.sel.set(o);
    this.fillFrom(o);
    this.E = {};
    this.panelMsg.set(null);
    this.mode.set('view');
  }
  private fillFrom(o: Org) {
    this.f = {
      ...blank(),
      name: o.name,
      code: o.code,
      first: o.first,
      last: o.last,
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
    this.E = {};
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
    this.E = {};
    this.mode.set('view');
  }
  closePanel() {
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
    this.f.dFirst = this.f.first;
    this.f.dLast = this.f.last;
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
  /** Save is off until mandatory fields are filled (create) or something changed (edit). */
  canSave() {
    const f = this.f;
    if (this.mode() === 'edit') return this.dirty();
    return !!(
      f.name.trim() &&
      f.code.trim() &&
      f.last.trim() &&
      f.email.trim() &&
      f.dLast.trim() &&
      f.dEmail.trim()
    );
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
      if (!/^[A-Za-z0-9]{2,10}$/.test(f.code.trim())) E['code'] = 'Use 2–10 letters or numbers.';
      else if (this.store.orgs().some((o) => o.code.toLowerCase() === f.code.trim().toLowerCase()))
        E['code'] = 'This short code is already in use.';
    }
    if (!f.last.trim()) E['last'] = 'Enter the contact’s last name.';
    if (!RE.email.test(f.email.trim())) E['email'] = 'Enter a valid email address.';
    if (!validPhone(f.phone.trim())) E['phone'] = 'Enter a valid phone number.';
    if (this.mode() === 'create') {
      if (!f.dLast.trim()) E['dLast'] = 'Enter the Default Party Admin’s last name.';
      if (!RE.email.test(f.dEmail.trim())) E['dEmail'] = 'Enter a valid email address.';
      else if (this.admin.emailTaken(f.dEmail))
        E['dEmail'] = 'A user with this email already exists.';
    }
    return E;
  }
  save() {
    this.E = this.validate();
    if (Object.keys(this.E).length) return;
    const by = this.auth.user()!,
      f = this.f;
    if (this.mode() === 'create') {
      this.admin.createOrg(f, { first: f.dFirst, last: f.dLast, email: f.dEmail }, by);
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
