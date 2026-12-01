import { Injectable, signal } from '@angular/core';
export interface ToastMsg {
  id: number;
  text: string;
  kind: 'ok' | 'err' | 'info';
}
@Injectable({ providedIn: 'root' })
export class Toast {
  readonly items = signal<ToastMsg[]>([]);
  show(text: string, kind: ToastMsg['kind'] = 'ok', ms = 4000) {
    const id = Date.now() + Math.random();
    this.items.update((a) => [...a, { id, text, kind }]);
    setTimeout(() => this.items.update((a) => a.filter((t) => t.id !== id)), ms);
  }
}
