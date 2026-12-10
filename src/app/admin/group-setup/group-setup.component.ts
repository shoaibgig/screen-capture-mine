import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InsurerGroup } from '../../core/models';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';

@Component({
  selector: 'sc-group-setup',
  imports: [FormsModule],
  templateUrl: './group-setup.component.html',
  styleUrl: './group-setup.component.scss',
})
export class GroupSetupComponent {
  readonly store = inject(Store);
  private toast = inject(Toast);
  readonly t = signal<'ins' | 'tp'>('ins');
  readonly form = signal<{
    g: number;
    edit?: { g: number; b: number | null };
    name: string;
    code: string;
  } | null>(null);
  err = '';
  list() {
    return this.store.groups()[this.t()];
  }
  private mut(fn: (l: InsurerGroup[]) => void) {
    this.store.mut((s) => fn(s.groups[this.t()]));
  }
  open(g: number) {
    this.err = '';
    this.form.set({ g, name: '', code: '' });
  }
  edit(g: number, b: number | null = null) {
    const o: any = b === null ? this.list()[g] : this.list()[g].brands[b];
    this.err = '';
    this.form.set({ g: -1, edit: { g, b }, name: o.name, code: o.code });
  }
  toggle(g: number, b?: number) {
    this.mut((l) => {
      const o: any = b === undefined ? l[g] : l[g].brands[b];
      o.on = !o.on;
    });
    this.toast.show('Saved.', 'ok', 2500);
  }
  save() {
    const f = this.form()!,
      name = f.name.trim(),
      code = (f.code || '').trim().toUpperCase();
    const L = this.list();
    const pool: { name: string }[] = f.edit
      ? f.edit.b === null
        ? L
        : L[f.edit.g].brands
      : f.g > -1
        ? L[f.g].brands
        : L;
    const self = f.edit ? (f.edit.b === null ? L[f.edit.g] : L[f.edit.g].brands[f.edit.b]) : null;
    if (name.length < 2) {
      this.err = 'Enter a name (2–60 characters).';
      return;
    }
    if (pool.some((x) => x !== self && x.name.toLowerCase() === name.toLowerCase())) {
      this.err = 'This name already exists.';
      return;
    }
    // An Adjuster who has every brand of a group gets a new brand in that group automatically.
    if (!f.edit && f.g > -1 && this.t() === 'ins') {
      const g = L[f.g],
        keys = g.brands.filter((b) => b.on).map((b) => g.name + '|' + b.name);
      this.store.mut((s) =>
        s.users.forEach((u) => {
          if (
            u.role === 'Adjuster' &&
            !u.allGroups &&
            keys.length &&
            keys.every((k) => u.access.includes(k))
          )
            u.access.push(g.name + '|' + name);
        }),
      );
    }
    this.mut((l) => {
      if (f.edit) {
        const o: any = f.edit.b === null ? l[f.edit.g] : l[f.edit.g].brands[f.edit.b];
        o.name = name;
        if (code) o.code = code;
      } else if (f.g > -1) l[f.g].brands.push({ name, code: code || '—', on: true });
      else
        l.splice(this.t() === 'tp' ? l.length - 1 : l.length, 0, {
          name,
          code: code || '—',
          on: true,
          brands: [],
        });
    });
    this.form.set(null);
    this.toast.show('Saved.');
  }
  logo(e: Event, g: number, b: number) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    if (f.size > 2 * 1048576) {
      this.toast.show('Logos must be 2 MB or smaller.', 'err');
      return;
    }
    this.mut((l) => (l[g].brands[b].logo = f.name));
    this.toast.show('Logo added.');
  }
}
