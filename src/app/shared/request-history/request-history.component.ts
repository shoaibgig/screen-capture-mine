import { Component, input, signal } from '@angular/core';
import { Party, SentMsg } from '../../core/models';

/** A party's request history: every message sent, newest first, with View message. */
@Component({
  selector: 'sc-request-history',
  template: `
    @if (!(party().history || []).length) {
      <p class="small muted none">No messages sent yet.</p>
    } @else {
      <table class="h">
        <thead><tr><th>Sent</th><th>Type</th><th>Channel</th><th>To</th><th>Result</th><th>Actions</th></tr></thead>
        <tbody>
          @for (m of party().history; track $index) {
            <tr>
              <td>{{ m.stamp }}</td>
              <td>{{ m.type }}{{ m.type === 'Reminder' && m.n ? ' ' + m.n : '' }}@if (m.editedBy) { <br /><span class="xs muted">Edited by {{ m.editedBy }}</span> }</td>
              <td>{{ m.channel }}</td>
              <td>{{ m.to }}</td>
              <td [class.err]="m.failed">{{ m.result }}</td>
              <td><button type="button" class="btn sm" (click)="view.set(m)">View message</button></td>
            </tr>
          }
        </tbody>
      </table>
    }
    @if (view(); as m) {
      <aside class="drawer side" aria-label="Message">
        <div class="card-header-bar">
          <h3 class="t">{{ m.channel }} message</h3>
          <button type="button" class="btn icon-btn" (click)="view.set(null)" aria-label="Close"><i class="bi bi-x-lg"></i></button>
        </div>
        <dl class="kv2">
          <dt>From</dt><dd>{{ m.from }}</dd>
          <dt>To</dt><dd>{{ m.to }}</dd>
          @if (m.subject) { <dt>Subject</dt><dd>{{ m.subject }}</dd> }
          @if (m.parts) { <dt>SMS</dt><dd>{{ m.parts }}</dd> }
          <dt>Sent</dt><dd>{{ m.stamp }}</dd>
          <dt>Template</dt><dd>Version {{ m.ver }}</dd>
          @if (m.editedBy) { <dt>Edited by</dt><dd>{{ m.editedBy }}</dd> }
          <dt>Result</dt><dd>{{ m.result }}</dd>
        </dl>
        <div class="msg">
          @for (part of m.body.split('{SecureLink}'); track $index; let last = $last) {
            {{ part }}@if (!last) { <span class="lock"><i class="bi bi-lock-fill"></i> Secure link</span> }
          }
        </div>
      </aside>
    }
  `,
  styles: [
    '.none { margin: 6px 0; } .h { width: 100%; font-size: 0.8125rem; border-collapse: collapse; } .h th, .h td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); }',
    '.side { width: min(40vw, 560px); min-width: 320px; } .t { font-size: 1rem; margin: 0; } .kv2 { display: grid; grid-template-columns: 80px 1fr; gap: 2px 10px; margin: 0; font-size: 0.85rem; } .kv2 dt { color: var(--muted); } .kv2 dd { margin: 0; }',
    '.msg { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.875rem; border-top: 1px solid var(--line); padding-top: 10px; } .lock { display: inline-flex; align-items: center; gap: 4px; background: var(--surface2); border: 1px solid var(--line); border-radius: 6px; padding: 0 8px; font-size: 0.8rem; }',
  ],
})
export class RequestHistoryComponent {
  readonly party = input.required<Party>();
  readonly view = signal<SentMsg | null>(null);
}
