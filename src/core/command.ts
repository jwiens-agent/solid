// Command API types (PLAN §3.2).
import type { ClipboardPayload } from '../clipboard/types';
import type { Model } from '../model/types';
import type {
  AppState,
  DialogId,
  Mode,
  ModeKind,
  ProjectSettings,
  SelectionItem,
  ToolId,
  UserPrefs,
} from './state';

export type CommandSource = 'keyboard' | 'toolbar' | 'mouse' | 'inspector' | 'dialog' | 'test';
export type RunFailure = 'unknown' | 'disabled' | 'mode' | 'bad-args';
export interface RunResult {
  ran: boolean;
  reason?: RunFailure;
  /** Message of the parseArgs error, for 'bad-args'. */
  message?: string;
}
export interface RunEvent {
  id: string;
  args: unknown;
  source: CommandSource;
  ran: boolean;
  reason?: RunFailure;
  /** Message of the parseArgs error, for 'bad-args' (same as RunResult.message). */
  message?: string;
}

export interface GroundPoint {
  x: number;
  y: number;
}

/** Discrete view actions (orbit cube, views, frame selection). Implemented by T9/T10. */
export interface CameraPort {
  home(): void;
  zoomExtents(): void;
  frameSelection(): void;
  setView(view: 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right'): void;
}

/** What commands need from the UI. Later tasks implement it; the default does nothing. */
export interface UiPort {
  focusField(field: string): void;
  openDialog(id: DialogId): void;
  closeDialog(): void;
  pickFile(accept?: string): Promise<File | null>;
  download(filename: string, contents: string, mime?: string): void;
  notify(message: string): void;
  pointerGroundPoint(): GroundPoint | null;
  camera: CameraPort;
}

/**
 * What a command's run receives. Values passed to the write methods (models, selection arrays,
 * patches, clipboard payloads) are frozen in place: the store does not copy them, so the
 * caller's own object or array becomes read-only. State must be plain data (no typed arrays,
 * Map/Set or class instances); a write that cannot be frozen throws and changes nothing.
 */
export interface CommandContext {
  readonly state: AppState;
  /**
   * One undo step. A change that leaves the model identical adds none. The new state is frozen
   * before the step is recorded and before any listener runs.
   */
  transact(
    label: string,
    update: (m: Model) => Model,
    opts?: { selectionAfter?: SelectionItem[] },
  ): void;
  setSelection(items: SelectionItem[]): void;
  setTool(tool: ToolId): void;
  setMode(mode: Mode): void;
  /**
   * Writes the project AND the same keys in prefs (D24). Not an undo step. `prefsExtra` merges
   * other prefs into the same publication, so one write covers both.
   */
  setProjectSettings(
    patch: Partial<ProjectSettings>,
    prefsExtra?: { gestures?: UserPrefs['gestures']; projection?: UserPrefs['projection'] },
  ): void;
  /** Prefs only. Not an undo step. */
  setPrefs(patch: Partial<UserPrefs>): void;
  /** Copy and cut only. Not an undo step. */
  setClipboard(payload: ClipboardPayload): void;
  ui: UiPort;
}

export interface Command<A = unknown> {
  /** 'area.verb', e.g. 'edit.undo'. */
  id: string;
  name: string;
  description: string;
  category: string;
  /** Validates optional arguments; throws on bad input. */
  parseArgs?(raw: unknown): A;
  isEnabled(ctx: CommandContext, args?: A): boolean;
  run(ctx: CommandContext, args?: A): void | Promise<void>;
  /** Keymap string form, e.g. ['Ctrl+Z'], ['s r']. */
  defaultKeys?: string[];
  /** Keyboard context of its bindings; default 'global' (D22). */
  keyContext?: string;
  /** Modes in which it may run; default ['idle'] (D23). */
  modes?: ModeKind[];
  toolbar?: {
    group: string;
    order: number;
    icon?: string;
    /** Button text for the current state, instead of `icon` or the command name (D67). */
    label?(state: AppState): string;
    /** Whether a toggle-style button shows as pressed (`aria-pressed`) (D67). */
    pressed?(state: AppState): boolean;
  };
}

/** A registered command, with defaults filled in. */
export type RegisteredCommand<A = unknown> = Command<A> & {
  keyContext: string;
  modes: ModeKind[];
};
