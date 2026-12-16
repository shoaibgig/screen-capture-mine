import { Injectable, computed, effect, signal } from '@angular/core';
import {
  Channel,
  ChangeRequest,
  Claim,
  CrOutcome,
  Party,
  SentMsg,
  Statement,
  Template,
  TplVersion,
} from './models';
import {
  SEED_GROUPS,
  SEED_LOV,
  SEED_MAILS,
  SEED_NOTICES,
  SEED_ORGS,
  SEED_SETUP,
  SEED_USERS,
  seedClaims,
  seedDiaries,
  verFolder,
} from './seed';
import { State } from './store-state';
import { addDays, dmy, nowStamp, smsInfo, todayIso } from './util';
/** "a", "a and b", "a, b and c" */
export const list = (a: string[]) =>
  a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
export type { State };

const KEY = 'scenecapture-demo-v4';
const fresh = (): State => ({
  orgs: structuredClone(SEED_ORGS),
  audit: [],
  mails: structuredClone(SEED_MAILS),
  resets: [],
  claims: seedClaims(),
  diaries: seedDiaries(),
  lov: structuredClone(SEED_LOV),
  groups: structuredClone(SEED_GROUPS),
  users: structuredClone(SEED_USERS),
  setup: structuredClone(SEED_SETUP),
  notices: structuredClone(SEED_NOTICES),
  seq: 232,
  notifyPrefs: { received: true, failed: true, help: true, unanswered: true, daily: false },
});
export const CHANNELS: Channel[] = ['SMS', 'Email'];
/** A secure link works for 72 hours from the last message sent to the party. */
export const LINK_MS = 72 * 3600e3;

/** Single in-memory store for the demo, persisted to localStorage so the party portal and staff app share data across tabs. */
@Injectable({ providedIn: 'root' })
export class Store {
  /** The saved state. `s` is this state seen with the setup of the organisation in `scope`. */
  private readonly raw = signal<State>(this.load());
  /** The organisation whose SceneCapture setup is read and written. Empty uses the default setup. */
  readonly scope = signal('');
  readonly s = computed<State>(() => {
    const r = this.raw(),
      o = this.scope();
    return o && r.setups?.[o] ? { ...r, setup: r.setups[o] } : r;
  });
  readonly claims = computed(() => this.s().claims);
  readonly diaries = computed(() => this.s().diaries);
  readonly lov = computed(() => this.s().lov);
  readonly groups = computed(() => this.s().groups);
  readonly users = computed(() => this.s().users);
  readonly orgs = computed(() => this.s().orgs);
  readonly mails = computed(() => this.s().mails);
  readonly setup = computed(() => this.s().setup);
  readonly notices = computed(() => this.s().notices);

  constructor() {
    effect(() => this.save(this.raw()));
    window.addEventListener('storage', (e) => {
      if (e.key === KEY && e.newValue) this.raw.set(JSON.parse(e.newValue));
    });
  }
  private save(v: State) {
    try {
      localStorage.setItem(KEY, JSON.stringify(v));
    } catch {
      /* storage unavailable */
    }
  }
  private load(): State {
    try {
      const v = localStorage.getItem(KEY);
      if (v) return JSON.parse(v);
    } catch {
      /* ignore */
    }
    return fresh();
  }
  reset() {
    this.raw.set(fresh());
  }
  /** Mutate a deep copy and publish it (saved immediately so other tabs see it). */
  mut(fn: (st: State) => void) {
    const st = structuredClone(this.raw()),
      o = this.scope(),
      def = st.setup;
    if (o) {
      st.setups ??= {};
      st.setups[o] ??= structuredClone(def);
      st.setup = st.setups[o];
    }
    fn(st);
    if (o) {
      st.setups![o] = st.setup;
      st.setup = def;
    }
    this.raw.set(st);
    this.save(st);
  }

