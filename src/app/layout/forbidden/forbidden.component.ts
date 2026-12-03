import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Auth } from '../../core/auth';

/** "No access" page, shown in the centre of the page. */
@Component({
  selector: 'sc-forbidden',
  imports: [RouterLink],
  templateUrl: './forbidden.component.html',
})
export class ForbiddenComponent {
  readonly auth = inject(Auth);
  /** `?claim=1` when the user tried to open a claim they can't see. */
  claim = input<string>();
}
