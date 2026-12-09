import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Store } from '../../core/store';

type LinkKind = 'ok' | 'replaced' | 'expired' | 'received' | 'inactive' | 'invalid';

@Component({
  selector: 'sc-party-layout',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './party-layout.component.html',
  styleUrl: './party-layout.component.scss',
})
export class PartyLayoutComponent implements OnInit {
  token = input.required<string>();
  private store = inject(Store);
  private router = inject(Router);
  /** The link's state is worked out when the page opens and on each navigation, so submitting a statement doesn't flash the "already submitted" page. */
  readonly kind = signal<LinkKind>('ok');
  readonly ctx = signal<ReturnType<Store['linkState']>['ctx']>(null);

  constructor() {
    const sub = this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.refresh());
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }
  ngOnInit() {
    this.refresh();
  }
  private refresh() {
    const s = this.store.linkState(this.token());
    const done = this.router.url.split('?')[0].endsWith('/done');
    this.kind.set(s.state === 'received' && done ? 'ok' : s.state);
    this.ctx.set(s.ctx);
    if (s.state !== 'invalid' && s.state !== 'inactive' && s.state !== 'replaced')
      this.store.recordOpen(this.token());
  }
  readonly brand = computed(() =>
    this.kind() === 'invalid' || this.kind() === 'inactive' ? '' : (this.ctx()?.claim.brand ?? ''),
  );
  /** DD/MM/YYYY the statement was submitted. */
  readonly submitted = computed(() => {
    const p = this.ctx()?.party;
    const s = p?.statement ?? p?.versions.slice(-1)[0];
    return (s?.submittedAt || '').split(' ')[0];
  });
}
