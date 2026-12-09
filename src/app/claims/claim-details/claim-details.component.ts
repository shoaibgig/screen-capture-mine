import { Component, computed, inject, input, signal } from '@angular/core';
import { Auth } from '../../core/auth';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';
import { cleanPhone, dmy, todayIso } from '../../core/util';
import {
  ClaimForm,
  ClaimFormComponent,
  formFromClaim,
  validateClaim,
} from '../claim-form/claim-form';

@Component({
  selector: 'sc-claim-details',
  imports: [ClaimFormComponent],
  templateUrl: './claim-details.component.html',
  styleUrl: './claim-details.component.scss',
})
export class ClaimDetailsComponent {
  id = input.required<string>();
  private store = inject(Store);
  private toast = inject(Toast);
  private auth = inject(Auth);
  readonly c = computed(() => this.store.claim(this.id()));
  readonly editing = signal(false);
  readonly errors = signal<Record<string, string>>({});
  form!: ClaimForm;
  edit() {
    this.form = formFromClaim(this.c()!);
    this.errors.set({});
    this.editing.set(true);
  }
  save() {
    const c = this.c()!,
      E = validateClaim(this.form, this.store.claims(), c.id);
    this.errors.set(E);
    if (Object.keys(E).length) {
      this.toast.show('Not saved. Fix the highlighted fields.', 'err');
      return;
    }
    let n = 0;
    const f = this.form;
    this.store.mut((st) => {
      const x = st.claims.find((q) => q.id === c.id)!;
      const set = (o: any, k: string, v: any) => {
        if (o[k] !== v) {
          o[k] = v;
          n++;
        }
      };
      set(x, 'group', f.group);
      set(x, 'brand', f.brand);
      set(x, 'rego', f.insRego.toUpperCase());
      set(x, 'policy', f.policy);
      set(x, 'status', f.status);
      if (x.adj !== f.adj)
        x.log.unshift(
          `${f.adj ? 'Reassigned to ' + f.adj : 'Unassigned'} by ${this.auth.name()} · ${dmy(todayIso())}`,
        );
      set(x, 'adj', f.adj);
      set(x, 'adjEmail', f.adjEmail);
      set(x, 'adjPhone', f.adjPhone);
      set(x, 'lossDate', dmy(f.lossDate));
      set(x, 'state', f.state);
      set(x, 'suburb', f.suburb);
      set(x, 'postcode', f.postcode);
      const i = x.parties[0];
      set(i, 'name', f.insName);
      set(i, 'rego', f.insRego.toUpperCase());
      set(i, 'email', f.insEmail);
      set(i, 'mobile', cleanPhone(f.insMobile));
      f.tps.forEach((t, k) => {
        let p = x.parties[k + 1];
        if (!p) {
          p = {
            ...structuredClone(x.parties[0]),
            id: 'p' + Date.now() + k,
            role: 'Third party ' + (k + 1),
            status: 'Not initiated',
            statement: null,
            versions: [],
            ov: null,
            cr: null,
            reinit: false,
            mode: '',
            lastSent: '',
            err: '',
            token: Math.random().toString(36).slice(2, 8),
          };
          x.parties.push(p);
          x.files[0].children!.push({
            name: p.role,
            folder: true,
            system: true,
            date: '',
            by: 'System',
            children: [],
          });
          n++;
        }
        set(p, 'name', t.name);
        set(p, 'rego', t.rego.toUpperCase());
        set(p, 'email', t.email);
        set(p, 'mobile', cleanPhone(t.mobile));
        set(p, 'group', t.group);
        set(p, 'brand', t.brand);
        set(p, 'adjName', t.adjName);
        set(p, 'adjEmail', t.adjEmail);
        set(p, 'adjPhone', t.adjPhone);
      });
      const keep = 1 + f.tps.length;
      if (x.parties.length > keep) {
        n += x.parties.length - keep;
        x.parties = x.parties.slice(0, keep);
      }
      x.updated = dmy(todayIso());
      if (n)
        x.log.unshift(`${n} change${n > 1 ? 's' : ''} by ${this.auth.name()} · ${dmy(todayIso())}`);
    });
    this.editing.set(false);
    this.toast.show(
      n ? `Claim updated. ${n} change${n > 1 ? 's' : ''} saved and logged.` : 'No changes to save.',
      n ? 'ok' : 'info',
    );
  }
}
