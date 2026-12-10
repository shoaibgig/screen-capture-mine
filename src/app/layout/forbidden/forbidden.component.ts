import { Component, computed, inject, input } from '@angular/core';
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
  /** True when this is the "page not found" route rather than "no access". */
  notFound = input(false);
  /** A claim or page that doesn't exist (`?claim=missing`, or the not-found route). */
  missing = computed(() => this.notFound() || this.claim() === 'missing');
}
