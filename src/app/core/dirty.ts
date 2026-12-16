import { CanDeactivateFn } from '@angular/router';

/** A page that can have unsaved changes and asks before they're thrown away. */
export interface HasUnsaved {
  isDirty(): boolean;
  /** Shows the standard discard pop-up. Resolves true for "Discard changes", false for "Stay on page". */
  askLeave(): Promise<boolean>;
}
export const unsavedGuard: CanDeactivateFn<HasUnsaved> = (c) =>
  !c.isDirty() ? true : c.askLeave();
export const DISCARD_MSG = 'You have unsaved changes. If you leave now, they’ll be lost.';
