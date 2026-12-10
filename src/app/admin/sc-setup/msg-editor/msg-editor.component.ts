import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../../../core/auth';
import { Channel, TplVersion } from '../../../core/models';
import { Store } from '../../../core/store';
import { Toast } from '../../../core/toast';
import { dmy, todayIso } from '../../../core/util';
import { InfoTip } from '../../../shared/info-tip/info-tip.component';

const MERGE = [
  '{InsuredFirstName}',
  '{BrandName}',
  '{ClaimNumber}',
  '{LossDate}',
  '{SecureLink}',
  '{AdjusterName}',
  '{AdjusterPhone}',
];
const SAMPLE: Record<string, string> = {
  '{InsuredFirstName}': 'Sam',
  '{BrandName}': 'Demo Insurer',
  '{ClaimNumber}': 'CLM-10482',
  '{LossDate}': '28/10/2026',
  '{SecureLink}': 'sc.link/a8K2',
  '{AdjusterName}': 'Jess Nguyen',
  '{AdjusterPhone}': '1300 000 000',
  '{FollowUpNumber}': '1',
  '{ChangeNote}': 'Please check your lane and add damage photos.',
  '{ChangeItems}': '• Lane occupied\n• Evidence',
  '{RespondBy}': '06/11/2026',
};

/** Template editor for one message kind: '' = first request, 'FU|' = follow-up, 'CR|' = change request. */
@Component({
  selector: 'sc-msg-editor',
  imports: [FormsModule, InfoTip],
  templateUrl: './msg-editor.component.html',
  styleUrl: './msg-editor.component.scss',
})
export class MsgEditorComponent implements OnInit {
  readonly kind = input('');
  readonly store = inject(Store);
  private toast = inject(Toast);
  private auth = inject(Auth);
  readonly recs = ['Insured', 'Third party'] as const;
  readonly channels: Channel[] = ['Email', 'SMS', 'WhatsApp'];
  rec = 'Insured';
  ch: Channel = 'SMS';
  subject = '';
  text = '';
  senderId = 'DEMOINSURE';
  tErr = '';
  readonly keySig = signal('');
  readonly viewing = signal<TplVersion | null>(null);
  readonly history = computed(() => [...(this.store.tpl(this.keySig())?.versions || [])].reverse());

