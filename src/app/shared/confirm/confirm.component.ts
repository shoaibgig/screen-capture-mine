import { Component, input, output } from '@angular/core';

/** Confirmation pop-up in the centre of the screen. Sits above side panels. */
@Component({
  selector: 'sc-confirm',
  templateUrl: './confirm.component.html',
  styleUrl: './confirm.component.scss',
})
export class ConfirmComponent {
  title = input('');
  confirmLabel = input('Confirm');
  cancelLabel = input('Cancel');
  danger = input(false);
  confirmIcon = input('');
  confirmDisabled = input(false);
  backdropCloses = input(true);
  confirmed = output<void>();
  cancelled = output<void>();
}
