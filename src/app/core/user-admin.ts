import { blankSetup } from './seed';
import { Injectable, inject } from '@angular/core';
import { Claim, Org, Role, User } from './models';
import { State, Store } from './store';
import { dmy, nowStamp, todayIso } from './util';
import { fullName, greetName, tempPassword } from './users';

export interface NewUser {
  first: string;
  last: string;
  email: string;
  phone: string;
  role: Role;
  allGroups: boolean;
  access: string[];
}

/** Everything that changes users and organisations. Each change is written to the audit log. */
@Injectable({ providedIn: 'root' })
export class UserAdmin {
  private store = inject(Store);

  // ---------- lookups ----------
  emailTaken(email: string, exceptId = '') {
    const e = email.trim().toLowerCase();
    return this.store.users().some((u) => u.id !== exceptId && u.email.toLowerCase() === e);
  }
  org(id: string) {
    return this.store.orgs().find((o) => o.id === id);
  }
  defaultOf(orgId: string) {
    return this.store.users().find((u) => u.orgId === orgId && u.isDefault);
  }
  /** Open claims assigned to this user (anything not Closed). */
  openClaims(u: User, st = this.store.s()): Claim[] {
    return st.claims.filter(
      (c) =>
        c.orgId === u.orgId &&
        c.status !== 'Closed' &&
        !!c.adjEmail &&
        c.adjEmail.toLowerCase() === u.email.toLowerCase(),
    );
  }

  // ---------- audit and email ----------
  log(st: State, by: string, text: string) {
    st.audit.unshift({ at: nowStamp(), by, text });
  }
  /** "Sends" the welcome email with a new temporary password. Emails that start with "bounce" simulate a delivery failure. */
  private welcome(st: State, u: User, inviter: string) {
    const org = st.orgs.find((o) => o.id === u.orgId);
    const temp = tempPassword();
    u.password = temp;
    u.pwSet = false;
    u.invitedAt = Date.now();
    u.status = 'Invited';
    u.emailFailed = /^bounce/i.test(u.email);
    st.mails.unshift({
      id: Date.now() + Math.random(),
      to: u.email,
      subject: 'You’ve been added to SceneCapture',
      greeting: `Hi ${greetName(u)},`,
      body: `${inviter} has added you to SceneCapture for ${org?.name ?? ''} as a ${u.role}. Sign in with your email and the temporary password below. You’ll be asked to set your own password. Your temporary password is valid for 72 hours from when this email was sent.`,
      details: [`Email: ${u.email}`, `Temporary password: ${temp}`],
      button: { label: 'Sign in to SceneCapture', link: '/login' },
      footer: 'If you weren’t expecting this email, you can ignore it.',
      at: nowStamp(),
      failed: u.emailFailed,
    });
    this.log(
      st,
      inviter,
      `Welcome email ${u.emailFailed ? 'could not be delivered' : 'sent'} to ${u.email}`,
    );
  }
  private restored(st: State, u: User, by: string) {
    const org = st.orgs.find((o) => o.id === u.orgId);
    st.mails.unshift({
      id: Date.now() + Math.random(),
      to: u.email,
      subject: 'Your SceneCapture access has been restored',
      greeting: `Hi ${greetName(u)},`,
      body: `Your access to SceneCapture for ${org?.name ?? ''} has been restored. You can sign in with your email and your existing password.`,
      button: { label: 'Sign in to SceneCapture', link: '/login' },
      footer: 'If you’ve forgotten your password, select Forgot password? on the sign-in page.',
      at: nowStamp(),
    });
    this.log(st, by, `Access restored email sent to ${u.email}`);
  }
  private blank(orgId: string, d: NewUser): User {
    return {
      id: 'u' + Date.now() + Math.floor(Math.random() * 1000),
      orgId,
      first: d.first.trim(),
      last: d.last.trim(),
      email: d.email.trim(),
      phone: d.phone.trim(),
      password: '',
      pwSet: false,
      pwHistory: [],
      role: d.role,
      isDefault: false,
      allGroups: d.role === 'Party Admin' ? true : d.allGroups,
      access: d.role === 'Party Admin' || d.allGroups ? [] : [...d.access],
      status: 'Invited',
      lastSeen: 'Never',
      added: dmy(todayIso()),
      invitedAt: 0,
      emailFailed: false,
      fails: 0,
      lockedUntil: 0,
    };
  }
  /** Inviter shown in the welcome email: the admin's name, or "Gigaforce" for the GSA. */
  inviterName(by: User) {
    return by.role === 'GSA' ? 'Gigaforce' : fullName(by);
  }

