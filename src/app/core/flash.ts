import { Injectable, signal } from '@angular/core';

export interface FlashMsg {
  id: number;
  kind: 'ok' | 'err' | 'info';
  text: string;
  /** Stays until dismissed (used on the sign-in page). */
  sticky: boolean;
}

/** One page-level message shown at the top of the page the user lands on. Closes after 7 seconds or with ✕. */
@Injectable({ providedIn: 'root' })
export class Flash {
  readonly msg = signal<FlashMsg | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;
  show(text: string, kind: FlashMsg['kind'] = 'ok', sticky = false) {
    clearTimeout(this.timer);
    const id = Date.now() + Math.random();
    this.msg.set({ id, kind, text, sticky });
    if (!sticky) this.timer = setTimeout(() => this.close(id), 7000);
  }
  close(id?: number) {
    if (id !== undefined && this.msg()?.id !== id) return;
    clearTimeout(this.timer);
    this.msg.set(null);
  }
}
