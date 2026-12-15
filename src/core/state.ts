// Application state types, built-in defaults and the empty model (PLAN §3.2, §3.5, §3.9).
import type { ClipboardPayload, PasteSession } from '../clipboard/types';
import type { FaceKey, Model } from '../model/types';

export type ToolId = 'select' | 'drawBox';
export type Mode = { kind: 'idle' } | { kind: 'pastePreview'; session: PasteSession };
export type ModeKind = Mode['kind'];
export type DialogId = 'prefs' | 'shortcuts' | 'project';
export type SelectionItem =
  { kind: 'room'; roomId: string } | { kind: 'surface'; roomId: string; face: FaceKey };

export interface ProjectSettings {
  units: 'IP' | 'SI';
  /** Metres. */
  gridSize: number;
  snap: boolean;
}

export type Projection = 'perspective' | 'orthographic';

export interface UserPrefs extends ProjectSettings {
  /** The 3D view's projection (D61, D62). A preference, not part of the project file. */
  projection: Projection;
  /** Overrides only, gesture string form (§3.9). */
  gestures: Record<string, string[]>;
}

/** Only `model` is under undo. */
export interface ProjectState {
  model: Model;
  settings: ProjectSettings;
}

/**
 * The whole application state. It must be plain JSON-like data: no typed arrays, Map/Set or
 * class instances (this includes Model and PasteSession.state). The store deep-freezes every
 * state it publishes, and freezing a typed array with elements throws.
 */
export interface AppState {
  project: ProjectState;
  selection: SelectionItem[];
  tool: ToolId;
  mode: Mode;
  clipboard: ClipboardPayload | null;
  prefs: UserPrefs;
  dialog: DialogId | null;
}

/** 1 ft in metres. */
export const FOOT = 0.3048;

export const DEFAULT_SETTINGS: Readonly<ProjectSettings> = Object.freeze({
  units: 'IP',
  gridSize: FOOT,
  snap: true,
});

export function emptyModel(): Model {
  return {
    rooms: [],
    northAngle: 0,
    site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
  };
}

export function defaultPrefs(): UserPrefs {
  return { ...DEFAULT_SETTINGS, projection: 'perspective', gestures: {} };
}

/** Built-in initial state, used when there are no stored preferences. */
export function createInitialState(): AppState {
  return {
    project: { model: emptyModel(), settings: { ...DEFAULT_SETTINGS } },
    selection: [],
    tool: 'select',
    mode: { kind: 'idle' },
    clipboard: null,
    prefs: defaultPrefs(),
    dialog: null,
  };
}
