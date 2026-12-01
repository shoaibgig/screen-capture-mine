import { Injectable, computed, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Role, User } from './models';
import { Store } from './store';

@Injectable({ providedIn: 'root' })
export class Auth {
  private store = inject(Store);
  readonly userId = signal<string | null>(sessionStorage.getItem('sc-user'));
  readonly user = computed<User | undefined>(() =>
    this.store.users().find((u) => u.id === this.userId()),
  );
  readonly name = computed(() => (this.user() ? `${this.user()!.first} ${this.user()!.last}` : ''));
  has(r: Role) {
    return !!this.user()?.roles.includes(r);
  }
  login(email: string, password: string): string {
    const u = this.store.users().find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    if (!u || u.password !== password) return 'Email or password is incorrect.';
    if (u.status === 'Deactivated') return 'This account is deactivated. Contact your admin.';
    this.userId.set(u.id);
    sessionStorage.setItem('sc-user', u.id);
    return '';
  }
  logout() {
    this.userId.set(null);
    sessionStorage.removeItem('sc-user');
  }
}
export const staffGuard: CanActivateFn = () => {
  const a = inject(Auth);
  return a.user() ? true : inject(Router).parseUrl('/login');
};
export const roleGuard =
  (r: Role): CanActivateFn =>
  () => {
    const a = inject(Auth);
    return a.has(r) ? true : inject(Router).parseUrl(a.user() ? '/forbidden' : '/login');
  };