  claim(id: string) {
    return this.claims().find((c) => c.id === id);
  }
  lovOn(key: string) {
    return (this.lov().find((l) => l.key === key)?.values || [])
      .filter((v) => v.on)
      .map((v) => v.label);
  }
  groupsOn(t: 'ins' | 'tp') {
    return this.groups()
      [t].filter((g) => g.on)
      .map((g) => g.name);
  }
  brandsOf(t: 'ins' | 'tp', g: string) {
    return (this.groups()[t].find((x) => x.name === g)?.brands || [])
      .filter((b) => b.on)
      .map((b) => b.name);
  }
  /** Why a party link can't open the portal, or '' when it works. Also finds links that were replaced by a newer request. */
  linkState(token: string): {
    state: 'ok' | 'replaced' | 'expired' | 'received' | 'inactive' | 'invalid';
    ctx: { claim: Claim; party: Party; idx: number } | null;
  } {
    const ctx = this.partyByToken(token);
    if (!ctx) {
      for (const c of this.claims()) {
        const i = c.parties.findIndex((p) => p.oldTokens?.includes(token));
        if (i > -1) {
          const org = this.orgs().find((o) => o.id === c.orgId);
          return {
            state: org && !org.on ? 'inactive' : 'replaced',
            ctx: { claim: c, party: c.parties[i], idx: i },
          };
        }
      }
      return { state: 'invalid', ctx: null };
    }
    const org = this.orgs().find((o) => o.id === ctx.claim.orgId);
    if (org && !org.on) return { state: 'inactive', ctx: null };
    const p = ctx.party;
    if (p.status === 'Submitted' || p.status === 'Approved') return { state: 'received', ctx };
    if (p.status === 'Sent' && p.sentAt && Date.now() - p.sentAt > LINK_MS)
      return { state: 'expired', ctx };
    return { state: 'ok', ctx };
  }
  /** Records the first time a party opens their link. */
  recordOpen(token: string) {
    const x = this.partyByToken(token);
    if (!x || x.party.openedAt) return;
    this.mut((st) => {
      const c = st.claims.find((q) => q.id === x.claim.id)!;
      const p = c.parties[x.idx];
      p.openedAt = nowStamp();
      c.log.unshift(`${p.role} opened their link · ${p.openedAt}`);
    });
  }
  /** A new request replaces the party's old link. */
  private rotate(p: Party) {
    p.oldTokens = [...(p.oldTokens || []), p.token];
    p.token = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
    p.openedAt = undefined;
  }
  partyByToken(token: string): { claim: Claim; party: Party; idx: number } | null {
    for (const c of this.claims()) {
      const i = c.parties.findIndex((p) => p.token === token);
      if (i > -1) return { claim: c, party: c.parties[i], idx: i };
    }
    return null;
  }

  // ---------- templates ----------
  tpl(key: string, st = this.s()): Template | undefined {
    return st.setup.templates.find((t) => t.key === key);
  }
  activeTpl(key: string, st = this.s()): TplVersion | undefined {
    return this.tpl(key, st)?.versions.find((v) => v.status === 'Active');
  }

