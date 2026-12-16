import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { Claim, Permission, ROLE_PERMS, Role, User } from './models';
import { Flash } from './flash';
import { Store } from './store';
import { RE, dmy, nowStamp, todayIso } from './util';
import { LOCK_MS, MAX_FAILS, effStatus, fullName, homeFor, pwErrors, rolesForUrl } from './users';

export const MSG = {
  wrong: 'Email or password is incorrect.',
  deactivated: 'This account is deactivated. Contact your admin.',
  orgOff: 'Your organisation’s access to SceneCapture is turned off.',
  tempGone: 'Your temporary password is no longer valid. Ask your admin to send a new one.',
  locked: 'Too many attempts. Try again in 15 minutes or reset your password.',
  email: 'Enter a valid email address.',
  idle: 'You were signed out because you were inactive.',
};

export interface LoginResult {
  err: string;
  /** Where to go next. */
  mustSet?: boolean;
}

@Injectable({ providedIn: 'root' })
export class Auth {
  private store = inject(Store);
  private flash = inject(Flash);
  readonly userId = signalFromSession();
  readonly user = computed<User | undefined>(() =>
    this.store.users().find((u) => u.id === this.userId()),
  );
  readonly name = computed(() => (this.user() ? fullName(this.user()!) : ''));
  readonly role = computed<Role | undefined>(() => this.user()?.role);
  readonly org = computed(() => this.store.orgs().find((o) => o.id === this.user()?.orgId));
  readonly home = computed(() => homeFor(this.user()));

  constructor() {
    // Staff see and change the setup of their own organisation. The GSA picks one on the setup page.
    effect(() => {
      const u = this.user();
      untracked(() => this.store.scope.set(u && u.role !== 'GSA' ? u.orgId : ''));
    });
  }
  has(r: Role) {
    return this.user()?.role === r;
  }
  /** Whether the signed-in user holds a named permission (never check role names for actions). */
  can(p: Permission): boolean {
    const r = this.user()?.role;
    return !!r && ROLE_PERMS[r].includes(p);
  }
  hasAny(...r: Role[]) {
    const x = this.user()?.role;
    return !!x && r.includes(x);
  }
  /** Whether the signed-in user may still use SceneCapture (not deactivated, organisation on). */
  get valid(): boolean {
    const u = this.user();
    if (!u) return false;
    const s = effStatus(u);
    if (s !== 'Active' && !(s === 'Invited' && !u.pwSet)) return false;
    return u.role === 'GSA' || !!this.org()?.on;
  }
  /** Why the signed-in session is no longer valid, for the sign-in banner. */
  invalidReason(): string {
    const u = this.user();
    if (u && u.role !== 'GSA' && !this.org()?.on) return MSG.orgOff;
    return MSG.deactivated;
  }

  // ---------- claim visibility ----------
  /** Insurer groups and brands the user may use. Party Admins always get all of them. */
  allowed(u: User | undefined, group: string, brand: string) {
    if (!u || u.role === 'GSA') return false;
    if (u.role === 'Party Admin' || u.allGroups) return true;
    return u.access.includes(group + '|' + brand);
  }
  canSee(c: Claim): boolean {
    const u = this.user();
    if (!u || u.role === 'GSA' || c.orgId !== u.orgId) return false;
    if (u.role === 'Party Admin') return true;
    if (!this.allowed(u, c.group, c.brand)) return false;
    if (!c.adj) return !!c.createdBy && c.createdBy === fullName(u);
    return !!c.adjEmail && c.adjEmail.toLowerCase() === u.email.toLowerCase();
  }
  /** Claims this user may see, everywhere claims appear. */
  readonly claims = computed(() => {
    this.user();
    return this.store.claims().filter((c) => this.canSee(c));
  });
  readonly claimIds = computed(() => new Set(this.claims().map((c) => c.id)));
  /** Insurer groups and brands offered when creating a claim. */
  groupsOn() {
    const u = this.user();
    return this.store
      .groupsOn('ins')
      .filter((g) => this.store.brandsOf('ins', g).some((b) => this.allowed(u, g, b)));
  }
  brandsOf(g: string) {
    const u = this.user();
    return this.store.brandsOf('ins', g).filter((b) => this.allowed(u, g, b));
  }
  /** Active users of the user's organisation who have this group and brand, A–Z by last name. */
  eligibleAdjusters(group: string, brand: string): User[] {
    const o = this.user()?.orgId;
    return this.store
      .users()
      .filter(
        (x) =>
          x.orgId === o &&
          x.role !== 'GSA' &&
          x.status === 'Active' &&
          (x.role === 'Party Admin' || x.allGroups || x.access.includes(group + '|' + brand)),
      )
      .sort((a, b) => a.last.localeCompare(b.last) || a.first.localeCompare(b.first));
  }

