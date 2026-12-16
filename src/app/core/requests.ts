import { Injectable, inject } from '@angular/core';
import { Auth } from './auth';
import { Claim, Party } from './models';
import { LINK_MS, Store, list } from './store';
import { dmy } from './util';

export type ActionKind = 'send' | 'again' | 'add' | 'view' | 'none';
export interface RowAction {
  kind: ActionKind;
  label: string;
  disabled: boolean;
  tip: string;
}

/** Shared request rules for the claim's SceneCapture tab and the SceneCapture dashboard. */
@Injectable({ providedIn: 'root' })
export class Requests {
  private store = inject(Store);
  private auth = inject(Auth);

  chipCls(p: Party) {
    return (
      { 'Not sent': 's-ni', Sent: 's-in', Failed: 's-fl', Submitted: 's-rc', Approved: 's-co' } as Record<string, string>
    )[p.status];
  }
  /** Channel column: before sending, what the request will use; afterwards, what reached the party. */
  channel(p: Party): { text: string; reason: string } {
    if (p.status === 'Not sent') {
      const av = this.store.availChannels(p),
        use = this.store.setup().behaviour === 'first' ? av.slice(0, 1) : av;
      return use.length
        ? { text: list(use), reason: '' }
        : { text: 'None available', reason: this.store.noChannelReason(p) };
    }
    return { text: p.mode ? list(p.mode.split(' + ')) : '–', reason: '' };
  }
  noContact(p: Party) {
    return !p.email && !p.mobile;
  }
  /** What a party row offers (see the SceneCapture tab and dashboard story tables). */
  action(c: Claim, p: Party, dashboard = false): RowAction {
    const none: RowAction = { kind: 'none', label: '', disabled: false, tip: '' };
    const canSend = this.auth.can('Send request');
    const view: RowAction = { kind: 'view', label: 'View', disabled: false, tip: '' };
    if (!canSend) return dashboard ? view : none;
    if (p.status === 'Submitted' || p.status === 'Approved') return dashboard ? view : none;
    if (!c.adj)
      return {
        kind: p.status === 'Not sent' ? 'send' : 'again',
        label: p.status === 'Not sent' ? 'Send request' : 'Send again',
        disabled: true,
        tip: 'Allocate an adjuster before sending requests.',
      };
    if ((p.status === 'Not sent' || p.status === 'Failed') && this.noContact(p)) {
      const ok = this.auth.can('Edit claim');
      return {
        kind: 'add',
        label: 'Add contact',
        disabled: !ok,
        tip: ok ? '' : 'You need the Edit claim permission to add contact details.',
      };
    }
    if (p.status === 'Not sent') {
      const r = this.store.noChannelReason(p);
      return { kind: 'send', label: 'Send request', disabled: !!r, tip: r };
    }
    return { kind: 'again', label: 'Send again', disabled: false, tip: '' };
  }
  /** "Link expires DD/MM/YYYY" or "Link expired" under Last sent, only while a link is open. */
  linkNote(p: Party): string {
    if (p.status !== 'Sent' || !p.sentAt) return '';
    const end = p.sentAt + LINK_MS;
    return end < Date.now()
      ? 'Link expired'
      : 'Link expires ' + dmy(new Date(end).toISOString().slice(0, 10));
  }
  linkExpired(p: Party) {
    return this.linkNote(p) === 'Link expired';
  }
  partyLabel(c: Claim, p: Party) {
    return p.role;
  }
}