  // ---------- channels ----------
  recipKey(p: Party) {
    return p.role === 'Insured' ? 'Insured' : 'Third party';
  }
  chanStatus(p: Party, ch: Channel, prefix = '', st = this.s()): string {
    if (ch === 'Email' ? !p.email : !p.mobile)
      return ch === 'Email' ? 'No email on file' : 'No mobile on file';
    const t = this.tpl(prefix + this.recipKey(p) + '|' + ch, st);
    if (!t?.versions.some((v) => v.status === 'Active')) return 'No active template';
    return '';
  }
  ruleChannels(p: Party, prefix = '', st = this.s()): Channel[] {
    const rk = this.recipKey(p),
      ok = st.setup.order[rk as 'Insured'].filter(
        (ch) => st.setup.enabled[rk + '|' + ch] && !this.chanStatus(p, ch, prefix, st),
      );
    return st.setup.behaviour === 'first' ? ok.slice(0, 1) : ok;
  }
  /** Channels for the next message: the per-request override if set, otherwise the admin’s rule. */
  channels(p: Party, prefix = '', st = this.s()): Channel[] {
    return p.ov?.length
      ? p.ov.filter((ch) => !this.chanStatus(p, ch, prefix, st))
      : this.ruleChannels(p, prefix, st);
  }
  /** Fills the merge fields (the same 14 in every template). Fields with no value are left blank. */
  fill(text: string, c: Claim, p: Party, extra: Record<string, string> = {}) {
    const ins = c.parties[0],
      split = (n: string) => {
        const w = (n || '').trim().split(/\s+/);
        return { f: w[0] || '', l: w.slice(1).join(' ') };
      },
      pn = split(p.name),
      inn = split(ins?.name || ''),
      company = (n: string) => /\b(pty|ltd|limited|fleet|co)\b/i.test(n);
    const map: Record<string, string> = {
      PartyFirstName: company(p.name) ? p.name : pn.f,
      PartyLastName: company(p.name) ? '' : pn.l,
      PartyRego: p.rego,
      InsuredFirstName: company(ins?.name || '') ? ins?.name || '' : inn.f,
      InsuredLastName: company(ins?.name || '') ? '' : inn.l,
      InsuredRego: ins?.rego || c.rego,
      ClaimNumber: c.claim,
      LossDate: c.lossDate,
      LossLocation: [c.suburb, c.state, c.postcode].filter(Boolean).join(', '),
      BrandName: c.brand,
      AdjusterName: c.adj,
      AdjusterPhone: c.adjPhone,
      AdjusterEmail: c.adjEmail,
      SecureLink: `${location.origin}/p/${p.token}`,
      ...extra,
    };
    return (text || '').replace(/\{([A-Za-z]+)\}/g, (m, k) => map[k] ?? m);
  }

  // ---------- notifications & diaries ----------
  notify(st: State, text: string, claimId: string, kind: string) {
    if (st.notifyPrefs[kind] === false) return;
    st.notices.unshift({
      id: Date.now() + Math.random(),
      text,
      claimId,
      at: nowStamp(),
      read: false,
      kind,
    });
  }
  sysDiary(st: State, c: Claim, p: Party | null, key: string, due?: string) {
    const r = st.setup.diaryRules.find((x) => x.key === key);
    if (!r || !r.on) return;
    if (
      st.diaries.some(
        (d) => d.open && d.claimId === c.id && d.rule === key && d.party === (p ? p.role : '—'),
      )
    )
      return;
    st.diaries.push({
      id: Date.now() + Math.floor(Math.random() * 1000),
      claimId: c.id,
      title: r.title,
      due: due || addDays(r.days),
      type: 'System',
      source: `From ${r.kind}: ${r.ev.toLowerCase()}${p ? ' · ' + p.role : ''}`,
      party: p ? p.role : '—',
      owner: c.adj,
      note: '',
      open: true,
      hist: [],
      rule: key,
    });
  }
  closeSys(st: State, c: Claim, p: Party, keys: string[], why: string) {
    st.diaries.forEach((d) => {
      if (
        d.open &&
        d.type === 'System' &&
        d.claimId === c.id &&
        d.party === p.role &&
        d.rule &&
        keys.includes(d.rule)
      ) {
        d.open = false;
        d.outcome = 'Closed automatically: ' + why;
        d.by = 'System · ' + dmy(todayIso());
      }
    });
  }

