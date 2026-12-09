import { Injectable, NgZone, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Auth, MSG, rememberReturn } from './auth';

const KEY = 'sc-activity';
/** Defaults: 30 minutes of inactivity, warning 2 minutes before. For testing, set localStorage 'sc-idle-min' (e.g. 3) to shorten it. */
function limits() {
  let min = 30;
  try {
    const t = Number(localStorage.getItem('sc-idle-min'));
    if (t > 0) min = t;
  } catch {
    /* ignore */
  }
  return { idle: min * 60e3, warn: Math.max(min - 2, min / 2) * 60e3 };
}

/** Signs staff out after inactivity. Activity in any open SceneCapture tab counts. */
@Injectable({ providedIn: 'root' })
export class IdleTimer {
  private auth = inject(Auth);
  private router = inject(Router);
  private zone = inject(NgZone);
  /** Seconds left while the warning is showing, otherwise null. */
  readonly warning = signal<number | null>(null);
  private timer: ReturnType<typeof setInterval> | undefined;
  private lastWrite = 0;
  private bound = (e: Event) => this.activity(e);
  private events = ['mousedown', 'keydown', 'scroll', 'touchstart', 'click', 'mousemove'];

  start() {
    this.stop();
    this.touch(true);
    this.zone.runOutsideAngular(() => {
      this.events.forEach((e) =>
        window.addEventListener(e, this.bound, { passive: true, capture: true }),
      );
      this.timer = setInterval(() => this.tick(), 1000);
    });
  }
  stop() {
    this.events.forEach((e) => window.removeEventListener(e, this.bound, true));
    clearInterval(this.timer);
    this.timer = undefined;
    this.warning.set(null);
  }
  /** "Stay signed in". */
  stay() {
    this.warning.set(null);
    this.touch(true);
  }
  private last() {
    try {
      return Number(localStorage.getItem(KEY)) || Date.now();
    } catch {
      return Date.now();
    }
  }
  private touch(force = false) {
    const now = Date.now();
    if (!force && now - this.lastWrite < 3000) return;
    this.lastWrite = now;
    try {
      localStorage.setItem(KEY, String(now));
    } catch {
      /* ignore */
    }
  }
  private activity(e: Event) {
    // While the warning shows, only "Stay signed in" counts.
    if (this.warning() !== null) return;
    if (e.type === 'mousemove' && Date.now() - this.lastWrite < 5000) return;
    this.touch();
  }
  private tick() {
    const { idle, warn } = limits();
    const gone = Date.now() - this.last();
    this.zone.run(() => {
      if (gone >= idle) {
        rememberReturn(this.router.url);
        this.stop();
        this.auth.logout(MSG.idle, 'info');
        this.router.navigateByUrl('/login');
      } else if (gone >= warn) {
        this.warning.set(Math.ceil((idle - gone) / 1000));
      } else if (this.warning() !== null) {
        // Another tab was active, so the timer started again.
        this.warning.set(null);
      }
    });
  }
}
