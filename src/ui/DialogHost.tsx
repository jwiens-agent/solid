import { useEffect, useRef } from 'react';
import { registry } from '../core/registry';
import type { DialogId } from '../core/state';
import { useAppState } from '../core/store';
import { PreferencesDialog } from './PreferencesDialog';
import { ProjectSettingsDialog } from './ProjectSettingsDialog';
import { ShortcutManager } from './shortcuts/ShortcutManager';
import styles from './DialogHost.module.css';

const TITLES: Record<DialogId, string> = {
  prefs: 'Preferences',
  shortcuts: 'Keyboard shortcuts',
  project: 'Project settings',
};

function close() {
  registry.run('dialog.close', undefined, 'dialog');
}

function Body({ id }: { id: DialogId }) {
  if (id === 'prefs') return <PreferencesDialog />;
  if (id === 'shortcuts') return <ShortcutManager />;
  return <ProjectSettingsDialog />;
}

function ModalDialog({ id }: { id: DialogId }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || el.open) return;
    // jsdom has no showModal; a browser always has.
    if (typeof el.showModal === 'function') el.showModal();
    else el.setAttribute('open', '');
  }, []);
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-label={TITLES[id]}
      data-testid={`dialog-${id}`}
      // Esc: the browser would close the element itself. The state decides instead.
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <h2 className={styles.title}>{TITLES[id]}</h2>
      <Body id={id} />
      <button type="button" onClick={close}>
        Close
      </button>
    </dialog>
  );
}

/** Renders the dialog named by `state.dialog` as a modal. Keys are paused meanwhile (D16). */
export function DialogHost() {
  const dialog = useAppState((s) => s.dialog);
  return (
    <div data-testid="dialog-host">
      {dialog !== null && <ModalDialog key={dialog} id={dialog} />}
    </div>
  );
}