  // ---------- sending ----------
  /** Channels that could carry a request: on, with contact details and an active template, in order. */
  availChannels(p: Party, prefix = '', st = this.s()): Channel[] {
    const rk = this.recipKey(p);
    return st.setup.order[rk as 'Insured'].filter(
      (ch) => st.setup.enabled[rk + '|' + ch] && !this.chanStatus(p, ch, prefix, st),
    );
  }
  /** Why no channel is available for a party, or '' when one is. */
  noChannelReason(p: Party, st = this.s()): string {
    if (!p.email && !p.mobile) return 'This party has no mobile or email.';
    const rk = this.recipKey(p);
    if (!st.setup.order[rk as 'Insured'].some((ch) => st.setup.enabled[rk + '|' + ch]))
      return 'All channels are off in Channel preference.';
    return this.availChannels(p, '', st).length ? '' : 'No active template for this party’s channels.';
  }
  /** Demo delivery check: addresses containing "bounce" and numbers ending 000000 can't be delivered. */
  private deliveryFailure(ch: Channel, p: Party, senderId: string): string {
    if (ch === 'Email') return /bounce/i.test(p.email) ? 'Email couldn’t be delivered.' : '';
    if (senderId.toUpperCase() === 'BLOCKED') return 'Sender ID not approved.';
    return p.mobile.replace(/\D/g, '').endsWith('000000') ? 'SMS couldn’t be delivered.' : '';
  }
  /** The message for one channel, filled in from the claim with the active template. */
  draft(c: Claim, p: Party, ch: Channel, prefix = '', st = this.s()) {
    const v = this.activeTpl(prefix + this.recipKey(p) + '|' + ch, st);
    if (!v) return null;
    return {
      channel: ch,
      to: ch === 'Email' ? p.email : p.mobile,
      from: ch === 'Email' ? `${c.brand} Claims (no-reply)` : v.senderId || 'SceneCapture',
      subject: ch === 'Email' ? this.fill(v.subject || '', c, p) : undefined,
      // The real link is never shown to staff: it stays a locked {SecureLink} block.
      body: this.fill(v.text, c, p, { SecureLink: '{SecureLink}' }),
      ver: v.n,
      senderId: v.senderId || '',
    };
  }
  /** Sends (or sends again) a request. Returns an error message or ''. */
  send(
    claimId: string,
    idx: number,
    o: { edits?: Partial<Record<Channel, { subject?: string; body: string }>>; by?: string } = {},
  ): { err: string; channels: Channel[] } {
    let err = '';
    let reached: Channel[] = [];
    this.mut((st) => {
      const c = st.claims.find((x) => x.id === claimId)!;
      const p = c.parties[idx];
      if (p.status === 'Submitted' || p.status === 'Approved') {
        err = 'This statement is already submitted.';
        return;
      }
      if (!c.adj) {
        err = 'Allocate an adjuster before sending requests.';
        return;
      }
      const avail = this.availChannels(p, '', st);
      if (!avail.length) {
        err = this.noChannelReason(p, st) || 'No channel available.';
        return;
      }
      const again = !!p.sentAt;
      if (again) this.rotate(p);
      const stamp = `${dmy(todayIso())} ${new Date().toTimeString().slice(0, 5)}`;
      const first = st.setup.behaviour === 'first';
      const tried: Channel[] = [],
        failed: Channel[] = [],
        entries: SentMsg[] = [];
      for (const ch of avail) {
        const d = this.draft(c, p, ch, '', st)!;
        const ed = o.edits?.[ch];
        const body = ed?.body ?? d.body;
        const reason = this.deliveryFailure(ch, p, d.senderId);
        tried.push(ch);
        entries.push({
          at: Date.now(),
          stamp,
          type: again ? 'Sent again' : 'Request',
          channel: ch,
          to: d.to,
          from: d.from,
          subject: ed?.subject ?? d.subject,
          body,
          parts: ch === 'SMS' ? smsInfo(body).parts : undefined,
          ver: d.ver,
          editedBy: ed ? o.by || 'Staff' : undefined,
          result: reason || 'Sent',
          failed: !!reason,
        });
        if (reason) failed.push(ch);
        else reached.push(ch);
        if (first && !reason) break;
      }
      p.history = [...entries.reverse(), ...(p.history || [])];
      p.lastSent = dmy(todayIso());
      p.sentAt = Date.now();
      p.reinit = false;
      p.cr = null;
      p.ov = null;
      if (reached.length) {
        p.status = 'Sent';
        p.err = '';
        p.mode = reached.join(' + ');
        this.closeSys(st, c, p, ['failed', 'submitted'], again ? 'request sent again' : 'request sent');
        this.sysDiary(st, c, p, 'sent');
      } else {
        p.status = 'Failed';
        p.mode = tried.join(' + ');
        p.err = `Couldn’t be delivered by ${list(tried)}.`;
        this.notify(st, `Request to ${p.role} on ${c.file} couldn’t be delivered`, c.id, 'failed');
        this.sysDiary(st, c, p, 'failed');
      }
      c.log.unshift(
        `${again ? 'Request sent again to' : 'Request sent to'} ${p.role} by ${reached.length ? list(reached) : 'no channel (failed)'} · ${nowStamp()}`,
      );
    });
    return { err, channels: reached };
  }
  /** Sends with the active templates and no edits (bulk send, Add contact). */
  initiate(claimId: string, idx: number): string {
    return this.send(claimId, idx).err;
  }
  /** Allocates (or reallocates) a claim to a user. */
  allocate(claimId: string, u: { first: string; last: string; email: string; phone: string }, by: string) {
    this.mut((st) => {
      const c = st.claims.find((x) => x.id === claimId)!;
      const was = c.adj;
      c.adj = `${u.first} ${u.last}`.trim();
      c.adjEmail = u.email;
      c.adjPhone = u.phone;
      c.updated = dmy(todayIso());
      c.updatedBy = by;
      c.log.unshift(`${was ? 'Reallocated' : 'Allocated'} to ${c.adj} by ${by} · ${nowStamp()}`);
      st.audit.unshift({ at: nowStamp(), by, text: `${was ? 'Reallocated' : 'Allocated'} claim ${c.file} to ${c.adj}` });
    });
  }
  /** Adds a missing mobile or email to a party. Doesn't send anything; the link stops working. */
  saveContact(claimId: string, idx: number, mobile: string, email: string) {
    this.mut((st) => {
      const c = st.claims.find((x) => x.id === claimId)!;
      const p = c.parties[idx];
      if (mobile) p.mobile = mobile;
      if (email) p.email = email;
      if (p.status === 'Failed' && p.err.includes('no mobile')) p.err = '';
      c.log.unshift(`Contact details added for ${p.role} · ${nowStamp()}`);
    });
  }

