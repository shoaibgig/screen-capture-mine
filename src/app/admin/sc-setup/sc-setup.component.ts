import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../../core/auth';
import { DISCARD_MSG, HasUnsaved } from '../../core/dirty';
import { Flash } from '../../core/flash';
import { Channel, FollowUp, Setup } from '../../core/models';
import { Store } from '../../core/store';
import { dmy, todayIso } from '../../core/util';
import { ConfirmComponent } from '../../shared/confirm/confirm.component';
import { MsgEditorComponent } from './msg-editor/msg-editor.component';

type Tab = 'msg' | 'chan' | 'fu';
type Rec = 'Insured' | 'Third party';

@Component({
  selector: 'sc-sc-setup',
  imports: [FormsModule, ConfirmComponent, MsgEditorComponent],
  templateUrl: './sc-setup.component.html',
  styleUrl: './sc-setup.component.scss',
})
export class ScSetupComponent implements HasUnsaved {
  readonly store = inject(Store);
  readonly auth = inject(Auth);
  private flash = inject(Flash);
  readonly recs: Rec[] = ['Insured', 'Third party'];
  readonly fuKeys = ['ins', 'tp'] as const;
  readonly tab = signal<Tab>('msg');
  readonly canManage = computed(() => this.auth.can('Manage SceneCapture setup'));
  readonly discardMsg = DISCARD_MSG;
  private msgEd = viewChild<MsgEditorComponent>('msgEd');
  private fuEd = viewChild<MsgEditorComponent>('fuEd');
  edDirty = false;

  // ---------- organisation (GSA) ----------
  readonly isGsa = computed(() => this.auth.has('GSA'));
  readonly orgs = computed(() => this.store.orgs());
  /** The organisation whose setup is shown. Empty for the GSA until one is chosen. */
  readonly orgId = computed(() => this.store.scope());
  constructor() {
    if (this.auth.has('GSA')) this.store.scope.set('');
  }
  pickOrg(id: string) {
    if (id === this.store.scope()) return;
    this.guard(() => {
      this.store.scope.set(id);
      this.resetAll();
    });
  }

  // ---------- channel preference ----------
  mode = this.freshMode();
  private freshMode() {
    const s = this.store.setup();
    return structuredClone({ order: s.order, enabled: s.enabled, behaviour: s.behaviour });
  }
  readonly turnOff = signal<{ r: Rec; c: Channel } | null>(null);
  private savedMode = () => JSON.stringify(this.freshMode());
  modeDirty() {
    return JSON.stringify(this.mode) !== this.savedMode();
  }
  mv(r: Rec, i: number, d: number) {
    const o = this.mode.order[r];
    [o[i], o[i + d]] = [o[i + d], o[i]];
  }
  on(r: Rec, c: Channel) {
    return !!this.mode.enabled[r + '|' + c];
  }
  toggle(r: Rec, c: Channel) {
    const others = this.mode.order[r].some((x) => x !== c && this.on(r, x));
    if (this.on(r, c) && !others) this.turnOff.set({ r, c });
    else this.mode.enabled[r + '|' + c] = !this.on(r, c);
  }
  confirmOff() {
    const t = this.turnOff()!;
    this.mode.enabled[t.r + '|' + t.c] = false;
    this.turnOff.set(null);
  }
  offMsg(r: Rec) {
    const who = r === 'Insured' ? 'the insured' : 'the third parties';
    return `Turn off all channels for ${who}? No requests or follow-ups will be sent to them until a channel is turned back on.`;
  }
  allOff(r: Rec) {
    return !this.mode.order[r].some((c) => this.on(r, c));
  }
  allOffTip(r: Rec) {
    return `All channels are off. Requests and follow-ups can't be sent to ${r === 'Insured' ? 'the insured' : 'the third parties'}.`;
  }
  noTpl(r: Rec, c: Channel, prefix = '') {
    return !this.store.activeTpl(prefix + r + '|' + c);
  }
  tplTip(c: Channel, fu = false) {
    const k = c === 'SMS' ? 'SMS' : 'email';
    return fu
      ? `No active ${k} follow-up template. Reminders can't be sent on this channel.`
      : `No active ${k} template. Requests can't be sent on this channel.`;
  }
  saveMode() {
    const m = structuredClone(this.mode);
    this.store.mut((s) => {
      s.setup.order = m.order;
      s.setup.enabled = m.enabled;
      s.setup.behaviour = m.behaviour;
      s.audit.unshift({ at: dmy(todayIso()), by: this.auth.name(), text: 'Changed channel preference' });
    });
    this.flash.show('Channel preference saved.');
  }
  cancelMode() {
    this.mode = this.freshMode();
  }

