// localStorage `solid.prefs.v1` (PLAN §3.11). Never throws. Never touches `solid.keymap.v1`.
import type { UserPrefs } from '../core/state';
import { parsePrefs, serializePrefs, type ParsedPrefs } from './schema';

export const PREFS_KEY = 'solid.prefs.v1';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function browserStorage(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null; // blocked storage can throw on access
  }
}

/** Reads and parses the stored preferences. Any failure gives the defaults and a message. */
export function loadPrefs(storage: KeyValueStore | null = browserStorage()): ParsedPrefs {
  if (!storage) {
    return {
      ...parsePrefs(null),
      problems: ['Preferences cannot be read (storage is unavailable); using the defaults.'],
    };
  }
  let text: string | null;
  try {
    text = storage.getItem(PREFS_KEY);
  } catch {
    return {
      ...parsePrefs(null),
      problems: ['Preferences cannot be read (storage failed); using the defaults.'],
    };
  }
  return parsePrefs(typeof text === 'string' ? text : null);
}

/** Reports all problems with one `notify` call. Does nothing when there are none. */
export function reportProblems(problems: readonly string[], notify: (message: string) => void) {
  if (problems.length === 0) return;
  try {
    notify(problems.join(' '));
  } catch {
    // reporting must not stop the app
  }
}

export interface SaverDeps {
  getPrefs(): UserPrefs;
  subscribe(listener: () => void): () => void;
  storage?: KeyValueStore | null;
  notify(message: string): void;
}

/**
 * Saves the preferences whenever they change. A write that fails is reported once, and the
 * app keeps running. Returns the unsubscribe function.
 */
export function startPrefsSaver(deps: SaverDeps): () => void {
  const storage = deps.storage === undefined ? browserStorage() : deps.storage;
  let last = serializePrefs(deps.getPrefs());
  let failureReported = false;
  return deps.subscribe(() => {
    const text = serializePrefs(deps.getPrefs());
    if (text === last) return;
    last = text;
    try {
      if (!storage) throw new Error('no storage');
      storage.setItem(PREFS_KEY, text);
    } catch {
      if (!failureReported) {
        failureReported = true;
        reportProblems(
          ['Preferences could not be saved (storage failed); they last until you reload.'],
          deps.notify,
        );
      }
    }
  });
}
