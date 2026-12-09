import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../core/auth';
import { Flash } from '../../core/flash';
import { PW_RULES, liveRuleOk } from '../../core/users';
import { BannerComponent } from '../../shared/banner/banner.component';

/**
 * One Set password page, two ways in:
 *  - first sign-in with the temporary password (no token)
 *  - the reset link from the Forgot password email (token)
 */
@Component({
  selector: 'sc-set-password',
  imports: [FormsModule, RouterLink, BannerComponent],
  styleUrl: './auth-card.scss',
  templateUrl: './set-password.component.html',
})
export class SetPasswordComponent {
  /** Route param. Present for the reset link, absent for first sign-in. */
  token = input<string>();
  private auth = inject(Auth);
  private router = inject(Router);
  private flash = inject(Flash);
  readonly rules = PW_RULES;
  pw = '';
  confirm = '';
  readonly show = signal(false);
  readonly show2 = signal(false);
  readonly errors = signal<string[]>([]);
  readonly mismatch = signal(false);
  readonly tokenOk = computed(() => !!this.token() && this.auth.resetOk(this.token()!));
  ok(key: string) {
    return liveRuleOk(key, this.pw);
  }
  save() {
    this.mismatch.set(false);
    this.errors.set([]);
    if (this.pw !== this.confirm) {
      this.mismatch.set(true);
      return;
    }
    const first = !this.token();
    const errs = first
      ? this.auth.completeFirst(this.pw)
      : this.auth.completeReset(this.token()!, this.pw);
    if (errs.length) {
      this.errors.set(errs);
      return;
    }
    if (first) {
      this.flash.show('Your password is set. Welcome to SceneCapture.', 'ok');
      this.router.navigateByUrl(this.auth.home(), { replaceUrl: true });
    } else {
      this.auth.logout('');
      this.flash.show('Password updated. You can now sign in.', 'ok', true);
      this.router.navigateByUrl('/login', { replaceUrl: true });
    }
  }
}
