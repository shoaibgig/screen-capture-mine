import { Component, inject } from '@angular/core';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';

@Component({
  selector: 'sc-notification-settings',
  templateUrl: './notification-settings.component.html',
  styleUrl: './notification-settings.component.scss',
})
export class NotificationSettingsComponent {
  readonly store = inject(Store);
  private toast = inject(Toast);
  readonly events = [
    {
      k: 'received',
      label: 'A party submits a statement',
      hint: 'Shown as soon as a statement arrives.',
    },
    {
      k: 'failed',
      label: 'A request can’t be sent',
      hint: 'For example, no mobile or email on file.',
    },
    { k: 'help', label: 'A party needs help', hint: 'When a party asks for help from the portal.' },
    {
      k: 'unanswered',
      label: 'The last follow-up goes unanswered',
      hint: 'After the final reminder is sent.',
    },
    { k: 'daily', label: 'Daily summary', hint: 'One summary each morning.' },
  ];
  toggle(k: string) {
    this.store.mut((s) => (s.notifyPrefs[k] = s.notifyPrefs[k] === false));
    this.toast.show('Saved.', 'ok', 1500);
  }
}