  // ---------- sign in ----------
  login(emailIn: string, pw: string): LoginResult {
    const email = emailIn.trim();
    if (!RE.email.test(email) || email.length > 254) return { err: MSG.email };
    const st0 = this.store.users().find((x) => x.email.toLowerCase() === email.toLowerCase());
    if (!st0) return { err: MSG.wrong };
    const now = Date.now();
    if (st0.lockedUntil > now) return { err: MSG.locked };
    const status = effStatus(st0);
    if (st0.password !== pw) {
      let locked = false;
      this.store.mut((s) => {
        const u = s.users.find((x) => x.id === st0.id)!;
        u.fails = (u.fails || 0) + 1;
        if (u.fails >= MAX_FAILS) {
          u.lockedUntil = now + LOCK_MS;
          u.fails = 0;
          locked = true;
          s.audit.unshift({ at: nowStamp(), by: fullName(u), text: `Account locked: ${u.email}` });
        }
      });
      return { err: locked ? MSG.locked : MSG.wrong };
    }
    if (status === 'Deactivated') return { err: MSG.deactivated };
    const org = this.store.orgs().find((o) => o.id === st0.orgId);
    if (st0.role !== 'GSA' && org && !org.on) return { err: MSG.orgOff };
    if (status === 'Invite expired' || status === 'Invitation cancelled')
      return { err: MSG.tempGone };
    this.store.mut((s) => {
      const u = s.users.find((x) => x.id === st0.id)!;
      u.fails = 0;
      u.lockedUntil = 0;
      if (u.pwSet) u.lastSeen = dmy(todayIso());
      s.audit.unshift({ at: nowStamp(), by: fullName(u), text: `Signed in: ${u.email}` });
    });
    this.start(st0.id);
    this.flash.close();
    return { err: '', mustSet: !st0.pwSet };
  }
  start(id: string) {
    this.userId.set(id);
    try {
      sessionStorage.setItem('sc-user', id);
    } catch {
      /* ignore */
    }
  }
  logout(reason?: string, kind: 'info' | 'err' = 'info') {
    const u = this.user();
    if (u && reason === undefined)
      this.store.mut((s) =>
        s.audit.unshift({ at: nowStamp(), by: fullName(u), text: `Signed out: ${u.email}` }),
      );
    this.userId.set(null);
    try {
      sessionStorage.removeItem('sc-user');
    } catch {
      /* ignore */
    }
    if (reason) this.flash.show(reason, kind, true);
  }

