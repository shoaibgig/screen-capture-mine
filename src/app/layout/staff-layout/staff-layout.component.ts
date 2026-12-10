import {
  Component,
  DestroyRef,
  HostListener,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Auth } from '../../core/auth';
import { Flash } from '../../core/flash';
import { IdleTimer } from '../../core/idle';
import { Store } from '../../core/store';
import { BannerComponent } from '../../shared/banner/banner.component';
import { ConfirmComponent } from '../../shared/confirm/confirm.component';
import { ThemeAppearance, ThemeService } from '../../core/theme';

@Component({
  selector: 'sc-staff-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, BannerComponent, ConfirmComponent],
  templateUrl: './staff-layout.component.html',
  styleUrl: './staff-layout.component.scss',
})
export class StaffLayoutComponent {
  readonly auth = inject(Auth);
  readonly store = inject(Store);
  readonly themeService = inject(ThemeService);
  readonly flash = inject(Flash);
  readonly idle = inject(IdleTimer);
  private destroy = inject(DestroyRef);
  private router = inject(Router);

  readonly bell = signal(false);
  readonly accountOpen = signal(false);
  readonly themeMenuOpen = signal(false);
  readonly navOpen = signal(false);
  readonly sidebarCollapsed = signal(false);
  readonly setupOpen = signal(true);

  /** Notifications for claims this user may see. */
  readonly notices = computed(() =>
    this.store.notices().filter((n) => this.auth.claimIds().has(n.claimId)),
  );
  readonly unread = computed(() => this.notices().filter((n) => !n.read).length);
  readonly initials = computed(() =>
    (this.auth.name() || '?')
      .split(' ')
      .map((s) => s[0])
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  );

  constructor() {
    this.idle.start();
    this.destroy.onDestroy(() => this.idle.stop());
    // A deactivated user, or a user of a deactivated organisation, is signed out at their next action (or as soon as another tab changes it).
    effect(() => {
      this.store.s();
      if (this.auth.userId() && !this.auth.valid) {
        const msg = this.auth.invalidReason();
        this.idle.stop();
        this.auth.logout(msg, 'err');
        this.router.navigateByUrl('/login', { replaceUrl: true });
      }
    });
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.navOpen.set(false);
      this.bell.set(false);
      this.accountOpen.set(false);
      this.themeMenuOpen.set(false);
    });
  }

  isSetupActive(): boolean {
    return this.router.url.startsWith('/setup');
  }

  /** Escape closes any open popover; a click outside the popovers closes them too. */
  @HostListener('document:keydown.escape')
  onEscape() {
    this.closePopovers();
  }
  @HostListener('document:click', ['$event'])
  onDocClick(ev: MouseEvent) {
    if (!(ev.target as HTMLElement | null)?.closest('.pop-host, .dropup-host')) this.closePopovers();
  }
  private closePopovers() {
    this.bell.set(false);
    this.accountOpen.set(false);
    this.themeMenuOpen.set(false);
  }

  toggleBell() {
    this.accountOpen.set(false);
    this.themeMenuOpen.set(false);
    this.bell.update((v) => !v);
  }

  toggleAccount() {
    this.bell.set(false);
    this.themeMenuOpen.set(false);
    this.accountOpen.update((v) => !v);
  }

  toggleThemeMenu() {
    this.bell.set(false);
    this.accountOpen.set(false);
    this.themeMenuOpen.update((v) => !v);
  }

  changeTheme(t: ThemeAppearance) {
    this.themeService.setTheme(t);
    this.themeMenuOpen.set(false);
  }

  read(id: number) {
    this.store.mut((s) => {
      const n = s.notices.find((x) => x.id === id);
      if (n) n.read = true;
    });
    this.bell.set(false);
  }

  markAll() {
    this.store.mut((s) => s.notices.forEach((n) => (n.read = true)));
  }

  mmss(s: number) {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  logout() {
    this.idle.stop();
    this.auth.logout();
    this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
