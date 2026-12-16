import { Component, ElementRef, HostListener, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { addDays, dmy, todayIso } from '../../core/util';

/** One field that opens a From / To date picker. Dates are ISO (yyyy-mm-dd); future dates can't be picked. */
@Component({
  selector: 'sc-date-range',
  imports: [FormsModule],
  templateUrl: './date-range.component.html',
  styleUrl: './date-range.component.scss',
})
export class DateRangeComponent {
  from = model('');
  to = model('');
  /** Quick picks: Last 7 / 30 / 90 days. */
  presets = input(false);
  /** Both dates are always set; the range can't be cleared. */
  required = input(false);
  readonly open = signal(false);
  /** Earliest date that can be picked: 6 years back. */
  readonly minIso = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 6);
    return d.toISOString().slice(0, 10);
  })();
  pick(days: number) {
    this.from.set(addDays(-(days - 1)));
    this.to.set(this.today);
  }
  readonly today = todayIso();
  private el = inject(ElementRef);
  label() {
    const f = this.from(),
      t = this.to();
    if (!f && !t) return 'Any date';
    return `${f ? dmy(f) : '…'} – ${t ? dmy(t) : '…'}`;
  }
  setFrom(v: string) {
    if (this.required() && !v) return;
    this.from.set(v && v > this.today ? this.today : v < this.minIso && v ? this.minIso : v);
    if (this.to() && this.from() && this.to() < this.from()) this.to.set(this.from());
  }
  setTo(v: string) {
    if (this.required() && !v) return;
    let x = v && v > this.today ? this.today : v;
    if (x && this.from() && x < this.from()) x = this.from();
    this.to.set(x);
  }
  clear() {
    this.from.set('');
    this.to.set('');
  }
  @HostListener('document:click', ['$event'])
  outside(e: Event) {
    if (this.open() && !this.el.nativeElement.contains(e.target)) this.open.set(false);
  }
}
