import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Store } from '../../core/store';
import { dmy } from '../../core/util';
import { loadDraft, saveDraft } from '../party-draft';

@Component({
  selector: 'sc-party-landing',
  templateUrl: './party-landing.component.html',
  styleUrl: './party-landing.component.scss',
})
export class PartyLandingComponent implements OnInit {
  token = input.required<string>();
  private store = inject(Store);
  private router = inject(Router);
  dmy = dmy;
  readonly ctx = computed(() => this.store.partyByToken(this.token()));
  readonly consent = signal(false);
  readonly err = signal(false);
  readonly showNotice = signal(false);
  resumed = false;
  private draft() {
    const x = this.ctx()!;
    return loadDraft(
      this.token(),
      x.claim.lossDate,
      x.party.rego,
      x.claim.state,
      x.claim.suburb,
      x.claim.postcode,
      x.party.versions.slice(-1)[0] || null,
    );
  }
  ngOnInit() {
    if (!this.ctx()) return;
    const d = this.draft();
    this.consent.set(d.consent);
    this.resumed = d.consent && d.step > 1;
  }
  start(cr: boolean) {
    if (!cr && !this.consent()) {
      this.err.set(true);
      return;
    }
    const d = this.draft();
    d.consent = true;
    if (cr) {
      d.declare = false;
      d.signed = false;
    }
    saveDraft(this.token(), d);
    this.router.navigate(['/party', this.token(), 'form']);
  }
}
