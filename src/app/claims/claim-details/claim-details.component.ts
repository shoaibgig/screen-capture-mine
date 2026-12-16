import { FormsModule } from '@angular/forms';
import { Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../../core/auth';
import { Flash } from '../../core/flash';
import { ConfirmComponent } from '../../shared/confirm/confirm.component';
import { fullName } from '../../core/users';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';
import { cleanPhone, dmy, nowStamp, todayIso } from '../../core/util';
import {
  ClaimForm,
  ClaimFormComponent,
  formFromClaim,
  validateClaim,
} from '../claim-form/claim-form';

@Component({
  selector: 'sc-claim-details',
  imports: [ClaimFormComponent, ConfirmComponent, FormsModule],
  templateUrl: './claim-details.component.html',
  styleUrl: './claim-details.component.scss',
})
export class ClaimDetailsComponent {
  id = input.required<string>();
  private store = inject(Store);
  private toast = inject(Toast);
  readonly auth = inject(Auth);
  private flash = inject(Flash);
  private router = inject(Router);
  /** Allocate / reallocate pop-up. */
  readonly alloc = signal(false);
  allocEmail = '';
  readonly allocOpts = computed(() => {
    const c = this.c();
    return c ? this.auth.eligibleAdjusters(c.group, c.brand) : [];
  });
  /** Which allocation action this user may take on this claim, by permission. */
  readonly allocAction = computed<'' | 'Allocate' | 'Reallocate' | 'Allocate to me'>(() => {
    const c = this.c();
    if (!c) return '';
    if (c.adj) return this.auth.can('Reallocate claim') ? 'Reallocate' : '';
    if (this.auth.can('Allocate claim')) return 'Allocate';
    return this.auth.can('Allocate to self') ? 'Allocate to me' : '';
  });
  openAlloc() {
    const u = this.auth.user();
    this.allocEmail = this.allocAction() === 'Allocate to me' ? (u?.email ?? '') : '';
    if (this.allocAction() === 'Allocate to me') return this.doAlloc();
    this.alloc.set(true);
  }
  doAlloc() {
    const c = this.c()!;
    const u = this.allocOpts().find((x) => x.email === this.allocEmail);
    if (!u) return;
    const by = this.auth.name(),
      to = fullName(u);
    this.store.mut((st) => {
      const x = st.claims.find((q) => q.id === c.id)!;
      x.log.unshift(`${c.adj ? 'Reallocated to ' : 'Allocated to '}${to} by ${by} · ${dmy(todayIso())}`);
      x.adj = to;
      x.adjEmail = u.email;
      x.adjPhone = u.phone || '1300 000 000';
      x.updated = dmy(todayIso());
      x.updatedBy = by;
      st.audit.unshift({ at: nowStamp(), by, text: `Claim ${x.claim} allocated to ${to}` });
    });
    this.alloc.set(false);
    const updated = this.store.claim(c.id)!;
    if (!this.auth.canSee(updated)) {
      this.flash.show(`Claim allocated to ${to}. You no longer have access to it.`);
      this.router.navigateByUrl('/dashboard');
    } else this.flash.show(`Claim allocated to ${to}.`);
  }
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
            status: 'Not sent',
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
      x.updatedBy = this.auth.name();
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
