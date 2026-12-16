import { Component, computed, input, output } from '@angular/core';

/** The one pager used under every table: rows per page, "x–y of n", and numbered page buttons. */
@Component({
  selector: 'sc-pager',
  template: `
    @if (total() > 0) {
      <nav class="row pager" aria-label="Pagination">
        <label class="row small">
          Rows per page
          <select class="inp" [value]="size()" (change)="sizeChange.emit(+$any($event.target).value)">
            @for (s of sizes(); track s) {
              <option [value]="s" [selected]="s === size()">{{ s }}</option>
            }
          </select>
        </label>
        <span class="spacer"></span>
        <span class="small muted">{{ from() }}–{{ to() }} of {{ total() }} {{ label() }}</span>
        <button type="button" class="btn sm" [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)">
          <i class="bi bi-chevron-left"></i> Previous
        </button>
        @for (n of nums(); track $index) {
          @if (n === 0) {
            <span class="pg-gap" aria-hidden="true">…</span>
          } @else {
            <button
              type="button"
              class="btn sm pg-num"
              [class.pri]="n === page()"
              [attr.aria-current]="n === page() ? 'page' : null"
              (click)="pageChange.emit(n)"
            >{{ n }}</button>
          }
        }
        <button type="button" class="btn sm" [disabled]="page() >= pages()" (click)="pageChange.emit(page() + 1)">
          Next <i class="bi bi-chevron-right"></i>
        </button>
      </nav>
    }
  `,
})
export class PagerComponent {
  page = input.required<number>();
  size = input(25);
  total = input.required<number>();
  label = input('rows');
  sizes = input([25, 50, 100]);
  pageChange = output<number>();
  sizeChange = output<number>();
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.size())));
  readonly from = computed(() => (this.page() - 1) * this.size() + 1);
  readonly to = computed(() => Math.min(this.total(), this.page() * this.size()));
  /** Page numbers to show; 0 is a gap. */
  readonly nums = computed(() => {
    const n = this.pages(),
      p = this.page();
    const keep = new Set([1, n, p - 1, p, p + 1].filter((x) => x >= 1 && x <= n));
    const out: number[] = [];
    [...keep].sort((a, b) => a - b).forEach((x, i, a) => {
      if (i && x - a[i - 1] > 1) out.push(0);
      out.push(x);
    });
    return out;
  });
}
