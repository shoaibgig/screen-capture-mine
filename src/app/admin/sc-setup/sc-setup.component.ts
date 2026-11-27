import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../../core/auth';
import { Channel, Setup, TplVersion } from '../../core/models';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';
import { dmy, todayIso } from '../../core/util';

const MERGE = ['{InsuredFirstName}', '{BrandName}', '{ClaimNumber}', '{LossDate}', '{SecureLink}', '{AdjusterName}', '{AdjusterPhone}'];
const SAMPLE: Record<string, string> = { '{InsuredFirstName}': 'Sam', '{BrandName}': 'Brand 1', '{ClaimNumber}': 'CLM-10482', '{LossDate}': '28/10/2026', '{SecureLink}': 'sc.link/a8K2', '{AdjusterName}': 'Jess Nguyen', '{AdjusterPhone}': '1300 000 000', '{FollowUpNumber}': '1', '{ChangeNote}': 'Please check your lane and add damage photos.', '{ChangeItems}': '• Lane occupied\n• Evidence', '{RespondBy}': '06/11/2026' };
@Component({
  selector: 'sc-sc-setup', imports: [FormsModule],
  templateUrl: './sc-setup.component.html',
  styleUrl: './sc-setup.component.scss',
})
export class ScSetupComponent {
  readonly store = inject(Store); private toast = inject(Toast); private auth = inject(Auth);
  readonly recs = ['Insured', 'Third party'] as const; readonly fuKeys = ['ins', 'tp'] as const;
  kind = ''; rec = 'Insured'; ch: Channel = 'SMS'; subject = ''; text = ''; senderId = 'DEMOINSURE'; tErr = '';
  mode: { order: Setup['order']; enabled: Record<string, boolean>; flagFail: boolean; behaviour: 'first' | 'all' } = structuredClone({ order: this.store.setup().order, enabled: this.store.setup().enabled, flagFail: this.store.setup().flagFail, behaviour: this.store.setup().behaviour }); modeErr = '';
  fu = structuredClone(this.store.setup().followup); fuErr = '';
  rules = structuredClone(this.store.setup().diaryRules);
  readonly keySig = signal(''); readonly viewing = signal<TplVersion | null>(null);
  readonly history = computed(() => [...(this.store.tpl(this.keySig())?.versions || [])].reverse());
  constructor() { this.load(); }
  key() { return this.kind + this.rec + '|' + this.ch; }
  kindLabel() { return ({ '': 'first request', 'FU|': 'follow-up', 'CR|': 'change request' } as any)[this.kind]; }
  load() { this.keySig.set(this.key()); const vs = this.store.tpl(this.key())?.versions || []; const v = vs.find(x => x.status === 'Draft') || vs.find(x => x.status === 'Active') || vs.find(x => x.status === 'Pending approval') || vs[vs.length - 1]; this.text = v?.text || ''; this.subject = v?.subject || ''; this.tErr = ''; }
  merge() { return this.kind === 'FU|' ? [...MERGE, '{FollowUpNumber}'] : this.kind === 'CR|' ? [...MERGE, '{ChangeNote}', '{ChangeItems}', '{RespondBy}'] : MERGE; }
  counter() { const n = this.text.length; return this.ch === 'Email' ? `${n} characters` : `${n} / 160 characters · ${Math.max(1, Math.ceil(n / 153))} segment${n > 160 ? 's' : ''} (merge fields estimated)`; }
  fill(t: string) { return (t || '').replace(/\{[A-Za-z]+\}/g, m => SAMPLE[m] || m); }
  stCls(s: string) { return ({ Active: 's-co', Draft: 's-draft', 'Pending approval': 's-rc', Archived: 's-off' } as any)[s] ?? 's-ni'; }
  insert(ta: HTMLTextAreaElement, m: string) { const a = ta.selectionStart ?? this.text.length; this.text = this.text.slice(0, a) + m + this.text.slice(ta.selectionEnd ?? a); setTimeout(() => { ta.focus(); ta.setSelectionRange(a + m.length, a + m.length); }); }
  test() { this.toast.show(`Test ${this.ch} sent (demo).`, 'info'); }
  private check() { this.tErr = !this.text.trim() ? 'Write a message.' : !this.text.includes('{SecureLink}') ? 'Add {SecureLink} so the party can open the form.' : this.ch !== 'Email' && this.text.length > 459 ? 'Messages can be up to 3 segments (459 characters).' : this.ch === 'Email' && !this.subject.trim() ? 'Add a subject.' : this.ch === 'SMS' && !/^(?=.*[A-Za-z])[A-Za-z0-9]{3,11}$/.test(this.senderId) ? 'Sender ID: 3–11 letters or numbers, with at least one letter.' : ''; return !this.tErr; }
  publish(kind: 'Draft' | 'Active') { if (!this.check()) return; const k = this.key(), wa = this.ch === 'WhatsApp' && kind === 'Active', status = wa ? 'Pending approval' : kind; let n = 0;
    this.store.mut(s => { let t = s.setup.templates.find(x => x.key === k); if (!t) { t = { key: k, versions: [] }; s.setup.templates.push(t); }
      t.versions = t.versions.filter(v => v.status !== 'Draft'); if (status === 'Active') t.versions.forEach(v => { if (v.status === 'Active') v.status = 'Archived'; });
      n = t.versions.reduce((m, v) => Math.max(m, v.n), 0) + 1; t.versions.push({ n, status: status as any, subject: this.ch === 'Email' ? this.subject : undefined, text: this.text, by: this.auth.name(), at: dmy(todayIso()) }); });
    this.load(); this.toast.show(status === 'Draft' ? `Draft saved as Version ${n}.` : wa ? `Version ${n} submitted to Meta for approval.` : `Published. Version ${n} is now active.`);
    if (wa) setTimeout(() => { this.store.mut(s => { const t = s.setup.templates.find(x => x.key === k)!; t.versions.forEach(v => { if (v.status === 'Active') v.status = 'Archived'; }); const v = t.versions.find(x => x.n === n); if (v) v.status = 'Active'; }); this.toast.show(`Meta approved Version ${n}. It’s now active.`); }, 6000); }
  setActive(n: number) { const k = this.key(); if (this.ch === 'WhatsApp') { this.store.mut(s => { s.setup.templates.find(x => x.key === k)!.versions.find(v => v.n === n)!.status = 'Pending approval'; }); this.toast.show('Submitted to Meta for approval.', 'info'); setTimeout(() => this.store.mut(s => { const t = s.setup.templates.find(x => x.key === k)!; t.versions.forEach(v => { if (v.status === 'Active') v.status = 'Archived'; }); t.versions.find(v => v.n === n)!.status = 'Active'; }), 6000); return; }
    this.store.mut(s => { const t = s.setup.templates.find(x => x.key === k)!; t.versions.forEach(v => { if (v.status === 'Active') v.status = 'Archived'; }); t.versions.find(v => v.n === n)!.status = 'Active'; }); this.load(); this.toast.show(`Version ${n} is now active.`); }
  view(v: TplVersion) { this.viewing.set(v); }
  dup(v: TplVersion) { this.text = v.text; this.subject = v.subject || ''; this.toast.show(`Copied Version ${v.n} into the editor. Save a draft or publish it.`, 'info'); }
  mv(r: 'Insured' | 'Third party', i: number, d: number) { const o = this.mode.order[r]; [o[i], o[i + d]] = [o[i + d], o[i]]; }
  saveMode() { this.modeErr = this.recs.some(r => !this.mode.order[r].some(c => this.mode.enabled[r + '|' + c])) ? 'Keep at least one channel on for each party type.' : ''; if (this.modeErr) return;
    this.store.mut(s => { s.setup.order = this.mode.order; s.setup.enabled = this.mode.enabled; s.setup.flagFail = this.mode.flagFail; s.setup.behaviour = this.mode.behaviour; }); this.toast.show('Mode preference saved.'); }
  saveFu() { const bad = this.fuKeys.find(k => { const f = this.fu[k]; return f.on && ((f.freq === 'days' && !(Number.isInteger(+f.days) && +f.days >= 1 && +f.days <= 14)) || !(Number.isInteger(+f.max) && +f.max >= 1 && +f.max <= 10)); });
    this.fuErr = bad ? `${bad === 'ins' ? 'Insured' : 'Third party'}: days must be 1–14 and follow-ups 1–10.` : this.fu.quiet && this.fu.qFrom === this.fu.qTo ? 'Quiet hours need different start and end times.' : ''; if (this.fuErr) return;
    this.store.mut(s => s.setup.followup = structuredClone(this.fu)); this.toast.show('Follow-up settings saved.'); }
  toggleCR() { this.store.mut(s => s.setup.allowCR = !s.setup.allowCR); this.toast.show(this.store.setup().allowCR ? 'Change requests turned on.' : 'Change requests turned off.', 'info'); }
  saveRules() { if (this.rules.some(r => !(Number.isInteger(+r.days) && +r.days >= 1 && +r.days <= 30))) { this.toast.show('Days must be whole numbers from 1 to 30.', 'err'); return; } this.store.mut(s => s.setup.diaryRules = structuredClone(this.rules)); this.toast.show('Diary rules saved.'); }
}
