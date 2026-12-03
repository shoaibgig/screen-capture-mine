import { Component, input, output } from '@angular/core';

/** A message strip: red error, green success or blue information, optionally closable. */
@Component({
  selector: 'sc-banner',
  templateUrl: './banner.component.html',
  styleUrl: './banner.component.scss',
})
export class BannerComponent {
  kind = input<'ok' | 'err' | 'info'>('info');
  closable = input(false);
  closed = output<void>();
}