  ngOnInit() {
    this.load();
  }
  noun() {
    return ({ '': '', 'FU|': 'follow-up', 'CR|': 'change request' } as Record<string, string>)[
      this.kind()
    ];
  }
  keyOf(r: string, c: string) {
    return this.kind() + r + '|' + c;
  }
  key() {
    return this.keyOf(this.rec, this.ch);
  }
  pick(r: string, c: string) {
    this.rec = r;
    this.ch = c as Channel;
    this.load();
  }
  cellTitle(r: string, c: string) {
    const has = (this.store.tpl(this.keyOf(r, c))?.versions || []).length;
    return has ? `${r} – ${c}${this.noun() ? ' ' + this.noun() : ''}` : '+ Create template';
  }
  cellStatus(r: string, c: string) {
    const vs = this.store.tpl(this.keyOf(r, c))?.versions || [];
    const a = vs.find((x) => x.status === 'Active');
    return a
      ? `Active · Version ${a.n}`
      : vs.some((x) => x.status === 'Pending approval')
        ? 'Pending Meta approval'
        : vs.length
          ? 'No active version'
          : 'Not set up';
  }
  load() {
    this.keySig.set(this.key());
    const vs = this.store.tpl(this.key())?.versions || [];
    const v =
      vs.find((x) => x.status === 'Draft') ||
      vs.find((x) => x.status === 'Active') ||
      vs.find((x) => x.status === 'Pending approval') ||
      vs[vs.length - 1];
    this.text = v?.text || '';
    this.subject = v?.subject || '';
    this.tErr = '';
  }
  merge() {
    return this.kind() === 'FU|'
      ? [...MERGE, '{FollowUpNumber}']
      : this.kind() === 'CR|'
        ? [...MERGE, '{ChangeNote}', '{ChangeItems}', '{RespondBy}']
        : MERGE;
  }
  /** Over 160 characters means 2+ SMS segments, and each segment is billed. */
  multiSegment() {
    return this.ch !== 'Email' && this.text.length > 160;
  }
  counter() {
    const n = this.text.length;
    if (this.ch === 'Email') return `${n} characters`;
    const seg = Math.max(1, Math.ceil(n / (n > 160 ? 153 : 160)));
    return `${n} / 160 characters · ${seg} segment${seg > 1 ? 's' : ''}${seg > 1 ? ' (each segment is charged)' : ''} (merge fields estimated)`;
  }
  fill(t: string) {
    return (t || '').replace(/\{[A-Za-z]+\}/g, (m) => SAMPLE[m] || m);
  }
  stCls(s: string) {
    return (
      ({ Active: 's-co', Draft: 's-draft', 'Pending approval': 's-rc', Archived: 's-off' } as any)[
        s
      ] ?? 's-ni'
    );
  }
  insert(ta: HTMLTextAreaElement, m: string) {
    const a = ta.selectionStart ?? this.text.length;
    this.text = this.text.slice(0, a) + m + this.text.slice(ta.selectionEnd ?? a);
    setTimeout(() => {
      ta.focus();
      ta.setSelectionRange(a + m.length, a + m.length);
    });
  }
  test() {
    this.toast.show(`Test ${this.ch} sent (demo).`, 'info');
  }
  private check() {
    this.tErr = !this.text.trim()
      ? 'Write a message.'
      : !this.text.includes('{SecureLink}')
        ? 'Add {SecureLink} so the party can open the form.'
        : this.ch !== 'Email' && this.text.length > 459
          ? 'Messages can be up to 3 segments (459 characters).'
          : this.ch === 'Email' && !this.subject.trim()
            ? 'Add a subject.'
            : this.ch === 'SMS' && !/^(?=.*[A-Za-z])[A-Za-z0-9]{3,11}$/.test(this.senderId)
              ? 'Sender ID: 3–11 letters or numbers, with at least one letter.'
              : '';
    return !this.tErr;
  }
  publish(kind: 'Draft' | 'Active') {
    if (!this.check()) return;
    const k = this.key(),
      wa = this.ch === 'WhatsApp' && kind === 'Active',
      status = wa ? 'Pending approval' : kind;
    let n = 0;
    this.store.mut((s) => {
      let t = s.setup.templates.find((x) => x.key === k);
      if (!t) {
        t = { key: k, versions: [] };
        s.setup.templates.push(t);
      }
      t.versions = t.versions.filter((v) => v.status !== 'Draft');
      if (status === 'Active')
        t.versions.forEach((v) => {
          if (v.status === 'Active') v.status = 'Archived';
        });
      n = t.versions.reduce((m, v) => Math.max(m, v.n), 0) + 1;
      t.versions.push({
        n,
        status: status as any,
        subject: this.ch === 'Email' ? this.subject : undefined,
        text: this.text,
        by: this.auth.name(),
        at: dmy(todayIso()),
      });
    });
    this.load();
    this.toast.show(
      status === 'Draft'
        ? `Draft saved as Version ${n}.`
        : wa
          ? `Version ${n} submitted to Meta for approval.`
          : `Published. Version ${n} is now active.`,
    );
    if (wa)
      setTimeout(() => {
        this.store.mut((s) => {
          const t = s.setup.templates.find((x) => x.key === k)!;
          t.versions.forEach((v) => {
            if (v.status === 'Active') v.status = 'Archived';
          });
          const v = t.versions.find((x) => x.n === n);
          if (v) v.status = 'Active';
        });
        this.toast.show(`Meta approved Version ${n}. It’s now active.`);
      }, 6000);
  }
  setActive(n: number) {
    const k = this.key();
    if (this.ch === 'WhatsApp') {
      this.store.mut((s) => {
        s.setup.templates.find((x) => x.key === k)!.versions.find((v) => v.n === n)!.status =
          'Pending approval';
      });
      this.toast.show('Submitted to Meta for approval.', 'info');
      setTimeout(
        () =>
          this.store.mut((s) => {
            const t = s.setup.templates.find((x) => x.key === k)!;
            t.versions.forEach((v) => {
              if (v.status === 'Active') v.status = 'Archived';
            });
            t.versions.find((v) => v.n === n)!.status = 'Active';
          }),
        6000,
      );
      return;
    }
    this.store.mut((s) => {
      const t = s.setup.templates.find((x) => x.key === k)!;
      t.versions.forEach((v) => {
        if (v.status === 'Active') v.status = 'Archived';
      });
      t.versions.find((v) => v.n === n)!.status = 'Active';
    });
    this.load();
    this.toast.show(`Version ${n} is now active.`);
  }
  view(v: TplVersion) {
    this.viewing.set(v);
  }
  dup(v: TplVersion) {
    this.text = v.text;
    this.subject = v.subject || '';
    this.toast.show(`Copied Version ${v.n} into the editor. Save a draft or publish it.`, 'info');
  }
}
