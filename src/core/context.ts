// Builds the CommandContext. Only a command's run receives one (rule B).
import type { ClipboardPayload } from '../clipboard/types';
import type { Model } from '../model/types';
import type { CommandContext, UiPort } from './command';
import * as history from './history';
import type { DialogId, Mode, ProjectSettings, SelectionItem, ToolId, UserPrefs } from './state';
import { commitState, emitStore, getState, replaceState } from './store';

const noop = () => {};

/** Default UI port: does nothing. Later tasks install the real one with installUiPort. */
export function createNullUiPort(): UiPort {
  return {
    focusField: noop,
    openDialog: noop,
    closeDialog: noop,
    pickFile: () => Promise.resolve(null),
    download: noop,
    notify: noop,
    pointerGroundPoint: () => null,
    camera: { home: noop, zoomExtents: noop, frameSelection: noop, setView: noop },
  };
}

let uiPort: UiPort = createNullUiPort();

export function installUiPort(port: UiPort): void {
  uiPort = port;
}

/** Deep structural equality for plain data (models are plain JSON-like data). */
export function sameData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(
    (k) =>
      Object.prototype.hasOwnProperty.call(b, k) &&
      sameData((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  );
}

const SETTING_KEYS: (keyof ProjectSettings)[] = ['units', 'gridSize', 'snap'];

export function createContext(): CommandContext {
  return {
    get state() {
      return getState();
    },
    transact(
      label: string,
      update: (m: Model) => Model,
      opts?: { selectionAfter?: SelectionItem[] },
    ) {
      const s = getState();
      const before = s.project.model;
      const after = update(before);
      if (sameData(before, after)) return; // nothing changed: no step
      const selectionAfter = opts?.selectionAfter ?? s.selection;
      // Freeze and publish first: the freeze can throw, and then no history step may exist.
      commitState({
        ...s,
        project: { ...s.project, model: after },
        selection: selectionAfter,
      });
      history.record({ label, before, after, selectionBefore: s.selection, selectionAfter });
      notifyAll();
    },
    setSelection(items: SelectionItem[]) {
      replaceState({ ...getState(), selection: items });
    },
    setTool(tool: ToolId) {
      replaceState({ ...getState(), tool });
    },
    setMode(mode: Mode) {
      replaceState({ ...getState(), mode });
    },
    setProjectSettings(
      patch: Partial<ProjectSettings>,
      prefsExtra?: { gestures?: UserPrefs['gestures']; projection?: UserPrefs['projection'] },
    ) {
      const s = getState();
      const only: Partial<ProjectSettings> = {};
      for (const k of SETTING_KEYS)
        if (patch[k] !== undefined) Object.assign(only, { [k]: patch[k] });
      replaceState({
        ...s,
        project: { ...s.project, settings: { ...s.project.settings, ...only } },
        prefs: {
          ...s.prefs,
          ...only,
          ...(prefsExtra?.gestures !== undefined ? { gestures: prefsExtra.gestures } : {}),
          ...(prefsExtra?.projection !== undefined ? { projection: prefsExtra.projection } : {}),
        },
      });
    },
    setPrefs(patch: Partial<UserPrefs>) {
      const s = getState();
      replaceState({ ...s, prefs: { ...s.prefs, ...patch } });
    },
    setClipboard(payload: ClipboardPayload) {
      replaceState({ ...getState(), clipboard: payload });
    },
    get ui() {
      return uiPort;
    },
  };
}

/** Store listeners, then history listeners, once everything is committed. */
function notifyAll(): void {
  try {
    emitStore();
  } finally {
    history.notify();
  }
}

/** Internal to src/core: the UI port opens and closes dialogs (D16). Not an undo step. */
export function setDialog(dialog: DialogId | null): void {
  replaceState({ ...getState(), dialog });
}

/** Internal to src/core: undo and redo restore the model and the selection. */
export function undo(): boolean {
  const step = history.stepUndo();
  if (!step) return false;
  const s = getState();
  commitState({
    ...s,
    project: { ...s.project, model: step.before },
    selection: step.selectionBefore,
  });
  notifyAll();
  return true;
}

export function redo(): boolean {
  const step = history.stepRedo();
  if (!step) return false;
  const s = getState();
  commitState({
    ...s,
    project: { ...s.project, model: step.after },
    selection: step.selectionAfter,
  });
  notifyAll();
  return true;
}
