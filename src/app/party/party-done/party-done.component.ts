import { Component, computed, inject, input } from '@angular/core';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';
@Component({
  selector: 'sc-party-done',
  templateUrl: './party-done.component.html',
  styleUrl: './party-done.component.scss',
})
export class PartyDoneComponent {
  token = input.required<string>();
  private store = inject(Store);
  readonly toast = inject(Toast);
  readonly ctx = computed(() => this.store.partyByToken(this.token()));
}
