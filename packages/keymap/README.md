# @solid/keymap

Framework-agnostic keyboard shortcuts and mouse gesture bindings. No runtime dependencies.

Implemented so far: the data layer (chords, sequences, binding table, contexts, conflicts). The matcher, DOM adapter, recorder, storage and gestures arrive in T4, T5 and T20 (see `docs/PLAN.md`).

```sh
npm run build -w @solid/keymap   # tsc to dist/ (ESM + .d.ts)
npm test -w @solid/keymap
```

## Chords and sequences

A `Chord` is `{ key, ctrl, alt, shift, meta }`. `key` is `a`-`z`, `0`-`9` or a named key (`ArrowUp`, `Escape`, `Enter`, `Backspace`, `Delete`, `Tab`, `Space`, `Home`, `End`, `PageUp`, `PageDown`, `Insert`, `F1`-`F12`). A `Sequence` is a list of chords.

```ts
import { chordFromEvent, parseSequence, formatSequence, classify } from '@solid/keymap';

chordFromEvent({ code: 'KeyS', key: 'ß', altKey: true }); // Alt+s. Letters and digits come from `code`
chordFromEvent({ code: 'ShiftLeft', key: 'Shift', shiftKey: true }); // null: bare modifier

const seq = parseSequence('shift+ctrl+Z'); // case-insensitive; throws on invalid text
formatSequence(seq); // 'Ctrl+Shift+z' (canonical: Ctrl+Alt+Shift+Meta+key)
classify(parseSequence('s r')); // { kind: 'combo' }
```

Kinds: `modifier` (one chord, a modifier plus a letter or digit, e.g. `Ctrl+Z`), `combo` (unmodified letters/digits, e.g. `s r`), `single` (one named key, with or without modifiers, e.g. `Shift+ArrowUp`). Anything else (punctuation, a modifier inside a combo, empty, Shift alone) is `{ error }` from `classify` and a thrown error from `parseSequence`.

`sequenceEquals(a, b)` compares two sequences.

## Binding table

```ts
import { BindingTable } from '@solid/keymap';

const table = new BindingTable(
  [
    { command: 'edit.undo', keys: parseSequence('Ctrl+Z') },
    { command: 'nudge.left', keys: parseSequence('ArrowLeft') },
    { command: 'paste.side.left', keys: parseSequence('ArrowLeft'), context: 'pastePreview' },
  ],
  savedOverrides, // optional: { 'edit.undo': ['Ctrl+u'] }; [] = unbound
);
table.set('edit.undo', [parseSequence('Ctrl+U')]); // replaces; the command's context is kept
table.overrides(); // only what differs from the defaults
table.reset('edit.undo'); // one command; table.reset() resets all
table.commandsFor(parseSequence('ArrowLeft'), 'global'); // ['nudge.left']
```

- A command's context comes from its defaults (`'global'` if none). `set` never changes it.
- A command that is not in the overrides keeps its defaults, so defaults added later still apply.
- Invalid sequences in saved overrides are ignored.

## Conflicts

`findConflicts(bindings)` returns `{ keys, context, commands }` for the same keys on different commands in the same context. A prefix (`s` and `s r`), one command bound twice, and the same keys in different contexts are not conflicts. `browserReserved(seq)` is true for shortcuts the browser keeps (`Ctrl+W`, `Ctrl+T`, `Ctrl+N`, `Ctrl+Tab`, ...).
