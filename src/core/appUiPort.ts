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

/** The chooser that is open now, so a newer one can replace it. */
let pending: { input: HTMLInputElement; resolve(file: File | null): void } | null = null;

/**
 * Opens the browser's file chooser. Resolves with the chosen file. A cancelled chooser does not
 * resolve at once: Firefox sends `cancel` when a test driver takes over the chooser, and then
 * still delivers the file. The promise resolves null when a newer chooser replaces this one.
 */
function pickFile(accept?: string): Promise<File | null> {
  if (pending) {
    pending.input.remove();
    pending.resolve(null);
    pending = null;
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (accept) input.accept = accept;
    input.hidden = true;
    input.addEventListener('change', () => {
      const file = input.files?.[0] ?? null;
      if (!file) return; // an empty selection is a cancel
      input.remove();
      if (pending?.input === input) pending = null;
      resolve(file);
    });
    pending = { input, resolve };
    document.body.appendChild(input);
    input.click();
  });
}

/** Downloads text as a file through a Blob and an `<a download>` link (§3.8). */
function download(filename: string, contents: string, mime = 'text/plain'): void {
  const url = URL.createObjectURL(new Blob([contents], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function createAppUiPort(opts: AppUiPortOptions): UiPort {
  return {
    ...createNullUiPort(),
    notify: opts.notify,
    focusField: opts.focusField ?? focusByAttribute,
    openDialog: (id) => setDialog(id),
    closeDialog: () => setDialog(null),
    pickFile,
    download,
  };
}