  // ---------- organisations ----------
  createOrg(
    o: Pick<Org, 'name' | 'code' | 'first' | 'last' | 'email' | 'phone' | 'prefix' | 'middle' | 'suffix'>,
    pa: { first: string; last: string; email: string; prefix?: string; middle?: string; suffix?: string },
    by: User,
  ) {
    this.store.mut((st) => {
      const org: Org = {
        id: 'o' + Date.now(),
        name: o.name.trim(),
        code: o.code.trim().toUpperCase(),
        on: true,
        prefix: (o.prefix ?? '').trim(),
        first: o.first.trim(),
        middle: (o.middle ?? '').trim(),
        last: o.last.trim(),
        suffix: (o.suffix ?? '').trim(),
        email: o.email.trim(),
        phone: o.phone.trim(),
        created: dmy(todayIso()),
      };
      st.orgs.push(org);
      (st.setups ??= {})[org.id] = blankSetup();
      const u = this.blank(org.id, {
        ...pa,
        phone: '',
        role: 'Party Admin',
        allGroups: true,
        access: [],
      });
      u.isDefault = true;
      st.users.push(u);
      this.welcome(st, u, this.inviterName(by));
      this.log(st, fullName(by), `Organisation ${org.name} created`);
    });
  }
  updateOrg(id: string, o: Pick<Org, 'name' | 'first' | 'last' | 'email' | 'phone' | 'prefix' | 'middle' | 'suffix'>, by: User) {
    this.store.mut((st) => {
      const x = st.orgs.find((q) => q.id === id)!;
      const diff = (Object.keys(o) as (keyof typeof o)[]).filter(
        (k) => (x[k] ?? '') !== (o[k] ?? '').trim(),
      );
      diff.forEach((k) => (x[k] = (o[k] ?? '').trim()));
      this.log(
        st,
        fullName(by),
        `Organisation ${x.name} edited (${diff.join(', ') || 'no changes'})`,
      );
    });
  }
  /** Users still Active in the organisation, other than the Default Party Admin. */
  activeNonDefault(orgId: string) {
    return this.store
      .users()
      .filter((u) => u.orgId === orgId && !u.isDefault && u.status === 'Active');
  }
  deactivateOrg(id: string, by: User) {
    this.store.mut((st) => {
      const org = st.orgs.find((o) => o.id === id)!;
      org.on = false;
      const d = st.users.find((u) => u.orgId === id && u.isDefault);
      if (d) d.status = 'Deactivated';
      this.log(st, fullName(by), `Organisation ${org.name} deactivated`);
    });
  }
  reactivateOrg(id: string, by: User) {
    this.store.mut((st) => {
      const org = st.orgs.find((o) => o.id === id)!;
      org.on = true;
      const d = st.users.find((u) => u.orgId === id && u.isDefault);
      if (d) {
        if (d.pwSet) {
          d.status = 'Active';
          this.restored(st, d, fullName(by));
        } else this.welcome(st, d, this.inviterName(by));
      }
      this.log(st, fullName(by), `Organisation ${org.name} reactivated`);
    });
  }

  // ---------- users ----------
  addUser(orgId: string, d: NewUser, by: User) {
    this.store.mut((st) => {
      const u = this.blank(orgId, d);
      st.users.push(u);
      this.welcome(st, u, this.inviterName(by));
      this.log(st, fullName(by), `User ${u.email} added as ${u.role}`);
    });
  }
  addUsers(orgId: string, rows: NewUser[], by: User) {
    this.store.mut((st) => {
      rows.forEach((d) => {
        const u = this.blank(orgId, d);
        st.users.push(u);
        this.welcome(st, u, this.inviterName(by));
      });
      this.log(st, fullName(by), `Bulk add: ${rows.length} users added`);
    });
  }
  updateUser(id: string, d: Partial<NewUser>, by: User, newDefaultEmail = false) {
    this.store.mut((st) => {
      const u = st.users.find((x) => x.id === id)!;
      const was = JSON.stringify([
        u.first,
        u.last,
        u.phone,
        u.role,
        u.allGroups,
        u.access,
        u.email,
      ]);
      if (d.first !== undefined) u.first = d.first.trim();
      if (d.last !== undefined) u.last = d.last.trim();
      if (d.phone !== undefined) u.phone = d.phone.trim();
      if (d.role && !u.isDefault) u.role = d.role;
      if (u.role === 'Party Admin') {
        u.allGroups = true;
        u.access = [];
      } else {
        if (d.allGroups !== undefined) u.allGroups = d.allGroups;
        if (d.access) u.access = u.allGroups ? [] : [...d.access];
      }
      if (newDefaultEmail && d.email) {
        u.email = d.email.trim();
        this.welcome(st, u, this.inviterName(by));
      }
      const now = JSON.stringify([
        u.first,
        u.last,
        u.phone,
        u.role,
        u.allGroups,
        u.access,
        u.email,
      ]);
      if (was !== now) this.log(st, fullName(by), `User ${u.email} edited`);
    });
  }
  resend(id: string, by: User) {
    this.store.mut((st) => {
      const u = st.users.find((x) => x.id === id)!;
      this.welcome(st, u, this.inviterName(by));
      this.log(st, fullName(by), `Invitation resent to ${u.email}`);
    });
  }
  cancelInvite(id: string, by: User) {
    this.store.mut((st) => {
      const u = st.users.find((x) => x.id === id)!;
      u.status = 'Invitation cancelled';
      u.emailFailed = false;
      this.log(st, fullName(by), `Invitation cancelled for ${u.email}`);
    });
  }
  deactivate(id: string, by: User) {
    this.store.mut((st) => {
      const u = st.users.find((x) => x.id === id)!;
      u.status = 'Deactivated';
      this.log(st, fullName(by), `User ${u.email} deactivated`);
    });
  }
  reactivate(id: string, by: User) {
    this.store.mut((st) => {
      const u = st.users.find((x) => x.id === id)!;
      u.status = 'Active';
      u.fails = 0;
      u.lockedUntil = 0;
      this.restored(st, u, fullName(by));
      this.log(st, fullName(by), `User ${u.email} reactivated`);
    });
  }
  delete(id: string, by: User) {
    this.store.mut((st) => {
      const u = st.users.find((x) => x.id === id)!;
      st.users = st.users.filter((x) => x.id !== id);
      this.log(st, fullName(by), `User ${u.email} deleted`);
    });
  }
  setDefault(orgId: string, userId: string, by: User) {
    this.store.mut((st) => {
      const prev = st.users.find((u) => u.orgId === orgId && u.isDefault);
      const next = st.users.find((u) => u.id === userId)!;
      if (prev) prev.isDefault = false;
      next.isDefault = true;
      next.role = 'Party Admin';
      next.allGroups = true;
      next.access = [];
      this.log(
        st,
        fullName(by),
        `Default Party Admin changed from ${prev ? prev.email : '—'} to ${next.email}`,
      );
    });
  }
}
