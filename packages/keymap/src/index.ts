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
