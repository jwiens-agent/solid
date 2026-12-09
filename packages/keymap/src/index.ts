/** Version of the keymap package API. */
export const VERSION = '0.0.0';

export {
  NAMED_KEYS,
  chordEquals,
  chordFromEvent,
  formatChord,
  parseChord,
  type Chord,
  type KeyboardEventLike,
  type NamedKey,
} from './chord.js';
export {
  classify,
  formatSequence,
  parseSequence,
  sequenceEquals,
  type Kind,
  type Sequence,
} from './sequence.js';
export { BindingTable, type Binding, type BindingTableOptions, type Overrides } from './keymap.js';
export {
  createMatcher,
  type MatchResult,
  type Matcher,
  type MatcherOptions,
  type Pending,
} from './matcher.js';
export { browserReserved, findConflicts, type Conflict } from './conflicts.js';
export {
  GestureTable,
  findGestureConflicts,
  formatGestureChord,
  gestureChordFromEvent,
  parseGestureChord,
  parseGestureOverrides,
  plainButtons,
  type GestureBinding,
  type GestureCheck,
  type GestureChord,
  type GestureOverrides,
  type GestureTableOptions,
  type MouseButton,
  type MouseEventLike,
} from './gesture.js';
export {
  attachKeymap,
  defaultIsEditable,
  type AttachOptions,
  type ElementLike,
  type EndResult,
  type KeyEventLike,
  type KeyEventTarget,
  type KeymapHandlers,
  type PendingResult,
  type RunResult,
} from './dom.js';
export { createRecorder, type Recorder, type RecorderState } from './recorder.js';
export {
  KeymapFormatError,
  createLocalStorageStore,
  parseOverrides,
  serializeOverrides,
  type FormatProblem,
  type LoadReason,
  type LoadResult,
  type OverridesStore,
  type StorageLike,
  type StoreOptions,
  type WriteResult,
} from './storage.js';
