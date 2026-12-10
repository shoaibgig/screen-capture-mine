import { Directive, ElementRef, HostListener, inject } from '@angular/core';
import { NgControl } from '@angular/forms';
import { stripPhone } from '../core/util';

/** Phone fields: letters and symbols are dropped as the user types or pastes. */
@Directive({ selector: 'input[scPhone]' })
export class PhoneInputDirective {
  private el = inject<ElementRef<HTMLInputElement>>(ElementRef);
  private ctl = inject(NgControl, { self: true, optional: true });

  @HostListener('input')
  onInput() {
    const input = this.el.nativeElement;
    const clean = stripPhone(input.value);
    if (clean === input.value) return;
    const at = (input.selectionStart ?? clean.length) - (input.value.length - clean.length);
    input.value = clean;
    input.setSelectionRange(Math.max(0, at), Math.max(0, at));
    this.ctl?.control?.setValue(clean);
  }
}