  // ---------- change requests ----------
  requestChanges(claimId: string, idx: number, cr: ChangeRequest, by: string): string {
    let err = '';
    this.mut((st) => {
      const c = st.claims.find((x) => x.id === claimId)!,
        p = c.parties[idx],
        chans = this.channels(p, 'CR|', st);
      if (!chans.length) {
        err = 'No usable channel for change request messages';
        return;
      }
      this.rotate(p);
      p.cr = cr;
      p.status = 'Sent';
      p.mode = chans.join(' + ');
      p.lastSent = nowStamp();
      p.sentAt = Date.now();
      p.reinit = false;
      c.log.unshift(
        `Changes requested from ${p.role} by ${by} (${cr.items.length} item${cr.items.length === 1 ? '' : 's'}) · ${nowStamp()}`,
      );
      this.closeSys(st, c, p, ['received', 'sent'], 'change requested');
      this.sysDiary(st, c, p, 'cr', cr.respondBy || undefined);
    });
    return err;
  }

  // ---------- party submission ----------
  submit(token: string, stmt: Statement) {
    this.mut((st) => {
      for (const c of st.claims) {
        const p = c.parties.find((x) => x.token === token);
        if (!p) continue;
        const n = p.versions.length + 1,
          prev = p.versions[n - 2];
        if (p.cr && !p.cr.done) {
          p.cr.done = true;
          p.cr.outcomes = outcomes(p.cr, prev, stmt);
          stmt.cr = structuredClone(p.cr);
        }
        stmt.n = n;
        p.versions.push(stmt);
        p.statement = stmt;
        p.status = 'Submitted';
        p.reinit = false;
        p.ov = null;
        c.updated = dmy(todayIso());
        const pf = c.files.find((f) => f.system)!.children!.find((f) => f.name === p.role)!;
        pf.children = [...(pf.children || []), verFolder(p, stmt, n)];
        c.log.unshift(
          `${p.role} submitted ${n > 1 ? 'Version ' + n : 'a statement'} · ${stmt.submittedAt}`,
        );
        this.notify(
          st,
          `${p.role} submitted ${n > 1 ? 'Version ' + n : 'a statement'} on ${c.file}`,
          c.id,
          'received',
        );
        this.closeSys(st, c, p, ['sent', 'unanswered', 'cr'], 'statement received');
        this.sysDiary(st, c, p, 'received');
      }
    });
  }
  approve(claimId: string, idx: number, by: string) {
    this.mut((st) => {
      const c = st.claims.find((x) => x.id === claimId)!;
      const p = c.parties[idx];
      p.status = 'Approved';
      c.log.unshift(`${p.role}’s Version ${p.versions.length} approved by ${by} · ${nowStamp()}`);
      this.closeSys(st, c, p, ['received'], 'statement approved');
    });
  }
}

