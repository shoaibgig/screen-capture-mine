import { Injectable, signal } from '@angular/core';

export type ThemeAppearance = 'default' | 'dark' | 'auto';
const KEY = 'sc_theme_appearance';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<ThemeAppearance>(this.readStored());
  readonly effective = signal<'default' | 'dark'>('default');

  constructor() {
    this.apply(this.theme());
    if (typeof window !== 'undefined' && window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (this.theme() === 'auto') this.apply('auto');
      });
    }
  }

  private readStored(): ThemeAppearance {
    try {
      const v = localStorage.getItem(KEY);
      if (v === 'default' || v === 'dark' || v === 'auto') return v;
    } catch {}
    return 'default';
  }

  getTheme(): ThemeAppearance {
    return this.theme();
  }

  setTheme(t: ThemeAppearance) {
    this.theme.set(t);
    try {
      localStorage.setItem(KEY, t);
    } catch {}
    this.apply(t);
  }

  toggleTheme() {
    this.setTheme(this.effective() === 'dark' ? 'default' : 'dark');
  }

  private apply(t: ThemeAppearance) {
    if (typeof document === 'undefined') return;
    const eff: 'default' | 'dark' =
      t === 'auto'
        ? typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'default'
        : t;
    this.effective.set(eff);
    document.documentElement.setAttribute('data-hs-theme-appearance', eff);
    document.documentElement.setAttribute('data-bs-theme', eff);
    if (document.body) {
      document.body.setAttribute('data-hs-theme-appearance', eff);
      document.body.setAttribute('data-bs-theme', eff);
    }
  }
}
