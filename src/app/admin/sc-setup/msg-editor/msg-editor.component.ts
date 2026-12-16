import { Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../../../core/auth';
import { DISCARD_MSG } from '../../../core/dirty';
import { Flash } from '../../../core/flash';
import { Channel, Template, TplVersion } from '../../../core/models';
import { Store } from '../../../core/store';
import { dmy, plainQuotes, smsInfo, todayIso } from '../../../core/util';
import { ConfirmComponent } from '../../../shared/confirm/confirm.component';

/** The same 14 merge fields are offered in every template. */
export const MERGE_GROUPS: { title: string; fields: string[] }[] = [
  { title: 'Recipient', fields: ['PartyFirstName', 'PartyLastName', 'PartyRego'] },
  { title: 'Insured', fields: ['InsuredFirstName', 'InsuredLastName', 'InsuredRego'] },
  { title: 'Claim', fields: ['ClaimNumber', 'LossDate', 'LossLocation', 'BrandName'] },
  { title: 'Adjuster', fields: ['AdjusterName', 'AdjusterPhone', 'AdjusterEmail'] },
  { title: 'Link', fields: ['SecureLink'] },
];
const ALL = MERGE_GROUPS.flatMap((g) => g.fields);
const SAMPLE: Record<string, string> = {
  PartyFirstName: 'Sam',
  PartyLastName: 'Taylor',
  PartyRego: 'ABC123',
  InsuredFirstName: 'Sam',
  InsuredLastName: 'Taylor',
  InsuredRego: 'ABC123',
  ClaimNumber: 'CLM-10482',
  LossDate: '28/10/2026',
  LossLocation: 'Parramatta, NSW, 2150',
  BrandName: 'Demo Insurer',
  AdjusterName: 'Jess Nguyen',
  AdjusterPhone: '1300 000 000',
  AdjusterEmail: 'jess.nguyen@demo.com.au',
  SecureLink: 'claimlink.au/x7Kp2',
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fillSample = (t: string) => t.replace(/\{([A-Za-z]+)\}/g, (m, k) => SAMPLE[k] ?? m);
const unknownFields = (t: string) =>
  [...new Set([...t.matchAll(/\{([A-Za-z]+)\}/g)].map((m) => m[1]).filter((k) => !ALL.includes(k)))];

/** Template grid, editor and version history. kind '' = first request, 'FU|' = follow-up. */
@Component({
  selector: 'sc-msg-editor',
  imports: [FormsModule, ConfirmComponent],
  templateUrl: './msg-editor.component.html',
  styleUrl: './msg-editor.component.scss',
})
export class MsgEditorComponent {
  readonly kind = input('');
  /** Tells the page that something here has unsaved changes. */
  readonly dirtyChange = output<boolean>();
  readonly store = inject(Store);
  private flash = inject(Flash);
  private auth = inject(Auth);
  readonly groups = MERGE_GROUPS;
  readonly recs = ['Insured', 'Third party'] as const;
  readonly chans: Channel[] = ['Email', 'SMS'];

  readonly rec = signal<'Insured' | 'Third party'>('Insured');
  readonly ch = signal<Channel>('Email');
  /** Open editor: n = version edited in place, null = saves as a new version. */
  readonly editor = signal<{ n: number | null } | null>(null);
  readonly subject = signal('');
  readonly html = signal('');
  readonly text = signal('');
  readonly senderId = signal('');
  readonly errs = signal<{ subject?: string; message?: string; sender?: string; top?: string }>({});
  readonly preview = signal<{ subject: string; body: string; ch: Channel; sender: string } | null>(null);
  readonly highlight = signal<number | null>(null);
  readonly histErr = signal('');
  /** Pop-ups. */
  readonly pop = signal<
    | { kind: 'discard'; then: () => void }
    | { kind: 'active'; v: TplVersion }
    | { kind: 'delete'; v: TplVersion }
    | null
  >(null);
  private baseline = '';
  readonly body = viewChild<ElementRef<HTMLDivElement>>('rich');
  readonly smsTa = viewChild<ElementRef<HTMLTextAreaElement>>('smsTa');
  readonly sms = computed(() => smsInfo(this.text()));
  readonly emailLen = computed(() => this.plain(this.html()).length);

  key(r = this.rec(), c = this.ch()) {
    return this.kind() + r + '|' + c;
  }
  tpl(r: string, c: string): Template | undefined {
    return this.store.tpl(this.kind() + r + '|' + c);
  }
  versions(r: string, c: string) {
    return this.tpl(r, c)?.versions || [];
  }
  label(r: string, c: string) {
    return `${r} – ${c}${this.kind() ? ' follow-up' : ''}`;
  }
  cellStatus(r: string, c: string) {
    const vs = this.versions(r, c),
      a = vs.find((v) => v.status === 'Active');
    return a ? `Active · Version ${a.n}` : vs.length ? 'No active version' : 'Not set up';
  }
  readonly history = computed(() => [...(this.store.tpl(this.key())?.versions || [])].sort((a, b) => b.n - a.n));
  heading() {
    return `${this.rec()} ${this.ch()}${this.kind() ? ' follow-up' : ''} version history`;
  }
  vStatus(v: TplVersion) {
    return v.status === 'Active' ? 'Active' : v.used ? 'Inactive – used' : 'Inactive – never used';
  }
  vCls(v: TplVersion) {
    return v.status === 'Active' ? 's-co' : v.used ? 's-in' : 's-ni';
  }
  usedCount() {
    return this.history().filter((v) => v.used || v.status === 'Active').length;
  }
  unusedCount() {
    return this.history().filter((v) => v.status !== 'Active' && !v.used).length;
  }

  // ---------- unsaved changes ----------
  private snap() {
    return JSON.stringify([this.subject(), this.plain(this.html()), this.html() ? 1 : 0, this.text(), this.senderId()]);
  }
  isDirty() {
    return !!this.editor() && this.snap() !== this.baseline;
  }
  private emitDirty() {
    queueMicrotask(() => this.dirtyChange.emit(this.isDirty()));
  }
  /** Runs `go` straight away, or after "Discard changes" when there are unsaved changes. */
  guard(go: () => void) {
    if (this.isDirty()) this.pop.set({ kind: 'discard', then: go });
    else go();
  }
  discardThen() {
    const p = this.pop();
    if (p?.kind !== 'discard') return;
    this.pop.set(null);
    this.closeEditorNow();
    p.then();
  }
  /** Asks about unsaved changes for the page. */
  askLeave(): Promise<boolean> {
    return new Promise((res) => {
      this.pop.set({ kind: 'discard', then: () => res(true) });
      this.leaveRes = res;
    });
  }
  private leaveRes: ((v: boolean) => void) | null = null;
  stay() {
    this.pop.set(null);
    this.leaveRes?.(false);
    this.leaveRes = null;
  }

  // ---------- grid ----------
  pick(r: 'Insured' | 'Third party', c: Channel) {
    if (r === this.rec() && c === this.ch()) return;
    this.guard(() => {
      this.rec.set(r);
      this.ch.set(c);
      this.histErr.set('');
    });
  }
  /** Edit / + Create template on a grid cell. */
  openCell(r: 'Insured' | 'Third party', c: Channel) {
    this.guard(() => {
      this.rec.set(r);
      this.ch.set(c);
      const vs = this.versions(r, c),
        v = vs.find((x) => x.status === 'Active') || [...vs].sort((a, b) => b.n - a.n)[0];
      this.open(v || null);
    });
  }
  /** Opens the editor. A never-used version is updated in place; any other saves as a new version. */
  open(v: TplVersion | null) {
    this.errs.set({});
    this.histErr.set('');
    this.highlight.set(null);
    this.editor.set({ n: v && v.status !== 'Active' && !v.used ? v.n : null });
    this.subject.set(v?.subject || '');
    this.html.set(v ? v.html ?? esc(v.text).replace(/\n/g, '<br>') : '');
    this.text.set(v?.text || '');
    this.senderId.set(v?.senderId || '');
    setTimeout(() => {
      const el = this.body()?.nativeElement;
      if (el) el.innerHTML = this.html();
      this.baseline = this.snap();
      this.emitDirty();
    });
  }
  openVersion(v: TplVersion) {
    this.guard(() => this.open(v));
  }
  private closeEditorNow() {
    this.editor.set(null);
    this.errs.set({});
    this.baseline = '';
    this.emitDirty();
  }
  closeEditor() {
    this.guard(() => this.closeEditorNow());
  }

  // ---------- email body ----------
  private plain(html: string) {
    const d = document.createElement('div');
    d.innerHTML = html.replace(/<(br|\/p|\/div|\/li)\s*\/?>/gi, '\n');
    return (d.textContent || '').replace(/ /g, ' ').trim();
  }
  onRich(e: Event) {
    const el = e.target as HTMLDivElement;
    if (this.plain(el.innerHTML).length > 5000) {
      el.innerHTML = this.html();
      return;
    }
    this.html.set(el.innerHTML);
    this.emitDirty();
  }
  fmt(cmd: 'bold' | 'insertUnorderedList' | 'link') {
    this.body()?.nativeElement.focus();
    if (cmd === 'link') {
      const u = prompt('Link address (https://…)');
      if (u && /^https?:\/\//i.test(u)) document.execCommand('createLink', false, u);
    } else document.execCommand(cmd);
    this.html.set(this.body()!.nativeElement.innerHTML);
    this.emitDirty();
  }
  insert(f: string) {
    const m = `{${f}}`;
    if (this.ch() === 'Email') {
      this.body()?.nativeElement.focus();
      document.execCommand('insertText', false, m);
      this.html.set(this.body()!.nativeElement.innerHTML);
    } else {
      const ta = this.smsTa()?.nativeElement;
      if (!ta) return;
      const a = ta.selectionStart ?? ta.value.length,
        b = ta.selectionEnd ?? a;
      this.onSms(ta.value.slice(0, a) + m + ta.value.slice(b));
      setTimeout(() => {
        ta.focus();
        ta.setSelectionRange(a + m.length, a + m.length);
      });
    }
    this.emitDirty();
  }
  onSms(v: string) {
    let t = plainQuotes(v);
    const lim = smsInfo(t).limit;
    if ([...t].length > lim) t = [...t].slice(0, lim).join('');
    this.text.set(t);
    this.emitDirty();
  }
  onSubject(v: string) {
    this.subject.set(v);
    this.emitDirty();
  }
  onSender(v: string) {
    this.senderId.set(v.replace(/[^A-Za-z0-9]/g, '').slice(0, 11));
    this.emitDirty();
  }

  // ---------- save ----------
  private validate() {
    const e: ReturnType<typeof this.errs> = {},
      email = this.ch() === 'Email',
      msg = email ? this.plain(this.html()) : this.text();
    if (email && !this.subject().trim()) e.subject = 'Enter a subject.';
    if (!msg.trim()) e.message = 'Enter a message.';
    else if (!msg.includes('{SecureLink}')) e.message = 'Add the {SecureLink} merge field.';
    const bad = unknownFields(msg + ' ' + (email ? this.subject() : ''));
    if (!e.message && bad.length) e.message = `Remove unknown merge fields: ${bad.map((b) => '{' + b + '}').join(', ')}.`;
    else if (!e.subject && email && unknownFields(this.subject()).length)
      e.subject = `Remove unknown merge fields: ${unknownFields(this.subject()).map((b) => '{' + b + '}').join(', ')}.`;
    if (!email && !/^(?=.*[A-Za-z])[A-Za-z0-9]{3,11}$/.test(this.senderId()))
      e.sender = 'Use 3–11 letters and numbers, with at least one letter.';
    return e;
  }
  save() {
    const e = this.validate(),
      ed = this.editor()!;
    if (ed.n === null && this.unusedCount() >= 5)
      e.top = 'You have 5 unused versions. Delete one you no longer need before saving a new one.';
    this.errs.set(e);
    if (Object.keys(e).length) return;
    const k = this.key(),
      email = this.ch() === 'Email';
    let n = ed.n ?? 0;
    this.store.mut((s) => {
      let t = s.setup.templates.find((x) => x.key === k);
      if (!t) s.setup.templates.push((t = { key: k, versions: [] }));
      const fields = {
        subject: email ? this.subject() : undefined,
        text: email ? this.plain(this.html()) : this.text(),
        html: email ? this.html() : undefined,
        senderId: email ? undefined : this.senderId(),
        by: this.auth.name(),
        at: dmy(todayIso()),
      };
      if (ed.n !== null) {
        Object.assign(t.versions.find((v) => v.n === ed.n)!, fields);
      } else {
        n = t.nextN ?? t.versions.reduce((m, v) => Math.max(m, v.n), 0) + 1;
        t.nextN = n + 1;
        t.versions.push({ n, status: 'Inactive', used: false, ...fields });
      }
      s.audit.unshift({ at: dmy(todayIso()), by: this.auth.name(), text: `Saved ${k} version ${n}` });
    });
    this.closeEditorNow();
    this.highlight.set(n);
    this.flash.show(`Version ${n} saved. Make it active in the version history.`);
  }

  // ---------- preview ----------
  openPreview(v?: TplVersion) {
    const email = this.ch() === 'Email';
    if (v)
      this.preview.set({
        subject: fillSample(v.subject || ''),
        body: email ? fillSample(v.html ?? esc(v.text).replace(/\n/g, '<br>')) : esc(fillSample(v.text)),
        ch: this.ch(),
        sender: v.senderId || '',
      });
    else
      this.preview.set({
        subject: fillSample(this.subject()),
        body: email ? fillSample(this.html()) : esc(fillSample(this.text())),
        ch: this.ch(),
        sender: this.senderId(),
      });
  }

  // ---------- version history ----------
  askActive(v: TplVersion) {
    this.histErr.set('');
    this.guard(() => {
      if (!v.used && this.usedCount() >= 25) {
        this.histErr.set(
          'This template has 25 used versions. Contact Gigaforce to remove older ones before making another version active.',
        );
        return;
      }
      this.pop.set({ kind: 'active', v });
    });
  }
  activeMsg(v: TplVersion) {
    const cur = this.history().find((x) => x.status === 'Active');
    return `Make version ${v.n} active? New requests will use it.${cur ? ` Version ${cur.n} will become inactive.` : ''}${this.kind() ? '' : ''} Messages already sent won’t change.`;
  }
  doActive() {
    const p = this.pop();
    if (p?.kind !== 'active') return;
    const k = this.key();
    this.store.mut((s) => {
      const t = s.setup.templates.find((x) => x.key === k)!,
        prev = t.versions.find((v) => v.status === 'Active');
      t.versions.forEach((v) => {
        if (v.status === 'Active') v.status = 'Inactive';
      });
      const v = t.versions.find((x) => x.n === p.v.n)!;
      v.status = 'Active';
      v.used = true;
      s.audit.unshift({
        at: dmy(todayIso()),
        by: this.auth.name(),
        text: `Made ${k} version ${v.n} active${prev ? ` (replacing version ${prev.n})` : ''}`,
      });
    });
    this.pop.set(null);
    this.flash.show(`Version ${p.v.n} is now active.`);
  }
  askDelete(v: TplVersion) {
    this.histErr.set('');
    this.guard(() => this.pop.set({ kind: 'delete', v }));
  }
  doDelete() {
    const p = this.pop();
    if (p?.kind !== 'delete') return;
    const k = this.key();
    this.store.mut((s) => {
      const t = s.setup.templates.find((x) => x.key === k)!;
      t.nextN ??= t.versions.reduce((m, v) => Math.max(m, v.n), 0) + 1;
      t.versions = t.versions.filter((v) => v.n !== p.v.n);
      s.audit.unshift({ at: dmy(todayIso()), by: this.auth.name(), text: `Deleted ${k} version ${p.v.n}` });
    });
    this.pop.set(null);
    this.flash.show(`Version ${p.v.n} deleted.`);
  }
  readonly discardMsg = DISCARD_MSG;
}
