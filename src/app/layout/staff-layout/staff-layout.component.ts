import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Auth } from '../../core/auth';
import { Store } from '../../core/store';
import { ThemeAppearance, ThemeService } from '../../core/theme';

@Component({
  selector: 'sc-staff-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './staff-layout.component.html',
  styleUrl: './staff-layout.component.scss',
})
export class StaffLayoutComponent {
  readonly auth = inject(Auth);
  readonly store = inject(Store);
  readonly themeService = inject(ThemeService);
  private router = inject(Router);

  readonly bell = signal(false);
  readonly accountOpen = signal(false);
  readonly themeMenuOpen = signal(false);
  readonly navOpen = signal(false);
  readonly sidebarCollapsed = signal(false);
  readonly setupOpen = signal(true);

  readonly unread = computed(() => this.store.notices().filter(n => !n.read).length);
  readonly initials = computed(() => (this.auth.name() || '?').split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase());

  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      this.navOpen.set(false);
      this.bell.set(false);
      this.accountOpen.set(false);
      this.themeMenuOpen.set(false);
    });
  }

  isSetupActive(): boolean {
    return this.router.url.startsWith('/setup');
  }

  toggleBell() {
    this.accountOpen.set(false);
    this.themeMenuOpen.set(false);
    this.bell.update(v => !v);
  }

  toggleAccount() {
    this.bell.set(false);
    this.themeMenuOpen.set(false);
    this.accountOpen.update(v => !v);
  }

  toggleThemeMenu() {
    this.bell.set(false);
    this.accountOpen.set(false);
    this.themeMenuOpen.update(v => !v);
  }

  changeTheme(t: ThemeAppearance) {
    this.themeService.setTheme(t);
    this.themeMenuOpen.set(false);
  }

  read(id: number) {
    this.store.mut(s => {
      const n = s.notices.find(x => x.id === id);
      if (n) n.read = true;
    });
    this.bell.set(false);
  }

  markAll() {
    this.store.mut(s => s.notices.forEach(n => (n.read = true)));
  }

  logout() {
    this.auth.logout();
    this.router.navigateByUrl('/login');
  }
}
