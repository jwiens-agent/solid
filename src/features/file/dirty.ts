// Dirty flag and the beforeunload guard (PLAN §3.8, T17).
// The project counts as changed when its model or settings differ from the state last saved,
// opened or created. Read-only here: only commands.ts changes state (rule B).
import type { ProjectState } from '../../core/state';
import { getState, subscribe } from '../../core/store';

let baseline: ProjectState | null = null;

function sameData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return (
    ka.length === kb.length &&
    ka.every(
      (k) =>
        Object.hasOwn(b, k) &&
        sameData((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
    )
  );
}

/** The project as last saved, opened or created becomes the clean state. */
export function markClean(project: ProjectState = getState().project): void {
  baseline = project;
}

/** True when the model or the settings differ from the clean state. */
export function isDirty(): boolean {
  const now = getState().project;
  if (baseline === null) baseline = now; // first look: nothing has changed yet
  return !sameData(now.model, baseline.model) || !sameData(now.settings, baseline.settings);
}

/**
 * Installs the guard: the first state the store publishes is the clean state (main.tsx starts
 * the store after the commands load), and leaving the page with changes asks the browser to warn.
 * Returns a function that removes both.
 */
export function installDirtyGuard(target: Window | undefined = globalThis.window): () => void {
  const unsubscribe = subscribe(() => {
    if (baseline === null) baseline = getState().project;
  });
  const onBeforeUnload = (e: BeforeUnloadEvent) => {
    if (!isDirty()) return;
    e.preventDefault();
    e.returnValue = ''; // some browsers need it
  };
  target?.addEventListener('beforeunload', onBeforeUnload);
  return () => {
    unsubscribe();
    target?.removeEventListener('beforeunload', onBeforeUnload);
  };
}

/** For tests: forget the clean state. */
export function resetDirty(): void {
  baseline = null;
}