  // ---------- follow-up reminders ----------
  fu = structuredClone(this.store.setup().followup);
  showFuErr = false;
  fuDirty() {
    return JSON.stringify(this.fu) !== JSON.stringify(this.store.setup().followup);
  }
  daysErr(k: 'ins' | 'tp') {
    const f = this.fu[k];
    return f.on && f.freq === 'days' && !(Number.isInteger(+f.days) && +f.days >= 1 && +f.days <= 14)
      ? 'Enter a number of days from 1 to 14.'
      : '';
  }
  maxErr(k: 'ins' | 'tp') {
    const f = this.fu[k];
    return f.on && !(Number.isInteger(+f.max) && +f.max >= 1 && +f.max <= 10)
      ? 'Enter a number of reminders from 1 to 10.'
      : '';
  }
  quietErr() {
    return this.fu.quiet && this.fu.qFrom === this.fu.qTo ? "Start and end times can't be the same." : '';
  }
  fuTip(k: 'ins' | 'tp') {
    const r: Rec = k === 'ins' ? 'Insured' : 'Third party';
    if (!this.fu[k].on) return [] as string[];
    return this.store
      .setup()
      .order[r].filter((c) => this.store.setup().enabled[r + '|' + c] && this.noTpl(r, c, 'FU|'))
      .map((c) => this.tplTip(c, true));
  }
  saveFu() {
    this.showFuErr = true;
    if (this.fuKeys.some((k) => this.daysErr(k) || this.maxErr(k)) || this.quietErr()) return;
    const v: Setup['followup'] = structuredClone(this.fu);
    (['ins', 'tp'] as const).forEach((k) => {
      (v[k] as FollowUp).days = +v[k].days;
      v[k].max = +v[k].max;
    });
    this.store.mut((s) => {
      s.setup.followup = v;
      s.audit.unshift({ at: dmy(todayIso()), by: this.auth.name(), text: 'Changed follow-up reminder settings' });
    });
    this.fu = structuredClone(v);
    this.showFuErr = false;
    this.flash.show('Follow-up settings saved.');
  }
  cancelFu() {
    this.fu = structuredClone(this.store.setup().followup);
    this.showFuErr = false;
  }

  // ---------- unsaved changes ----------
  readonly leave = signal<(() => void) | null>(null);
  private leaveRes: ((v: boolean) => void) | null = null;
  isDirty() {
    return this.modeDirty() || this.fuDirty() || this.edDirty;
  }
  onEdDirty() {
    this.edDirty = !!(this.msgEd()?.isDirty() || this.fuEd()?.isDirty());
  }
  private resetAll() {
    this.cancelMode();
    this.cancelFu();
    this.edDirty = false;
  }
  /** Run `go` now, or after "Discard changes". */
  guard(go: () => void) {
    if (this.isDirty()) this.leave.set(go);
    else go();
  }
  setTab(t: Tab) {
    if (t !== this.tab()) this.guard(() => this.tab.set(t));
  }
  askLeave(): Promise<boolean> {
    return new Promise((res) => {
      this.leaveRes = res;
      this.leave.set(() => res(true));
    });
  }
  discard() {
    const go = this.leave();
    this.leave.set(null);
    this.resetAll();
    go?.();
    this.leaveRes = null;
  }
  stay() {
    this.leave.set(null);
    this.leaveRes?.(false);
    this.leaveRes = null;
  }
}
