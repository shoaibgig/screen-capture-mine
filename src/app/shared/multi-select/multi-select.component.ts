import { Component, ElementRef, HostListener, inject, input, model, signal } from '@angular/core';

/** Drop-down with tick boxes, styled like the app's other selects. An empty selection means "All". */
@Component({
  selector: 'sc-multi-select',
  templateUrl: './multi-select.component.html',
  styleUrl: './multi-select.component.scss',
})
export class MultiSelectComponent {
  options = input<string[]>([]);
  value = model<string[]>([]);
  allLabel = input('All');
  disabled = input(false);
  readonly open = signal(false);
  private el = inject(ElementRef);
  summary() {
    const v = this.value();
    return v.length ? (v.length <= 2 ? v.join(', ') : `${v.length} selected`) : this.allLabel();
  }
  toggle(o: string) {
    const v = this.value();
    this.value.set(v.includes(o) ? v.filter((x) => x !== o) : [...v, o]);
  }
  @HostListener('document:click', ['$event'])
  outside(e: Event) {
    if (this.open() && !this.el.nativeElement.contains(e.target)) this.open.set(false);
  }
}
