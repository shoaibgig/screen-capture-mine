import { Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { VehicleAnswer, VehicleKind } from '../../core/models';
import { VEHS, VKINDS } from '../vehicles';
import { SafeHtmlPipe } from '../safe-html.pipe';

/** Vehicle type picker + top-down image with numbered damage points, each described in the party's own words. */
@Component({
  selector: 'sc-vehicle-damage',
  imports: [FormsModule, SafeHtmlPipe],
  templateUrl: './vehicle-damage.component.html',
  styleUrl: './vehicle-damage.component.scss',
})
export class VehicleDamageComponent {
  v = model.required<VehicleAnswer>();
  editable = input(true);
  required = input(true);
  readonly kinds = VKINDS as VehicleKind[];
  readonly editing = signal<number | null>(null);
  readonly err = signal(false);
  draft = '';
  readonly svgBody = computed(() => VEHS[this.v().kind] || VEHS['Car']);
  icon(k: string) {
    return `<svg width="20" height="36" viewBox="0 0 200 360" aria-hidden="true">${VEHS[k]}</svg>`;
  }
  private set(fn: (x: VehicleAnswer) => void) {
    const x = structuredClone(this.v());
    fn(x);
    this.v.set(x);
  }
  setKind(k: VehicleKind) {
    this.set((x) => (x.kind = k));
  }
  tap(e: MouseEvent) {
    const cur = this.editing();
    if (cur !== null && !this.v().pins[cur]?.text && !this.draft.trim()) {
      this.err.set(true);
      return;
    }
    if (cur !== null && this.draft.trim()) this.set((x) => (x.pins[cur].text = this.draft.trim()));
    if (this.v().pins.length >= 8) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const px = Math.round(((e.clientX - r.left) / r.width) * 100),
      py = Math.round(((e.clientY - r.top) / r.height) * 100);
    this.set((x) =>
      x.pins.push({ x: Math.max(4, Math.min(96, px)), y: Math.max(3, Math.min(97, py)), text: '' }),
    );
    this.editing.set(this.v().pins.length - 1);
    this.draft = '';
    this.err.set(false);
  }
  open(i: number) {
    this.editing.set(i);
    this.draft = this.v().pins[i].text;
    this.err.set(false);
  }
  save() {
    const i = this.editing();
    if (i === null) return;
    if (!this.draft.trim()) {
      this.err.set(true);
      return;
    }
    this.set((x) => (x.pins[i].text = this.draft.trim()));
    this.editing.set(null);
  }
  remove() {
    const i = this.editing();
    if (i === null) return;
    this.set((x) => x.pins.splice(i, 1));
    this.editing.set(null);
    this.err.set(false);
  }
}
