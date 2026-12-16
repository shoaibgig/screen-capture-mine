import { Injectable } from '@angular/core';

/** Keeps each dashboard's view while the user opens a claim and comes back (breadcrumb or Back). */
@Injectable({ providedIn: 'root' })
export class DashState {
  private m = new Map<string, unknown>();
  get<T>(k: string): T | undefined {
    return this.m.get(k) as T | undefined;
  }
  set(k: string, v: unknown) {
    this.m.set(k, v);
  }
  /** Opening a dashboard from the menu, or signing in again, starts with the defaults. */
  clear(k?: string) {
    k ? this.m.delete(k) : this.m.clear();
  }
}
