import { Component, input } from '@angular/core';

/** Small "i" button that shows a tooltip with help text on hover or keyboard focus. */
@Component({
  selector: 'sc-info',
  templateUrl: './info-tip.component.html',
  styleUrl: './info-tip.component.scss',
})
export class InfoTip {
  readonly text = input.required<string>();
  readonly label = input('this section');
  readonly right = input(false);
}
