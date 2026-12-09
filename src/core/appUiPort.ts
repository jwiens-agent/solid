// The app's UiPort (PLAN T8): dialogs through the store, notices to a callback, focus by DOM.
// Lives in src/core because only core may write state (rule B).
import { createNullUiPort, setDialog } from './context';
import type { UiPort } from './command';

export interface AppUiPortOptions {
  notify(message: string): void;
  /** Default: focus the element with `data-field="<field>"`, after the next paint. */
  focusField?(field: string): void;
}

function focusByAttribute(field: string): void {
  const focus = () => {
    document.querySelector<HTMLElement>(`[data-field="${CSS.escape(field)}"]`)?.focus();
  };
  // A dialog opened in the same step has not rendered yet.
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(focus);
  else focus();
}

export function createAppUiPort(opts: AppUiPortOptions): UiPort {
  return {
    ...createNullUiPort(),
    notify: opts.notify,
    focusField: opts.focusField ?? focusByAttribute,
    openDialog: (id) => setDialog(id),
    closeDialog: () => setDialog(null),
  };
}
