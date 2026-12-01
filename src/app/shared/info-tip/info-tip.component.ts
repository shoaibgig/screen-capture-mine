import { Component, input } from '@angular/core';

/** Small "i" button that opens a tooltip with help text (works on click, hover and keyboard). */
@Component({
  selector: 'sc-info',
  template: `
    <details class="info" [class.r]="right()">
      <summary [attr.aria-label]="'About ' + label()"><i class="bi bi-info-circle"></i></summary>
      <div class="tip" role="note">{{ text() }}</div>
    </details>
  `,
  styles: `
    :host {
      display: inline-flex;
      vertical-align: middle;
      font-weight: 400;
    }
    details.info {
      position: relative;
    }
    summary {
      list-style: none;
      cursor: pointer;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--muted);
    }
    summary::-webkit-details-marker {
      display: none;
    }
    summary:hover,
    details[open] summary {
      background: var(--surface2);
      color: var(--text, inherit);
    }
    .tip {
      position: absolute;
      z-index: 25;
      top: 30px;
      left: 0;
      width: 300px;
      padding: 10px 12px;
      background: #17222d;
      color: #fff;
      border-radius: 6px;
      font-size: 0.8125rem;
      line-height: 1.45;
      font-weight: 400;
      text-align: left;
      white-space: normal;
      text-transform: none;
      letter-spacing: normal;
    }
    details.r .tip {
      left: auto;
      right: 0;
    }
  `,
})
export class InfoTip {
  readonly text = input.required<string>();
  readonly label = input('this section');
  readonly right = input(false);
}
