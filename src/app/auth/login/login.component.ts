import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth, MSG, takeReturn } from '../../core/auth';
import { Flash } from '../../core/flash';
import { Store } from '../../core/store';
import { RE } from '../../core/util';
import { BannerComponent } from '../../shared/banner/banner.component';

@Component({
  selector: 'sc-login',
  imports: [FormsModule, RouterLink, BannerComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private auth = inject(Auth);
  private router = inject(Router);
  private store = inject(Store);
  readonly flash = inject(Flash);
  email = '';
  pw = '';
  /** Red banner above the Email field. */
  err = '';
  /** Red error under the Email field. */
  emailErr = '';
  /** Red error under the Password field. */
  pwErr = '';
  showPassword = false;

  /** Sign in stays disabled until both fields have at least 5 characters (spaces don't count). */
  get canSignIn() {
    return this.email.trim().length >= 5 && this.pw.trim().length >= 5;
  }

  go() {
    if (!this.canSignIn) return;
    this.err = this.emailErr = this.pwErr = '';
    const email = this.email.trim();
    if (!RE.email.test(email) || email.length > 254) this.emailErr = MSG.email;
    if (this.emailErr || this.pwErr) return;
    const r = this.auth.login(this.email, this.pw);
    if (r.err) {
      this.err = r.err;
      return;
    }
    if (r.mustSet) {
      this.router.navigateByUrl('/set-password', { replaceUrl: true });
      return;
    }
    this.router.navigateByUrl(takeReturn(this.auth.role()) ?? this.auth.home(), {
      replaceUrl: true,
    });
  }

  quick(e: string) {
    this.email = e;
    this.pw = 'demo123';
    this.go();
  }

  reset() {
    this.store.reset();
    this.auth.logout('');
    this.flash.close();
    this.err = '';
  }
}
