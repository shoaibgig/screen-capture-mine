import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Setup } from '../../core/models';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';
import { InfoTip } from '../../shared/info-tip/info-tip.component';
import { MsgEditorComponent } from './msg-editor/msg-editor.component';

@Component({
  selector: 'sc-sc-setup',
  imports: [FormsModule, InfoTip, MsgEditorComponent],
  templateUrl: './sc-setup.component.html',
  styleUrl: './sc-setup.component.scss',
})
export class ScSetupComponent {
  readonly store = inject(Store);
  private toast = inject(Toast);
  readonly recs = ['Insured', 'Third party'] as const;
  readonly fuKeys = ['ins', 'tp'] as const;
  mode: {
    order: Setup['order'];
    enabled: Record<string, boolean>;
    flagFail: boolean;
    behaviour: 'first' | 'all';
  } = structuredClone({
    order: this.store.setup().order,
    enabled: this.store.setup().enabled,
    flagFail: this.store.setup().flagFail,
    behaviour: this.store.setup().behaviour,
  });
  modeErr = '';
  fu = structuredClone(this.store.setup().followup);
  fuErr = '';
  rules = structuredClone(this.store.setup().diaryRules);
  mv(r: 'Insured' | 'Third party', i: number, d: number) {
    const o = this.mode.order[r];
    [o[i], o[i + d]] = [o[i + d], o[i]];
  }
  saveMode() {
    this.modeErr = this.recs.some(
      (r) => !this.mode.order[r].some((c) => this.mode.enabled[r + '|' + c]),
    )
      ? 'Keep at least one channel on for each party type.'
      : '';
    if (this.modeErr) return;
    this.store.mut((s) => {
      s.setup.order = this.mode.order;
      s.setup.enabled = this.mode.enabled;
      s.setup.flagFail = this.mode.flagFail;
      s.setup.behaviour = this.mode.behaviour;
    });
    this.toast.show('Mode preference saved.');
  }
  /** Live field errors for the follow-up settings. */
  daysErr(k: 'ins' | 'tp') {
    const f = this.fu[k];
    return f.freq === 'days' && !(Number.isInteger(+f.days) && +f.days >= 1 && +f.days <= 14)
      ? 'Enter a whole number of days from 1 to 14.'
      : '';
  }
  maxErr(k: 'ins' | 'tp') {
    const f = this.fu[k];
    return !(Number.isInteger(+f.max) && +f.max >= 1 && +f.max <= 10)
      ? 'Enter a whole number from 1 to 10.'
      : '';
  }
  saveFu() {
    const bad = this.fuKeys.find((k) => {
      const f = this.fu[k];
      return (
        f.on &&
        ((f.freq === 'days' && !(Number.isInteger(+f.days) && +f.days >= 1 && +f.days <= 14)) ||
          !(Number.isInteger(+f.max) && +f.max >= 1 && +f.max <= 10))
      );
    });
    this.fuErr = bad
      ? `${bad === 'ins' ? 'Insured' : 'Third party'}: days must be 1–14 and follow-ups 1–10.`
      : this.fu.quiet && this.fu.qFrom === this.fu.qTo
        ? 'Quiet hours need different start and end times.'
        : '';
    if (this.fuErr) return;
    this.store.mut((s) => (s.setup.followup = structuredClone(this.fu)));
    this.toast.show('Follow-up settings saved.');
  }
  toggleCR() {
    this.store.mut((s) => (s.setup.allowCR = !s.setup.allowCR));
    this.toast.show(
      this.store.setup().allowCR ? 'Change requests turned on.' : 'Change requests turned off.',
      'info',
    );
  }
  saveRules() {
    if (this.rules.some((r) => !(Number.isInteger(+r.days) && +r.days >= 1 && +r.days <= 30))) {
      this.toast.show('Days must be whole numbers from 1 to 30.', 'err');
      return;
    }
    this.store.mut((s) => (s.setup.diaryRules = structuredClone(this.rules)));
    this.toast.show('Diary rules saved.');
  }
}
