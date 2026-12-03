import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '../../core/store';

/** Demo only. There is no mail server, so every email the app "sends" is listed here. */
@Component({
  selector: 'sc-mailbox',
  imports: [RouterLink],
  styleUrl: './mailbox.component.scss',
  templateUrl: './mailbox.component.html',
})
export class MailboxComponent {
  readonly store = inject(Store);
}
