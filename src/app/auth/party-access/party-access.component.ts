import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Store } from '../../core/store';

/** Party entry: parties normally arrive via the secure link in their SMS or email. This page lets the demo open those links. */
@Component({
  selector: 'sc-party-access',
  imports: [FormsModule, RouterLink],
  templateUrl: './party-access.component.html',
  styleUrl: './party-access.component.scss',
})
export class PartyAccessComponent {
  private store = inject(Store);
  private router = inject(Router);
  code = '';
  err = '';
  readonly links = computed(() =>
    this.store
      .claims()
      .flatMap((c) =>
        c.parties
          .filter((p) => p.status !== 'Not initiated')
          .map((p) => ({
            token: p.token,
            label: `${c.file} · ${p.role} · ${p.name || p.rego}`,
            status: p.status,
          })),
      ),
  );
  open() {
    const t = this.code.trim().toLowerCase();
    if (!this.store.partyByToken(t)) {
      this.err = 'We couldn’t find that code. Check the link in your message.';
      return;
    }
    this.router.navigate(['/party', t]);
  }
}
