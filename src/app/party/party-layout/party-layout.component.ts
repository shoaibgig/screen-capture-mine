import { Component, computed, inject, input } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Store } from '../../core/store';

@Component({
  selector: 'sc-party-layout',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './party-layout.component.html',
  styleUrl: './party-layout.component.scss',
})
export class PartyLayoutComponent {
  token = input.required<string>();
  private store = inject(Store);
  readonly ctx = computed(() => this.store.partyByToken(this.token()));
}
