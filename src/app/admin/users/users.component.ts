import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../../core/auth';
import { User } from '../../core/models';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';
import { RE } from '../../core/util';

@Component({
  selector: 'sc-users',
  imports: [FormsModule],
  templateUrl: './users.component.html',
  styleUrl: './users.component.scss',
})
export class UsersComponent {
  readonly store = inject(Store);
  readonly auth = inject(Auth);
  private toast = inject(Toast);
  q = '';
  fRole = '';
  fStatus = '';
  E: Record<string, string> = {};
  readonly f = signal<User | null>(null);
  f2(v: User | null) {
    this.f.set(v);
  }
  list() {
    const q = this.q.toLowerCase();
    return this.store
      .users()
      .filter(
        (u) =>
          (!q || (u.first + ' ' + u.last + ' ' + u.email).toLowerCase().includes(q)) &&
          (!this.fRole || u.roles.includes(this.fRole as any)) &&
          (!this.fStatus || u.status === this.fStatus),
      );
  }
  access(u: User) {
    if (u.allGroups) return 'All groups';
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
  open(u: User | null) {
    this.E = {};
    this.f.set(
      u
        ? structuredClone(u)
        : {
            id: '',
            first: '',
            last: '',
            email: '',
            password: 'demo123',
            roles: ['Adjuster'],
            allGroups: false,
            access: [],
            status: 'Invited',
            lastSeen: '—',
          },
    );
  }
  role(r: 'Admin' | 'Adjuster') {
    const f = this.f()!;
    f.roles = f.roles.includes(r) ? f.roles.filter((x) => x !== r) : [...f.roles, r];
  }
  allOf(g: string) {
    const gr = this.store.groups().ins.find((x) => x.name === g)!;
    return gr.brands.every((b) => this.f()!.access.includes(g + '|' + b.name));
  }
  grp(g: string) {
    const f = this.f()!,
      gr = this.store.groups().ins.find((x) => x.name === g)!,
      on = !this.allOf(g);
    f.access = f.access.filter((k) => !k.startsWith(g + '|'));
    if (on) gr.brands.forEach((b) => f.access.push(g + '|' + b.name));
  }
  brand(k: string) {
    const f = this.f()!;
    f.access = f.access.includes(k) ? f.access.filter((x) => x !== k) : [...f.access, k];
  }
  save() {
    const f = this.f()!,
      E: Record<string, string> = {};
    if (!f.first.trim()) E['first'] = 'Enter a first name.';
    if (!f.last.trim()) E['last'] = 'Enter a last name.';
    if (!RE.email.test(f.email)) E['email'] = 'Enter a valid work email.';
    else if (
      !f.id &&
      this.store.users().some((u) => u.email.toLowerCase() === f.email.toLowerCase())
    )
      E['email'] = 'A user with this email already exists.';
    if (!f.roles.length) E['role'] = 'Choose at least one role.';
    if (!f.allGroups && !f.access.length) E['acc'] = 'Select at least one group or brand.';
    const was = this.store.users().find((u) => u.id === f.id);
    if (
      was?.roles.includes('Admin') &&
      !f.roles.includes('Admin') &&
      this.store.users().filter((u) => u.roles.includes('Admin') && u.status === 'Active')
        .length === 1
    )
      E['admin'] = 'At least one active admin is needed. Give another user the Admin role first.';
    this.E = E;
    if (Object.keys(E).length) return;
    this.store.mut((s) => {
      if (f.id) {
        const i = s.users.findIndex((u) => u.id === f.id);
        s.users[i] = f;
      } else s.users.push({ ...f, id: 'u' + Date.now() });
    });
    this.toast.show(f.id ? 'User updated.' : `Invite sent to ${f.email}.`);
    this.f.set(null);
  }
  act(u: User) {
    if (u.status === 'Invited') {
      this.toast.show(`Invite resent to ${u.email}.`, 'info');
      return;
    }
    if (
      u.status === 'Active' &&
      u.roles.includes('Admin') &&
      this.store.users().filter((x) => x.roles.includes('Admin') && x.status === 'Active')
        .length === 1
    ) {
      this.toast.show('At least one active admin is needed.', 'err');
      return;
    }
    if (
      u.status === 'Active' &&
      !confirm(`Deactivate ${u.first} ${u.last}? They won’t be able to sign in.`)
    )
      return;
    this.store.mut((s) => {
      const x = s.users.find((q) => q.id === u.id)!;
      x.status = x.status === 'Active' ? 'Deactivated' : 'Active';
    });
    this.toast.show(u.status === 'Active' ? 'User deactivated.' : 'User reactivated.');
  }
}
