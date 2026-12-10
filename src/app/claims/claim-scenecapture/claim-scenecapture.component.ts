import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Auth } from '../../core/auth';
import { Channel, ChangeRequest, Party, Statement } from '../../core/models';
import { CHANNELS, Store } from '../../core/store';
import { Toast } from '../../core/toast';
import { dmy, todayIso } from '../../core/util';
import { DiagramComponent } from '../../shared/diagram/diagram.component';
import { VehicleDamageComponent } from '../../shared/vehicle-damage/vehicle-damage.component';
import { sceneFrom, isIntersection } from '../../shared/scene';

const REASONS = [
  'Missing or unclear evidence',
  'Details look incorrect or incomplete',
  'Damage points',
  'Diagram doesn’t match the description',
  'Signature or declaration',
  'Other',
];
@Component({
  selector: 'sc-claim-scenecapture',
  imports: [FormsModule, RouterLink, DiagramComponent, VehicleDamageComponent],
  templateUrl: './claim-scenecapture.component.html',
  styleUrl: './claim-scenecapture.component.scss',
})
export class ClaimSceneCaptureComponent implements OnInit {
  id = input.required<string>();
  p = input<string>();
  readonly store = inject(Store);
  readonly toast = inject(Toast);
  readonly auth = inject(Auth);
  readonly c = computed(() => this.store.claim(this.id()));
  readonly tab = signal(0);
  readonly vIdx = signal(-1);
  readonly cmpWith = signal<'' | 'prev' | 'other'>('other');
  readonly preview = signal<number | null>(null);
  readonly evPreview = signal<{ name: string; size: string; url?: string } | null>(null);
  evKind(name: string): 'image' | 'video' | 'pdf' | 'other' {
    const x = name.split('.').pop()?.toLowerCase() || '';
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(x)) return 'image';
    if (['mp4', 'mov', 'webm', 'avi'].includes(x)) return 'video';
    return x === 'pdf' ? 'pdf' : 'other';
  }
  readonly approving = signal(false);
  readonly reinit = signal<number | null>(null);
  readonly changing = signal<{ i: number; sel: Channel[] } | null>(null);
  chErr = false;
  readonly allCh = CHANNELS;
  readonly flags = signal<Record<string, { label: string; note: string }>>({});
  readonly crOpen = signal(false);
  crReasons: string[] = [];
  crNote = '';
  crBy = '';
  crErr = '';
  crPreview = '';
  readonly reasons = REASONS;
  readonly today = todayIso();
  isInt = isIntersection;
  ngOnInit() {
    if (this.p()) this.tab.set(+this.p()!);
    else {
      const i = this.c()?.parties.findIndex((x) => x.status === 'Received') ?? -1;
      if (i > 0) this.tab.set(i);
    }
  }
  readonly cur = computed(() => this.c()?.parties[this.tab()]);
  readonly vi = computed(() => {
    const n = this.cur()?.versions.length || 0;
    const v = this.vIdx();
    return v < 0 || v >= n ? n - 1 : v;
  });
  readonly V = computed<Statement | null>(() => this.cur()?.versions[this.vi()] || null);
  readonly prev = computed<Statement | null>(() => this.cur()?.versions[this.vi() - 1] || null);
  readonly other = computed(
    () => this.c()?.parties.find((x, i) => i !== this.tab() && x.versions.length) || null,
  );
  readonly latest = computed(() => this.vi() === (this.cur()?.versions.length || 0) - 1);
  readonly O = computed<Statement | null>(() =>
    this.cmpWith() === 'prev'
      ? this.prev()
      : this.cmpWith() === 'other'
        ? this.other()?.versions.slice(-1)[0] || null
        : null,
  );
  readonly drawing = computed(() => (this.V() ? sceneFrom(this.V()!) : null));
  readonly flagList = computed(() => Object.entries(this.flags()));
  pickTab(i: number) {
    this.tab.set(i);
    this.vIdx.set(-1);
    this.flags.set({});
  }
  cmpLabel() {
    return this.cmpWith() === 'prev' ? 'Version ' + this.prev()?.n : this.other()?.role || '';
  }
  recip(p: Party) {
    return this.store.recipKey(p);
  }
  chip(p: Party) {
    return (
      ({ 'Not initiated': 's-ni', Initiated: 's-in', Received: 's-rc', Completed: 's-co' } as any)[
        p.status
      ] ?? 's-ni'
    );
  }
  chans(p: Party) {
    return this.store.channels(p);
  }
  multi() {
    return this.store.setup().behaviour === 'all';
  }
  order(p: Party) {
    return this.store
      .setup()
      .order[this.recip(p) as 'Insured'].filter(
        (ch) => this.store.setup().enabled[this.recip(p) + '|' + ch],
      )
      .join(' → ');
  }
  followUp(p: Party) {
    const f = this.store.setup().followup[p.role === 'Insured' ? 'ins' : 'tp'];
    if (!f.on || p.status !== 'Initiated' || !p.sentAt) return '';
    const h = f.freq === '6h' ? 6 : f.freq === '12h' ? 12 : 24 * f.days,
      d = new Date(p.sentAt + h * 3600e3);
    return `Follow-up 1 of ${f.max} due ${d.toLocaleDateString('en-AU')} ${d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })}`;
  }
  scene(): [string, string, string | null][] {
    const s = this.V()!,
      o = this.O();
    const row = (l: string, k: keyof Statement): [string, string, string | null] => [
      l,
      String(s[k] ?? ''),
      o ? String(o[k] ?? '') : null,
    ];
    const roads = this.cmpWith() !== 'other';
    const r = [
      row('Loss date', 'lossDate'),
      row('State', 'state'),
      row('Suburb', 'suburb'),
      row('Postcode', 'postcode'),
      row('Vehicles involved', 'nveh'),
      row('Location type', 'loc'),
      roads
        ? row('Road travelled on', 'road')
        : (['Road travelled on', s.road, null] as [string, string, null]),
    ];
    if (isIntersection(s.loc))
      r.push(roads ? row('Cross street', 'cross') : ['Cross street', s.cross, null]);
    return r.concat([
      row('Traffic control', 'control'),
      row('Weather', 'weather'),
      row('Road surface', 'surface'),
      row('Road condition', 'condition'),
    ]);
  }
  vdiff(vi: number, k: 'lane') {
    if (this.cmpWith() !== 'prev' || !this.prev()) return '';
    const a = this.V()!.vehicles[vi]?.[k],
      b = this.prev()!.vehicles[vi]?.[k];
    return a !== b ? b || '—' : '';
  }
  same(a: string, b: string | null) {
    return (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
  }
  addressed(o: { res: string }[]) {
    return o.filter((x) => x.res === 'Addressed').length;
  }
  // ---------- actions ----------
  send(i: number) {
    const c = this.c()!,
      was = c.parties[i].status,
      err = this.store.initiate(c.id, i);
    err
      ? this.toast.show(
          `Request not sent: ${err.toLowerCase()}. Add contact details in Claim details.`,
          'err',
          6000,
        )
      : this.toast.show(
          `${was === 'Not initiated' ? 'Request sent' : 'Re-initiated'}: ${c.parties[i].role} by ${this.store.claim(c.id)!.parties[i].mode}.`,
        );
  }
  openChange(i: number) {
    this.chErr = false;
    this.changing.set({ i, sel: [...this.chans(this.c()!.parties[i])] });
  }
  pickCh(k: Channel) {
    const ch = this.changing()!;
    this.changing.set({
      ...ch,
      sel: this.multi()
        ? ch.sel.includes(k)
          ? ch.sel.filter((x) => x !== k)
          : [...ch.sel, k]
        : [k],
    });
  }
  applyCh() {
    const ch = this.changing()!;
    if (!ch.sel.length) {
      this.chErr = true;
      return;
    }
    const p = this.c()!.parties[ch.i];
    const rule = this.store.ruleChannels({ ...p, ov: null });
    const same = rule.length === ch.sel.length && rule.every((x) => ch.sel.includes(x));
    this.store.setOverride(this.c()!.id, ch.i, same ? null : ch.sel, this.auth.name());
    this.changing.set(null);
    this.toast.show(
      same
        ? `${p.role} is back to the rule.`
        : `${p.role} will be sent by ${ch.sel.join(' + ')} for this request. The change is logged.`,
      'info',
    );
  }
  approve() {
    const c = this.c()!;
    this.store.approve(c.id, this.tab(), this.auth.name());
    this.approving.set(false);
    this.toast.show(`${c.parties[this.tab()].role}’s statement approved.`);
  }
  pdf() {
    this.toast.show('Demo: the statement PDF would download here.', 'info');
  }
  canFlag() {
    return this.store.setup().allowCR && this.cur()?.status === 'Received' && this.latest();
  }
  flagged(sec: string) {
    return !!this.flags()[sec];
  }
  flag(sec: string, label: string) {
    const f = { ...this.flags() };
    if (f[sec]) delete f[sec];
    else f[sec] = { label, note: '' };
    this.flags.set(f);
  }
  openCr() {
    const f = this.flags();
    this.crReasons = [
      ...(Object.keys(f).some((k) => k === 'evidence') ? [REASONS[0]] : []),
      ...(Object.keys(f).some((k) => k === 'scene' || k.startsWith('veh')) ? [REASONS[1]] : []),
    ];
    this.crNote =
      'Thanks for your statement. We need a few updates before we can finish reviewing it. Please check the items we’ve marked and resubmit.';
    this.crBy = '';
    this.crErr = '';
    this.crPreview = '';
    this.crOpen.set(true);
  }
  toggleReason(r: string) {
    this.crReasons = this.crReasons.includes(r)
      ? this.crReasons.filter((x) => x !== r)
      : [...this.crReasons, r];
  }
  crChans() {
    const p = this.cur();
    return p ? this.store.channels(p, 'CR|') : [];
  }
  previewCr() {
    const c = this.c()!,
      p = this.cur()!,
      ch = this.crChans()[0];
    if (!ch) {
      this.crErr =
        'No usable channel for change request messages. Check the templates in SceneCapture setup.';
      return;
    }
    const t = this.store.activeTpl('CR|' + this.recip(p) + '|' + ch);
    this.crPreview =
      `${ch}: ` +
      this.store.fill(t?.text || '', c, p, {
        ChangeNote: this.crNote,
        ChangeItems:
          this.flagList()
            .map((f) => '• ' + f[1].label)
            .join('\n') || '—',
        RespondBy: this.crBy ? dmy(this.crBy) : 'as soon as you can',
      });
  }
  /** A request needs at least one reason ticked or one section flagged. */
  crHasTarget() {
    return this.crReasons.length > 0 || this.flagList().length > 0;
  }
  sendCr() {
    if (this.crNote.trim().length < 10) {
      this.crErr = 'Add a short message (at least 10 characters) so the party knows what to fix.';
      return;
    }
    if (!this.crReasons.length && !this.flagList().length) {
      this.crErr = 'Tick what needs changing or flag at least one section.';
      return;
    }
    if (this.crBy && this.crBy < this.today) {
      this.crErr = 'The respond-by date can’t be in the past.';
      return;
    }
    const items = this.flagList().map(([sec, f]) => ({
      sec,
      label: f.label,
      note: f.note.trim() || 'Please check this section.',
    }));
    if (!items.length)
      this.crReasons.forEach((r) => items.push({ sec: 'reason', label: r, note: this.crNote }));
    const cr: ChangeRequest = {
      date: dmy(this.today),
      note: this.crNote.trim(),
      respondBy: this.crBy,
      reasons: this.crReasons,
      items,
      done: false,
    };
    const err = this.store.requestChanges(this.c()!.id, this.tab(), cr, this.auth.name());
    if (err) {
      this.crErr = err;
      return;
    }
    this.crOpen.set(false);
    this.flags.set({});
    this.toast.show(
      `Change request sent to ${this.cur()!.role} by ${this.cur()!.mode}. Status is back to Initiated.`,
    );
  }
}
