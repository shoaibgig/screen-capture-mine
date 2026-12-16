import { Component, computed, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Store } from '../../core/store';
import { Auth } from '../../core/auth';

@Component({
  selector: 'sc-claim-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './claim-layout.component.html',
  styleUrl: './claim-layout.component.scss',
})
export class ClaimLayoutComponent {
  id = input.required<string>();
  private store = inject(Store);
  readonly auth = inject(Auth);
  readonly c = computed(() => this.store.claim(this.id()));
  readonly openDiaries = computed(
    () => this.store.diaries().filter((d) => d.open && d.claimId === this.id()).length,
  );
}
