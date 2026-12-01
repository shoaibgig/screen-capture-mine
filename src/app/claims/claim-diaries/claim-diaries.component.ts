import { Component, input } from '@angular/core';
import { DiariesComponent } from '../../shared/diaries/diaries.component';
@Component({
  selector: 'sc-claim-diaries',
  imports: [DiariesComponent],
  templateUrl: './claim-diaries.component.html',
})
export class ClaimDiariesComponent {
  id = input.required<string>();
}
