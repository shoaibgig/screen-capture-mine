import { Component, computed, input, output } from '@angular/core';

/** A sortable column header: `<th scSort="key" [sortKey]="key" [sortAsc]="asc" (sorted)="sort($event)">Label</th>`. */
@Component({
  selector: 'th[scSort]',
  host: {
    '[attr.aria-sort]': 'state()',
    '[class.sortable]': 'true',
    '[class.sorted]': 'active()',
  },
  template: `
    <button type="button" class="sort-btn" (click)="sorted.emit(scSort())">
      <span><ng-content /></span>
      <i class="bi" [class.bi-arrow-up]="active() && sortAsc()" [class.bi-arrow-down]="active() && !sortAsc()" [class.bi-arrow-down-up]="!active()"></i>
    </button>
  `,
})
export class SortThComponent {
  scSort = input.required<string>();
  sortKey = input('');
  sortAsc = input(true);
  sorted = output<string>();
  readonly active = computed(() => this.sortKey() === this.scSort());
  readonly state = computed(() => (this.active() ? (this.sortAsc() ? 'ascending' : 'descending') : 'none'));
}
