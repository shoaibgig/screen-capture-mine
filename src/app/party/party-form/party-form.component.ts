import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';
import { RE, STATES, SUBURBS, INTS, dmy, nowStamp, todayIso, isoFromDmy } from '../../core/util';
import { DiagramComponent } from '../../shared/diagram/diagram.component';
import { DrawToolComponent } from '../../shared/draw-tool/draw-tool.component';
import { SignaturePadComponent } from '../../shared/signature-pad/signature-pad.component';
import { VehicleDamageComponent } from '../../shared/vehicle-damage/vehicle-damage.component';
import { LAYOUT_OF, sceneFrom } from '../../shared/scene';
import { Drawing, VehicleAnswer } from '../../core/models';
import {
  PartyDraft,
  blankVehicle,
  clearDraft,
  loadDraft,
  saveDraft,
  summaryOf,
} from '../party-draft';

@Component({
  selector: 'sc-party-form',
  imports: [
    FormsModule,
    VehicleDamageComponent,
    DiagramComponent,
    DrawToolComponent,
    SignaturePadComponent,
  ],
  templateUrl: './party-form.component.html',
  styleUrl: './party-form.component.scss',
})
export class PartyFormComponent implements OnInit {
  token = input.required<string>();
  readonly store = inject(Store);
  private router = inject(Router);
  private toast = inject(Toast);
  readonly ctx = computed(() => this.store.partyByToken(this.token()));
  d!: PartyDraft;
  readonly step = signal(1);
  readonly drawOpen = signal(false);
  readonly submitting = signal(false);
  E: Record<string, string> = {};
  readonly errList = signal<[string, string][]>([]);
  readonly states = STATES;
  readonly today = todayIso();
  dmy = dmy;
  readonly diagramOpts = [
    { v: 'AI generated' as const, l: 'AI generated' },
    { v: 'Drawn by party' as const, l: 'Draw it myself' },
    { v: 'Uploaded sketch' as const, l: 'Upload sketch' },
  ];
  ngOnInit() {
    const x = this.ctx();
    if (!x) return;
    if (x.party.status === 'Received' || x.party.status === 'Completed') {
      this.router.navigate(['/party', this.token()]);
      return;
    }
    this.d = loadDraft(
      this.token(),
      x.claim.lossDate,
      x.party.rego,
      x.claim.state,
      x.claim.suburb,
      x.claim.postcode,
      x.party.versions.slice(-1)[0] || null,
    );
    if (!this.d.consent) {
      this.router.navigate(['/party', this.token()]);
      return;
    }
    this.step.set(this.d.step || 1);
  }
  iso(s: string) {
    return isoFromDmy(s);
  }
  /** The open change request: section → adjuster note. */
  readonly cr = computed<Record<string, string>>(() => {
    const p = this.ctx()?.party;
    const out: Record<string, string> = {};
    if (p?.cr && !p.cr.done) p.cr.items.forEach((i) => (out[i.sec] = i.note));
    return out;
  });
  readonly crCount = computed(() => Object.keys(this.cr()).length);
  crLabels() {
    return (this.ctx()?.party.cr?.items || []).map((i) => i.label).join(', ');
  }
  prev() {
    const p = this.ctx()?.party;
    return p && (p.reinit || (p.cr && !p.cr.done)) ? p.versions.slice(-1)[0] || null : null;
  }
  changes() {
    const a = this.prev(),
      d = this.d;
    if (!a) return [];
    const j = (x: unknown) => JSON.stringify(x ?? '');
    return (this.ctx()!.party.cr?.items || []).map((it) => {
      if (it.sec.startsWith('veh')) {
        const i = +it.sec.slice(3),
          x = a.vehicles[i],
          y = d.vehicles[i];
        if (!x || !y || j(x) === j(y)) return `${it.label}: not changed`;
        return (
          `${it.label}: ` +
          [
            x.lane !== y.lane ? `lane ${x.lane} → ${y.lane}` : '',
            x.dir !== y.dir ? `direction ${x.dir} → ${y.dir}` : '',
            j(x.pins) !== j(y.pins) ? `damage points updated` : '',
            x.kind !== y.kind ? `type ${x.kind} → ${y.kind}` : '',
          ]
            .filter(Boolean)
            .join(', ')
        );
      }
      if (it.sec === 'evidence')
        return d.cantEv
          ? `${it.label}: can’t provide · “${d.cantProvide || ''}”`
          : `${it.label}: ${Math.max(0, d.evidence.length - a.evidence.length)} file(s) added`;
      if (it.sec === 'scene')
        return `${it.label}: ${['loc', 'road', 'cross', 'control', 'weather', 'surface', 'condition', 'desc'].some((k) => j((a as any)[k]) !== j((d as any)[k])) ? 'updated' : 'not changed'}`;
      if (it.sec === 'summary')
        return `${it.label}: ${a.summary !== d.summary ? 'updated' : 'not changed'}`;
      if (it.sec === 'diagram')
        return `${it.label}: ${a.diagram !== d.diagram || j(a.drawing) !== j(d.drawing) ? 'updated' : 'not changed'}`;
      return `${it.label}: signed again`;
    });
  }
  persist() {
    this.d.step = this.step();
    saveDraft(this.token(), this.d);
  }
  isInt() {
    return INTS.includes(this.d.loc);
  }
  subs() {
    return SUBURBS[this.d.state] || [];
  }
  pc() {
    const s = this.subs().find((x) => x[0] === this.d.suburb);
    if (s) this.d.postcode = s[1];
  }
  layout() {
    return LAYOUT_OF[this.d.loc] || 'Blank';
  }
  aiDrawing(): Drawing {
    return sceneFrom({ ...this.d, diagram: 'AI generated' } as any, true);
  }
  setN(n: number) {
    n = Math.max(1, Math.min(8, n));
    this.d.nveh = n;
    while (this.d.vehicles.length < n)
      this.d.vehicles.push(blankVehicle('Other vehicle ' + this.d.vehicles.length));
    this.d.vehicles.length = n;
    this.persist();
  }
  setVeh(i: number, v: VehicleAnswer) {
    this.d.vehicles[i] = v;
    this.persist();
  }
  files(e: Event) {
    const list = Array.from((e.target as HTMLInputElement).files || []);
    (e.target as HTMLInputElement).value = '';
    for (const f of list) {
      const vid = /\.(mp4|mov)$/i.test(f.name),
        lim = (vid ? 500 : 25) * 1048576;
      if (this.d.evidence.length >= 20) {
        this.toast.show('You can add up to 20 files.', 'err');
        break;
      }
      if (f.size > lim) {
        this.toast.show(`${f.name} is too large.`, 'err');
        continue;
      }
      this.d.evidence.push({ name: f.name, size: (f.size / 1048576).toFixed(1) + ' MB' });
    }
    this.persist();
  }
  sketch(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    if (f.size > 10 * 1048576) {
      this.toast.show('The sketch must be 10 MB or smaller.', 'err');
      return;
    }
    this.d.sketchName = f.name;
    this.persist();
  }
  saveDrawing(D: Drawing) {
    if (!D.items.length) {
      this.toast.show('Add at least one vehicle.', 'err');
      return;
    }
    this.d.drawing = D;
    this.drawOpen.set(false);
    this.persist();
    this.toast.show('Drawing saved. Press Play to watch it.');
  }
  regen() {
    this.d.summary = summaryOf(this.d);
    this.d.summaryEdited = false;
    this.persist();
  }
  private validate(step: number) {
    const E: Record<string, string> = {},
      d = this.d,
      L: [string, string][] = [];
    if (step === 1) {
      if (!d.lossDate) E['lossDate'] = 'Enter the date of the accident.';
      else if (isoFromDmy(d.lossDate) > this.today)
        E['lossDate'] = 'The date can’t be in the future.';
      if (!d.state) E['state'] = 'Select the state.';
      if (!d.suburb) E['suburb'] = 'Select the suburb.';
      if (!RE.postcode.test(d.postcode)) E['postcode'] = 'Postcode is 4 digits.';
      if (!d.loc) E['loc'] = 'Select the type of location.';
      if ((d.road || '').trim().length < 2) E['road'] = 'Enter the road you were on.';
      if (this.isInt() && (d.cross || '').trim().length < 2) E['cross'] = 'Enter the cross street.';
      if (this.isInt() && !d.control)
        E['control'] = 'Select the traffic control device at the intersection.';
      if (!d.weather) E['weather'] = 'Choose the weather.';
      if (!d.surface) E['surface'] = 'Choose the road surface.';
      if (!d.condition) E['condition'] = 'Select the road condition.';
      if ((d.desc || '').trim().length < 20)
        E['desc'] = 'Describe what happened (at least 20 characters).';
    }
    if (step === 2) {
      d.vehicles.forEach((v, i) => {
        if (i === 0 || v.rego) {
          if (!RE.rego.test(v.rego || ''))
            E['rego' + i] = 'Rego is 2–7 letters or numbers, no spaces.';
        }
        if (i === 0) {
          if (!v.dir) E['dir0'] = 'Choose your travel direction.';
          if (!v.lane) E['lane0'] = 'Select your lane.';
          if (!v.action) E['action0'] = 'Select what you were doing.';
          if (!v.pins.length) E['pins0'] = 'Tap your vehicle to mark at least one point of damage.';
        }
        if (v.pins.some((p) => !(p.text || '').trim()))
          E['pins' + i] = 'Describe each point of damage, or remove it.';
      });
      if (this.cr()['evidence']) {
        const base = this.prev()?.evidence.length || 0;
        if (!d.cantEv && d.evidence.length <= base)
          E['evidence'] = 'Add the requested evidence, or tick “I can’t provide this”.';
        if (d.cantEv && (d.cantProvide || '').trim().length < 5)
          E['cantReason'] = 'Tell your adjuster why (at least 5 characters).';
      }
    }
    if (step === 3) {
      if ((d.summary || '').trim().length < 20)
        E['summary'] = 'The summary needs at least 20 characters.';
      if (d.diagram === 'Drawn by party' && !d.drawing)
        E['diagram'] = 'Draw your diagram, or choose AI generated.';
      if (d.diagram === 'Uploaded sketch' && !d.sketchName)
        E['diagram'] = 'Upload your sketch, or choose another option.';
      if (!d.declare) E['declare'] = 'Tick the declaration.';
      if ((d.signName || '').trim().length < 2) E['signName'] = 'Enter your full name.';
      if ((d.signPlace || '').trim().length < 2) E['signPlace'] = 'Enter where you’re signing.';
      if (!d.signed) E['signed'] = 'Sign in the box.';
    }
    Object.entries(E).forEach((e) => L.push(e));
    this.E = E;
    this.errList.set(L);
    if (L.length) setTimeout(() => document.getElementById('errs')?.focus());
    return !L.length;
  }
  go(s: number) {
    this.E = {};
    this.errList.set([]);
    this.step.set(s);
    if (s === 3 && !this.d.summary) this.regen();
    this.persist();
    window.scrollTo({ top: 0 });
  }
  next() {
    if (this.validate(this.step())) this.go(this.step() + 1);
  }
  submit() {
    if (!this.validate(3)) return;
    this.submitting.set(true);
    setTimeout(() => {
      const { consent, declare, signed, step, cantEv, ...rest } = this.d;
      if (!cantEv) rest.cantProvide = '';
      this.store.submit(this.token(), {
        ...rest,
        submittedAt: nowStamp(),
        signDate: dmy(this.today),
      });
      clearDraft(this.token());
      this.submitting.set(false);
      this.router.navigate(['/party', this.token(), 'done']);
    }, 900);
  }
}