  // ---------- passwords ----------
  /** Sends a reset link. The same answer is given whether or not the email is registered. */
  requestReset(emailIn: string) {
    const email = emailIn.trim().toLowerCase();
    this.store.mut((s) => {
      const u = s.users.find((x) => x.email.toLowerCase() === email);
      if (!u) return;
      s.resets.forEach((r) => r.email === email && (r.used = true));
      const token = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
      s.resets.push({ token, email, at: Date.now(), used: false });
      s.mails.unshift({
        id: Date.now() + Math.random(),
        to: u.email,
        subject: 'Reset your SceneCapture password',
        greeting: `Hi ${u.first || u.last},`,
        body: 'We received a request to reset your SceneCapture password. This link works once and expires in 15 minutes.',
        button: { label: 'Reset password', link: '/reset-password/' + token },
        footer: 'If you didn’t ask for this, you can ignore this email.',
        at: nowStamp(),
      });
    });
  }
  resetOk(token: string) {
    const r = this.store.s().resets.find((x) => x.token === token);
    return !!r && !r.used && Date.now() - r.at <= 15 * 60e3;
  }
  /** Returns the unmet-rule messages. Empty means the password was saved. */
  completeReset(token: string, pw: string): string[] {
    const r = this.store.s().resets.find((x) => x.token === token);
    const u = r && this.store.users().find((x) => x.email.toLowerCase() === r.email);
    if (!r || !u) return ['This link has expired. Request a new one.'];
    const errs = pwErrors(pw, u.password, !u.pwSet, u.pwHistory);
    if (errs.length) return errs;
    this.store.mut((s) => {
      const x = s.users.find((q) => q.id === u.id)!;
      s.resets.forEach((q) => q.email === r.email && (q.used = true));
      x.pwHistory = [...x.pwHistory, x.password].filter(Boolean).slice(-3);
      x.password = pw;
      x.fails = 0;
      x.lockedUntil = 0;
      if (!x.pwSet) {
        x.pwSet = true;
        x.status = 'Active';
      }
      s.audit.unshift({ at: nowStamp(), by: fullName(x), text: `Password reset: ${x.email}` });
    });
    return [];
  }
  /** First sign-in: replaces the temporary password. */
  completeFirst(pw: string): string[] {
    const u = this.user();
    if (!u) return ['Sign in again.'];
    const errs = pwErrors(pw, u.password, true, u.pwHistory);
    if (errs.length) return errs;
    this.store.mut((s) => {
      const x = s.users.find((q) => q.id === u.id)!;
      x.pwHistory = [x.password];
      x.password = pw;
      x.pwSet = true;
      x.status = 'Active';
      x.emailFailed = false;
      x.lastSeen = dmy(todayIso());
      s.audit.unshift({ at: nowStamp(), by: fullName(x), text: `Password set: ${x.email}` });
    });
    return [];
  }
}

function signalFromSession() {
  let v: string | null = null;
  try {
    v = sessionStorage.getItem('sc-user');
  } catch {
    /* ignore */
  }
  return signal<string | null>(v);
}
const RETURN_KEY = 'sc-return';
export const rememberReturn = (url: string) => {
  try {
    sessionStorage.setItem(RETURN_KEY, url);
  } catch {
    /* ignore */
  }
};
/** The page the user was on before being signed out, if their role may open it. */
export function takeReturn(role: Role | undefined): string | null {
  let url: string | null = null;
  try {
    url = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    /* ignore */
  }
  return url && role && rolesForUrl(url).includes(role) ? url : null;
}

export const staffGuard: CanActivateFn = (
  _r: ActivatedRouteSnapshot,
  state: RouterStateSnapshot,
) => {
  const a = inject(Auth);
  const router = inject(Router);
  if (!a.user()) {
    rememberReturn(state.url);
    return router.parseUrl('/login');
  }
  if (!a.valid) {
    const msg = a.invalidReason();
    a.logout(msg, 'err');
    return router.parseUrl('/login');
  }
  if (!a.user()!.pwSet) return router.parseUrl('/set-password');
  return true;
};
export const roleGuard =
  (...roles: Role[]): CanActivateFn =>
  () => {
    const a = inject(Auth);
    return a.hasAny(...roles) ? true : inject(Router).parseUrl(a.user() ? '/forbidden' : '/login');
  };
/** A page opens only for users who hold at least one of the named permissions. */
export const permissionGuard =
  (...perms: Permission[]): CanActivateFn =>
  () => {
    const a = inject(Auth);
    return perms.some((p) => a.can(p))
      ? true
      : inject(Router).parseUrl(a.user() ? '/forbidden' : '/login');
  };
/** A claim page opens only for users who may see that claim. */
export const claimGuard: CanActivateFn = (route) => {
  const a = inject(Auth);
  const c = inject(Store).claim(route.paramMap.get('id') || '');
  if (!c) return inject(Router).parseUrl('/forbidden?claim=missing');
  return a.canSee(c) ? true : inject(Router).parseUrl('/forbidden?claim=1');
};
/** The login page is for signed-out users; signed-in users go to their home page. */
export const loggedOutGuard: CanActivateFn = () => {
  const a = inject(Auth);
  const r = inject(Router);
  return a.user() && a.valid && a.user()!.pwSet ? r.parseUrl(a.home()) : true;
};
/** The Set password page needs a signed-in user who still has a temporary password. */
export const firstSignInGuard: CanActivateFn = () => {
  const a = inject(Auth);
  const r = inject(Router);
  if (!a.user()) return r.parseUrl('/login');
  return a.user()!.pwSet ? r.parseUrl(a.home()) : true;
};
