import { Component, inject, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../../core/auth';
import { Claim } from '../../core/models';
import { fullName } from '../../core/users';
import { Store } from '../../core/store';
import { RE, STATES, SUBURBS, cleanPhone, isoFromDmy, dmy, todayIso } from '../../core/util';

export interface TpForm {
  group: string;
  brand: string;
  rego: string;
  name: string;
  email: string;
  mobile: string;
  adjName: string;
  adjEmail: string;
  adjPhone: string;
  locked?: boolean;
}
export interface ClaimForm {
  claim: string;
  group: string;
  brand: string;
  insName: string;
  insRego: string;
  regoState: string;
  insEmail: string;
  insMobile: string;
  adj: string;
  adjEmail: string;
  adjPhone: string;
  lossDate: string;
  status: string;
  policy: string;
  state: string;
  suburb: string;
  postcode: string;
  tps: TpForm[];
}
export const blankTp = (): TpForm => ({
  group: '',
  brand: '',
  rego: '',
  name: '',
  email: '',
  mobile: '',
  adjName: '',
  adjEmail: '',
  adjPhone: '',
});
export function formFromClaim(c: Claim): ClaimForm {
  const i = c.parties[0];
  return {
    claim: c.claim,
    group: c.group,
    brand: c.brand,
    insName: i.name,
    insRego: i.rego,
    regoState: '',
    insEmail: i.email,
    insMobile: i.mobile,
    adj: c.adj,
    adjEmail: c.adjEmail,
    adjPhone: c.adjPhone,
    lossDate: isoFromDmy(c.lossDate),
    status: c.status,
    policy: c.policy,
    state: c.state,
    suburb: c.suburb,
    postcode: c.postcode,
    tps: c.parties
      .slice(1)
      .map((p) => ({
        group: p.group,
        brand: p.brand,
        rego: p.rego,
        name: p.name,
        email: p.email,
        mobile: p.mobile,
        adjName: p.adjName,
        adjEmail: p.adjEmail,
        adjPhone: p.adjPhone,
        locked: p.status !== 'Not initiated',
      })),
  };
}
export function validateClaim(
  f: ClaimForm,
  existing: Claim[],
  selfId?: string,
): Record<string, string> {
  const E: Record<string, string> = {},
    req = (k: keyof ClaimForm, m = 'This field is required.') => {
      if (!String(f[k] || '').trim()) E[k] = m;
    };
  if (!RE.claim.test(f.claim)) E['claim'] = 'Claim number: 4–20 letters, numbers or hyphens.';
  else if (existing.some((c) => c.id !== selfId && c.claim.toLowerCase() === f.claim.toLowerCase()))
    E['claim'] = 'This claim number already exists.';
  req('group');
  req('brand');
  if ((f.insName || '').trim().length < 2)
    E['insName'] = 'Enter the insured’s name (2–100 characters).';
  if (!RE.rego.test(f.insRego)) E['insRego'] = 'Rego is 2–7 letters or numbers, no spaces.';
  if (!f.insEmail && !f.insMobile) E['insMobile'] = 'Enter an email or a mobile (at least one).';
  if (f.insEmail && !RE.email.test(f.insEmail)) E['insEmail'] = 'Enter a valid email address.';
  if (f.insMobile && !RE.mobile.test(cleanPhone(f.insMobile)))
    E['insMobile'] = 'Mobile: 10 digits starting with 04.';
  if (!f.lossDate) E['lossDate'] = 'Enter the loss date.';
  else if (f.lossDate > todayIso()) E['lossDate'] = 'Loss date can’t be in the future.';
  req('status');
  req('policy');
  req('state');
  req('suburb');
  if (!RE.postcode.test(f.postcode)) E['postcode'] = 'Postcode is 4 digits.';
  f.tps.forEach((t, i) => {
    if (t.rego && !RE.rego.test(t.rego)) E['tp' + i + 'rego'] = 'Rego is 2–7 letters or numbers.';
    if (t.email && !RE.email.test(t.email)) E['tp' + i + 'email'] = 'Enter a valid email address.';
    if (t.mobile && !RE.mobile.test(cleanPhone(t.mobile)))
      E['tp' + i + 'mobile'] = 'Mobile: 10 digits starting with 04.';
  });
  return E;
}
export const dmyOf = dmy;

/** The claim form used for Create claim and for editing an existing claim. */
@Component({
  selector: 'sc-claim-form',
  imports: [FormsModule],
  templateUrl: './claim-form.html',
  styleUrl: './claim-form.scss',
})
export class ClaimFormComponent {
  readonly store = inject(Store);
  readonly auth = inject(Auth);
  f = model.required<ClaimForm>();
  /** Errors from the last submit attempt. */
  submitted = input<Record<string, string>>({}, { alias: 'e' });
  editMode = input(false);
  selfId = input<string>();
  /** Submit-time errors that are still true right now, so they clear as soon as the value is fixed. */
  e(): Record<string, string> {
    const sub = this.submitted();
    if (!Object.keys(sub).length) return sub;
    const now = validateClaim(this.f(), this.store.claims(), this.selfId());
    const live: Record<string, string> = {};
    for (const k of Object.keys(sub)) if (now[k]) live[k] = now[k];
    return live;
  }
  /** Anyone can assign while creating a claim. After that only a Party Admin can reassign. */
  canAssign() {
    return !this.editMode() || this.auth.has('Party Admin');
  }
  adjOptions() {
    const f = this.f();
    return f.group && f.brand ? this.auth.eligibleAdjusters(f.group, f.brand) : [];
  }
  pickAdj(email: string) {
    const u = this.adjOptions().find((x) => x.email === email),
      f = this.f();
    f.adj = u ? fullName(u) : '';
    f.adjEmail = u ? u.email : '';
    f.adjPhone = u ? u.phone || '1300 000 000' : '';
  }
  /** After the group or brand changes, keep the adjuster only if they still have that group and brand. */
  groupChanged() {
    this.f().brand = '';
    this.fixAdj();
  }
  fixAdj() {
    const f = this.f(),
      opts = this.adjOptions();
    if (f.adjEmail && opts.some((x) => x.email === f.adjEmail)) return;
    const me = this.auth.user();
    this.pickAdj(this.auth.has('Adjuster') && me && opts.some((x) => x.id === me.id) ? me.email : '');
  }
  readonly states = STATES;
  readonly today = todayIso();
  blankTp = blankTp;
  errCount() {
    return Object.keys(this.e()).length;
  }
  subs() {
    return SUBURBS[this.f().state] || [];
  }
  pc() {
    const s = this.subs().find((x) => x[0] === this.f().suburb);
    if (s) this.f().postcode = s[1];
  }
}
