import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LovList } from '../../core/models';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';

@Component({
  selector: 'sc-lov-setup',
  imports: [FormsModule],
  templateUrl: './lov-setup.component.html',
  styleUrl: './lov-setup.component.scss',
})
export class LovSetupComponent {
  private store = inject(Store);
  private toast = inject(Toast);
  readonly sel = signal('control');
  readonly editing = signal<number | null>(null);
  q = '';
  draft = '';
  err = '';
  editText = '';
  editErr = '';
  readonly cur = computed(() => this.store.lov().find((l) => l.key === this.sel()));
  lists(g: string) {
    return this.store
      .lov()
      .filter((l) => l.group === g && l.name.toLowerCase().includes(this.q.toLowerCase()));
  }
  noLists() {
    return !this.lists('Claim').length && !this.lists('Party form').length;
  }
  active(l: LovList) {
    return l.values.filter((v) => v.on).length;
  }
  pick(k: string) {
    this.sel.set(k);
    this.editing.set(null);
    this.editErr = '';
    this.err = '';
    this.draft = '';
  }
  private mut(fn: (l: LovList) => void) {
    this.store.mut((s) => fn(s.lov.find((l) => l.key === this.sel())!));
  }
  move(i: number, d: number) {
    this.mut((l) => {
      const t = l.values[i];
      l.values[i] = l.values[i + d];
      l.values[i + d] = t;
    });
  }
  sortAz() {
    this.mut((l) => l.values.sort((a, b) => a.label.localeCompare(b.label)));
    this.toast.show('Sorted A–Z.', 'info', 2500);
  }
  toggle(i: number) {
    const l = this.cur()!;
    if (l.values[i].on && this.active(l) === 1) {
      this.toast.show('Keep at least one value active.', 'err');
      return;
    }
    this.mut((x) => (x.values[i].on = !x.values[i].on));
    this.toast.show('Saved.', 'ok', 2500);
  }
  startEdit(i: number) {
    this.editing.set(i);
    this.editErr = '';
    this.editText = this.cur()!.values[i].label;
  }
  cancelEdit() {
    this.editing.set(null);
    this.editErr = '';
  }
  saveEdit(i: number) {
    const v = this.editText.trim();
    this.editErr = !v
      ? 'Enter a value.'
      : v.length > 40
        ? 'Keep values to 40 characters or fewer.'
        : this.cur()!.values.some((x, k) => k !== i && x.label.toLowerCase() === v.toLowerCase())
          ? 'This value already exists in the list.'
          : '';
    if (this.editErr) return;
    this.mut((l) => (l.values[i].label = v));
    this.editing.set(null);
    this.toast.show('Value updated.');
  }
  del(i: number) {
    const v = this.cur()!.values[i];
    if (!confirm(`Delete “${v.label}”?`)) return;
    this.mut((l) => l.values.splice(i, 1));
    this.toast.show('Value deleted.', 'info');
  }
  add() {
    const v = this.draft.trim();
    this.err = !v
      ? 'Enter a value.'
      : v.length > 40
        ? 'Keep values to 40 characters or fewer.'
        : this.cur()!.values.some((x) => x.label.toLowerCase() === v.toLowerCase())
          ? 'This value already exists in the list.'
          : '';
    if (this.err) return;
    this.mut((l) => l.values.push({ label: v, on: true, use: 0 }));
    this.draft = '';
    this.toast.show(`“${v}” added.`);
  }
}
