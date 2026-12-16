import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../../core/auth';
import { DISCARD_MSG } from '../../core/dirty';
import { Flash } from '../../core/flash';
import { Channel } from '../../core/models';
import { Store, list } from '../../core/store';
import { plainQuotes, smsInfo } from '../../core/util';
import { ConfirmComponent } from '../confirm/confirm.component';

interface Section {
  ch: Channel;
  to: string;
  from: string;
  subject: string;
  body: string;
  orig: { subject: string; body: string };
  editing: boolean;
  err: string;
}
const TOKEN = '{SecureLink}';

/** Send pop-up: how the request will be sent, to whom, from whom, and the filled-in message. */
@Component({
  selector: 'sc-send-dialog',
  imports: [FormsModule, ConfirmComponent],
  templateUrl: './send-dialog.component.html',
  styleUrl: './send-dialog.component.scss',
})
export class SendDialogComponent {
  readonly claimId = input.required<string>();
  readonly idx = input.required<number>();
  /** True for Send again. */
  readonly again = input(false);
  readonly closed = output<void>();
  private store = inject(Store);
  private auth = inject(Auth);
  private flash = inject(Flash);
  readonly canEdit = computed(() => this.auth.can('Edit message before sending'));
  readonly discard = signal(false);
  readonly discardMsg = DISCARD_MSG;
  readonly sections = signal<Section[]>([]);
  readonly notes = signal<string[]>([]);
  private snap = '';
  private claim = () => this.store.claim(this.claimId())!;
  private party = () => this.claim().parties[this.idx()];

  ngOnInit() {
    const c = this.claim(),
      p = this.party(),
      set = this.store.setup(),
      avail = this.store.availChannels(p),
      use = set.behaviour === 'first' ? avail.slice(0, 1) : avail;
    this.sections.set(
      use.map((ch) => {
        const d = this.store.draft(c, p, ch)!;
        return {
          ch,
          to: d.to,
          from: d.from,
          subject: d.subject || '',
          body: d.body,
          orig: { subject: d.subject || '', body: d.body },
          editing: false,
          err: '',
        };
      }),
    );
    if (set.behaviour === 'all') {
      const rk = this.store.recipKey(p);
      const n: string[] = [];
      for (const ch of set.order[rk as 'Insured']) {
        if (!set.enabled[rk + '|' + ch] || use.includes(ch)) continue;
        if (ch === 'SMS' && !p.mobile) n.push("SMS won't be sent: this party has no mobile.");
        if (ch === 'Email' && !p.email) n.push("Email won't be sent: this party has no email.");
      }
      this.notes.set(n);
    }
    this.snap = this.key();
  }
  /** Identifies what the pop-up was built from, so a change after opening is caught on Send. */
  private key() {
    const c = this.claim(),
      p = this.party(),
      st = this.store.s();
    return JSON.stringify([
      c.adj,
      p.email,
      p.mobile,
      this.store.availChannels(p, '', st),
      st.setup.behaviour,
      this.store.availChannels(p).map((ch) => this.store.activeTpl(this.store.recipKey(p) + '|' + ch)?.n),
    ]);
  }
  title() {
    return this.again() ? 'Send again' : 'Send request';
  }
  parts(b: string) {
    return b.split(TOKEN);
  }
  sms(s: Section) {
    return smsInfo(s.body);
  }
  edited() {
    return this.sections().filter((s) => s.editing || s.body !== s.orig.body || s.subject !== s.orig.subject);
  }
  changed(s: Section) {
    return s.body !== s.orig.body || s.subject !== s.orig.subject;
  }
  editedNote() {
    const e = this.sections().filter((s) => this.changed(s));
    return this.store.setup().behaviour === 'all' && e.length
      ? `${list(e.map((s) => s.ch))} edited. All channels will be sent together.`
      : '';
  }
  isDirty() {
    return this.sections().some((s) => this.changed(s));
  }
  edit(s: Section) {
    s.editing = true;
    this.sections.update((a) => [...a]);
  }
  reset(s: Section) {
    s.body = s.orig.body;
    s.subject = s.orig.subject;
    s.editing = false;
    s.err = '';
    this.sections.update((a) => [...a]);
  }
  onBody(s: Section, v: string, ta: HTMLTextAreaElement) {
    let t = s.ch === 'SMS' ? plainQuotes(v) : v;
    // The secure link is a locked block: it can't be deleted or changed, only moved.
    if (t.split(TOKEN).length !== 2) {
      ta.value = s.body;
      return;
    }
    if (s.ch === 'SMS') {
      const lim = smsInfo(t).limit;
      if ([...t].length > lim) t = [...t].slice(0, lim).join('');
    } else if (t.length > 5000) t = t.slice(0, 5000);
    s.body = t;
    ta.value = t;
    this.sections.update((a) => [...a]);
  }
  cancel() {
    if (this.isDirty()) this.discard.set(true);
    else this.closed.emit();
  }
  send() {
    const secs = this.sections();
    let bad = false;
    secs.forEach((s) => {
      s.err = s.ch === 'Email' && !s.subject.trim() ? 'Enter a subject.' : '';
      bad ||= !!s.err;
    });
    this.sections.set([...secs]);
    if (bad) return;
    if (this.key() !== this.snap) {
      this.flash.show("The request wasn't sent because something changed. Check the details and try again.", 'err');
      this.closed.emit();
      return;
    }
    const edits: Partial<Record<Channel, { subject?: string; body: string }>> = {};
    secs.filter((s) => this.changed(s)).forEach((s) => (edits[s.ch] = { subject: s.ch === 'Email' ? s.subject : undefined, body: s.body }));
    const r = this.store.send(this.claimId(), this.idx(), { edits, by: this.auth.name() });
    if (r.err) {
      this.flash.show(
        r.err === 'Allocate an adjuster before sending requests.' ? r.err : "The request wasn't sent because something changed. Check the details and try again.",
        'err',
      );
    } else if (r.channels.length) {
      this.flash.show(`Request sent${this.again() ? ' again' : ''} by ${list(r.channels)}.`);
    }
    this.closed.emit();
  }
}
