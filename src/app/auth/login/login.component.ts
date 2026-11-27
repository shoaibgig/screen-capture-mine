import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../core/auth';
import { Store } from '../../core/store';

@Component({
  selector: 'sc-login',
  imports: [FormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private auth = inject(Auth);
  private router = inject(Router);
  private store = inject(Store);
  email = '';
  pw = '';
  err = '';
  showPassword = false;

  go() {
    this.err = this.auth.login(this.email, this.pw);
    if (!this.err) {
      this.router.navigateByUrl(this.auth.has('Adjuster') ? '/dashboard' : '/setup/scenecapture');
    }
  }

  quick(e: string) {
    this.email = e;
    this.pw = 'demo123';
    this.go();
  }

  reset() {
    this.store.reset();
    this.auth.logout();
    this.err = '';
  }
}