/** Works out, for each requested item, whether the party changed it. */
function outcomes(cr: ChangeRequest, prev: Statement | undefined, next: Statement): CrOutcome[] {
  const j = (x: unknown) => JSON.stringify(x ?? '');
  return cr.items.map((it) => {
    let changed = false,
      detail = 'No change made';
    if (!prev) return { label: it.label, note: it.note, res: 'Addressed', detail: 'Submitted' };
    if (it.sec === 'scene') {
      const keys: (keyof Statement)[] = [
        'loc',
        'road',
        'cross',
        'control',
        'weather',
        'surface',
        'condition',
        'desc',
      ];
      const diff = keys.filter((k) => j(prev[k]) !== j(next[k]));
      changed = !!diff.length;
      if (changed) detail = `Updated: ${diff.join(', ')}`;
    } else if (it.sec.startsWith('veh')) {
      const i = +it.sec.slice(3),
        a = prev.vehicles[i],
        b = next.vehicles[i];
      changed = j(a) !== j(b);
      if (changed && a && b)
        detail =
          [
            a.lane !== b.lane ? `Lane: ${a.lane} → ${b.lane}` : '',
            a.dir !== b.dir ? `Direction: ${a.dir} → ${b.dir}` : '',
            a.action !== b.action ? `Action: ${a.action} → ${b.action}` : '',
            j(a.pins) !== j(b.pins) ? `Damage points: ${a.pins.length} → ${b.pins.length}` : '',
            a.kind !== b.kind ? `Type: ${a.kind} → ${b.kind}` : '',
          ]
            .filter(Boolean)
            .join(' · ') || 'Updated';
    } else if (it.sec === 'evidence') {
      if (next.cantProvide)
        return {
          label: it.label,
          note: it.note,
          res: 'Party couldn’t provide',
          detail: `“${next.cantProvide}”`,
        };
      const added = next.evidence.length - prev.evidence.length;
      changed = added > 0;
      if (changed) detail = `${added} file${added === 1 ? '' : 's'} added`;
    } else if (it.sec === 'summary') {
      changed = prev.summary !== next.summary;
      if (changed) detail = 'Summary updated';
    } else if (it.sec === 'diagram') {
      changed =
        prev.diagram !== next.diagram ||
        j(prev.drawing) !== j(next.drawing) ||
        prev.sketchName !== next.sketchName;
      if (changed) detail = `Diagram: ${next.diagram}`;
    } else if (it.sec === 'sign') {
      changed = true;
      detail = 'Signed again';
    } else {
      changed = true;
      detail = 'See the updated statement';
    }
    return { label: it.label, note: it.note, res: changed ? 'Addressed' : 'Not changed', detail };
  });
}
