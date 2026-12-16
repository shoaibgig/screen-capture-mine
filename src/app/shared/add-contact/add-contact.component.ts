import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DISCARD_MSG } from '../../core/dirty';
import { Flash } from '../../core/flash';
import { Store } from '../../core/store';
import { RE, validPhone } from '../../core/util';
import { ConfirmComponent } from '../confirm/confirm.component';

/** Add contact: saves a mobile and/or email to a party that has neither. Sends nothing. */
@Component({
  selector: 'sc-add-contact',
  imports: [FormsModule, ConfirmComponent],
  template: `
    <div class="overlay" (click)="cancel()">
      <div class="modal ac" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
        <div class="card-header-bar">
          <h2 class="t">Add contact</h2>
          <button type="button" class="btn icon-btn" (click)="cancel()" aria-label="Close"><i class="bi bi-x-lg"></i></button>
        </div>
        <label class="stack">
          <span class="small">Mobile</span>
          <input class="inp" maxlength="30" [(ngModel)]="mobile" [class.bad]="errs().mobile" />
          @if (errs().mobile; as e) { <span class="err" role="alert">{{ e }}</span> }
        </label>
        <label class="stack">
          <span class="small">Email</span>
          <input class="inp" maxlength="254" [(ngModel)]="email" [class.bad]="errs().email" />
          @if (errs().email; as e) { <span class="err" role="alert">{{ e }}</span> }
        </label>
        <div class="row">
          <span class="spacer"></span>
          <button type="button" class="btn" (click)="cancel()">Cancel</button>
          <button type="button" class="btn pri" (click)="save()">Save</button>
        </div>
      </div>
    </div>
    @if (discard()) {
      <sc-confirm title="Unsaved changes" confirmLabel="Discard changes" cancelLabel="Stay on page" [danger]="true" (confirmed)="closed.emit()" (cancelled)="discard.set(false)">{{ msg }}</sc-confirm>
    }
  `,
  styles: ['.ac { width: min(420px, 96vw); display: flex; flex-direction: column; gap: 12px; } .t { font-size: 1.1rem; margin: 0; } .bad { border-color: var(--err); }'],
})
export class AddContactComponent {
  readonly claimId = input.required<string>();
  readonly idx = input.required<number>();
  readonly closed = output<void>();
  private store = inject(Store);
  private flash = inject(Flash);
  mobile = '';
  email = '';
  readonly errs = signal<{ mobile?: string; email?: string }>({});
  readonly discard = signal(false);
  readonly msg = DISCARD_MSG;
  cancel() {
    if (this.mobile.trim() || this.email.trim()) this.discard.set(true);
    else this.closed.emit();
  }
  save() {
    const m = this.mobile.trim(),
      e = this.email.trim(),
      er: { mobile?: string; email?: string } = {};
    if (!m && !e) {
      er.mobile = 'Enter a mobile or an email.';
    } else {
      if (m && !(validPhone(m) && (m.match(/\d/g) || []).length >= 6)) er.mobile = 'Enter a valid phone number.';
      if (e && !(RE.email.test(e) && e.length <= 254)) er.email = 'Enter a valid email address.';
    }
    this.errs.set(er);
    if (er.mobile || er.email) return;
    this.store.saveContact(this.claimId(), this.idx(), m, e);
    this.flash.show('Contact details added.');
    this.closed.emit();
  }
}
