import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Auth, MSG } from '../../core/auth';
import { RE } from '../../core/util';

@Component({
  selector: 'sc-forgot-password',
  imports: [FormsModule, RouterLink],
  styleUrl: '../login/login.component.scss',
  templateUrl: './forgot-password.component.html',
})
export class ForgotPasswordComponent {
  private auth = inject(Auth);
  email = '';
  readonly err = signal('');
  readonly sent = signal(false);
  send() {
    const e = this.email.trim();
    if (!e) {
      this.err.set('Email is required.');
      return;
    }
    if (!RE.email.test(e) || e.length > 254) {
      this.err.set(MSG.email);
      return;
    }
    this.err.set('');
    this.auth.requestReset(e);
    this.sent.set(true);
  }
}
