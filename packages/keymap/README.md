# @solid/keymap

Keyboard shortcuts and mouse gesture bindings for web apps, in plain TypeScript. It has no runtime dependencies, uses no framework and works in any ESM project. It covers:

- shortcuts in three kinds (modifier, combo, single), parsed from and formatted to text;
- a binding table: defaults plus the user's overrides, with binding contexts and conflict detection;
- a matcher that turns key presses into "run this command" results, including multi-key combos;
- a DOM adapter that listens to `keydown`, skips text fields and IME input, and calls your handlers;
- a recorder for a "press the keys you want" field;
- JSON and `localStorage` persistence of the user's overrides;
- mouse gesture bindings (a button plus modifiers) with the same table, conflict and storage ideas.

## Install

The package is not published to npm yet. Install it from a tarball:

```sh
# in a clone of this repository
npm ci
npm run build -w @solid/keymap
npm pack -w @solid/keymap          # writes solid-keymap-0.0.0.tgz
# then, in your project
npm install <path>/solid-keymap-0.0.0.tgz
```

There is no `npm install github:...` route: npm cannot install a package that lives in a subfolder of a Git repository (this one is in `packages/keymap`).

Develop it with `npm run build -w @solid/keymap` (tsc to `dist/`, ESM plus `.d.ts`) and `npm test -w @solid/keymap`.

## Usage without a framework

About 20 lines: a table of default shortcuts, a matcher, and the DOM adapter.

```ts
import { BindingTable, attachKeymap, createMatcher, parseSequence } from '@solid/keymap';

const table = new BindingTable([
  { command: 'edit.undo', keys: parseSequence('Ctrl+Z') },
  { command: 'edit.delete', keys: parseSequence('Delete') },
  { command: 'view.front', keys: parseSequence('s r') }, // a combo: press s, then r
]);
const matcher = createMatcher(() => table.all());

const ran: string[] = [];
const detach = attachKeymap(document, matcher, {
  onRun: (result) => ran.push(result.command), // result.command is 'edit.undo', ...
  onPending: (result) => console.debug('waiting for more keys', result.candidates.length),
  onEnd: (result) => console.debug('combo ended:', result.reason),
});

document.body.dispatchEvent(
  new KeyboardEvent('keydown', { code: 'KeyZ', key: 'z', ctrlKey: true, bubbles: true }),
);
assert.deepEqual(ran, ['edit.undo']);
detach(); // removes the listener
```

(The examples in this file use Node's `assert`. Every `ts` block here is run by `test/readme.test.ts`.)

## The three kinds of shortcut

| Kind         | Rule                                                                      | Examples                                   |
| ------------ | ------------------------------------------------------------------------- | ------------------------------------------ |
| **modifier** | one chord: at least one of Ctrl, Alt, Shift, Meta, plus a letter or digit | `Ctrl+Z`, `Ctrl+Shift+z`                   |
| **combo**    | one or more chords, each an unmodified letter or digit                    | `b`, `s r`                                 |
| **single**   | one chord of a named key, with or without modifiers                       | `Delete`, `ArrowUp`, `Shift+ArrowUp`, `F2` |

Anything else is invalid: punctuation keys (they depend on the keyboard layout), a combo with a modifier in it, an empty shortcut, a lone modifier. Named keys are `ArrowUp/Down/Left/Right`, `Escape`, `Enter`, `Backspace`, `Delete`, `Tab`, `Space`, `Home`, `End`, `PageUp`, `PageDown`, `Insert` and `F1`-`F12`.

```ts
import { chordFromEvent, classify, formatSequence, parseSequence } from '@solid/keymap';

assert.equal(formatSequence(parseSequence('shift+ctrl+Z')), 'Ctrl+Shift+z'); // canonical text
assert.deepEqual(classify(parseSequence('s r')), { kind: 'combo' });
assert.deepEqual(classify(parseSequence('Ctrl+Z')), { kind: 'modifier' });
assert.deepEqual(classify(parseSequence('F2')), { kind: 'single' });
assert.throws(() => parseSequence('Ctrl+s r')); // a combo cannot contain a modifier
assert.equal(chordFromEvent({ code: 'ShiftLeft', key: 'Shift', shiftKey: true }), null); // bare modifier
```

### Combo mode (how the matcher reads keys)

1. With no combo pending, a bound modifier or single chord runs. An unmodified letter or digit starts combo mode. Anything else is ignored (`none`), so the browser keeps it.
2. After each combo key, the keys so far are compared with whole bindings only. Typing `s` never runs `s r` early. If they equal exactly one binding and nothing longer starts with them, it runs. If longer bindings start with them, it is `pending`. If nothing matches, it ends with `no-match` and nothing runs.
3. While pending: **Enter** runs the complete binding if there is one (otherwise `enter-no-match`). **Esc** cancels (and the Esc binding does not also run). **Backspace** removes the last key (`emptied` when none are left). Any other key that cannot extend a combo ends it with `no-match`. Bare modifier presses and auto-repeat are ignored.
4. There is no timeout. Arrow keys, Esc, Delete, Backspace, Enter, Tab, Space and F-keys never start a combo.

## Binding table, contexts and conflicts

`BindingTable` holds the defaults and the user's overrides. A command listed in the overrides uses exactly those sequences (`[]` means unbound). Every other command keeps its defaults, so commands added later still get theirs.

Every binding belongs to a **context**, `'global'` unless said otherwise. The matcher only looks at bindings whose context is active, and when two active contexts bind the same keys, the earlier (more specific) context wins. A modal feature makes its context active by putting it first in the list the matcher reads:

```ts
import {
  BindingTable,
  createMatcher,
  findConflicts,
  parseChord,
  parseSequence,
} from '@solid/keymap';

const table = new BindingTable(
  [
    { command: 'nudge.left', keys: parseSequence('ArrowLeft') },
    { command: 'paste.side.left', keys: parseSequence('ArrowLeft'), context: 'pastePreview' },
  ],
  undefined,
  // `contexts` (BindingTableOptions): a command's context, even if it has no default shortcut.
  { contexts: { 'paste.commit': 'pastePreview', 'paste.side.left': 'pastePreview' } },
);
// paste.commit has no default shortcut but belongs to the modal context. Binding it keeps that context:
table.set('paste.commit', [parseSequence('Enter')]);
assert.equal(table.all().find((b) => b.command === 'paste.commit')?.context, 'pastePreview');

let active = ['global'];
const matcher = createMatcher(() => table.all(), { contexts: () => active });
const left = parseChord('ArrowLeft');
assert.equal((matcher.feed(left) as { command: string }).command, 'nudge.left');
active = ['pastePreview', 'global']; // the preview is showing: its keys win
assert.equal((matcher.feed(left) as { command: string }).command, 'paste.side.left');

// One shortcut in several contexts is allowed. The same keys twice in ONE context is a conflict:
assert.deepEqual(findConflicts(table.all()), []);
table.set('nudge.right', [parseSequence('ArrowLeft')]); // same keys and context as nudge.left
assert.deepEqual(
  findConflicts(table.all()).map((c) => c.commands),
  [['nudge.left', 'nudge.right']],
);
```

The rules for `opts.contexts`: a command's context is `opts.contexts[id]`, else the context of its default bindings, else `'global'`. The constructor throws when a default binding's context differs from the map's entry for that command, and when a context is not a non-empty string. The context never changes after construction: `set`, `reset` and stored overrides all keep it.

`browserReserved(seq)` is true for shortcuts the browser keeps for itself (`Ctrl+W`, `Ctrl+T`, `Ctrl+N`, `Ctrl+Tab`, ...), which page script cannot cancel.

## DOM adapter

`attachKeymap(target, matcher, handlers, opts?)` listens to `keydown` and `focusin` on `target` (`document`, `window` or an element) and returns a function (`() => void`) that removes both listeners.

- IME composition events (`isComposing`, keyCode 229) are ignored.
- In an editable element (`input` that is not a button, checkbox, submit, reset, image, file or colour picker, so `range` and `radio` count as editable because they use the arrow keys; also `textarea`, `select`, `contenteditable`, `role="textbox"`) only a plain Esc is handled: it blurs the field, and nothing else runs. An event counts as editable when the element that has focus (`event.composedPath()[0]`), the host of a shadow root it passed through, or `event.target` is editable; ordinary light-DOM ancestors are not checked. So a field inside an open shadow root counts, and so does any element inside an open-shadow host with `role="textbox"`.
- When focus moves into an editable element (`focusin`), a pending combo is cancelled and `onEnd` gets `cancelled` once.
- Open shadow roots inside the attach target are observed once the adapter has seen an event from inside them (a `keydown` or `focusin`), because focus moves inside one root do not reach `target`. The adapter checks that a root is still inside `target` each time focus moves in it; a root that has left the target is dropped and does not cancel. Closed shadow roots cannot be observed, so a component with a closed root that holds editable fields must call `matcher.cancel()` itself.
- An element-scoped attach (a `target` that is an element) does not follow a host that is moved between nested shadow roots. After such a move, call the detach function and attach again.
- Iframes are not observed. Focus moves inside an iframe never reach the outer `target`. Attach inside the iframe's own window instead (for example `attachKeymap(iframe.contentWindow, matcher, handlers)`).
- `opts.enabled()` returning false (for example while a modal dialog is open) blocks everything. The adapter cancels a pending combo on the next `keydown` while disabled. A caller that turns shortcuts off should itself call `matcher.cancel()` and clear its own pending indicator; the adapter does not see the switch.
- Matched keys (`run`, `pending` and `end`) get `preventDefault()`. Keys the matcher does not claim (`none`) do not. So an unbound named key such as `ArrowLeft` is not prevented, but an unbound plain letter starts combo mode, ends `no-match`, and is prevented.

## Recorder

For a "press the shortcut you want" field. A first chord with a modifier, or a named key, completes at once. Letters and digits accumulate as a combo until Enter. Backspace removes the last key and an unmodified Esc cancels. After `done` or `cancelled` it ignores keys until `reset()`. A key it refuses sets `error` and leaves the state alone.

```ts
import { createRecorder, formatSequence, parseChord } from '@solid/keymap';

const rec = createRecorder();
assert.equal(rec.feed(parseChord('s')).status, 'recording');
rec.feed(parseChord('r'));
const done = rec.feed(parseChord('Enter'));
assert.equal(done.status, 'done');
assert.equal(formatSequence(done.keys), 's r');

rec.reset();
assert.equal(formatSequence(rec.feed(parseChord('Ctrl+Shift+z')).keys), 'Ctrl+Shift+z'); // at once
```

## Saving the user's overrides

`serializeOverrides` and `parseOverrides` read and write the JSON below. `createLocalStorageStore(key)` keeps it in `localStorage`. It never throws: missing, corrupt or old-version data, and a `localStorage` that throws or does not exist, fall back to "use the defaults" and `read()` says why.

```json
{
  "format": "keymap",
  "version": 1,
  "overrides": {
    "edit.undo": ["Ctrl+u"],
    "edit.redo": ["Ctrl+y", "Ctrl+Shift+z"],
    "view.front": []
  }
}
```

`overrides` maps a command id to its formatted shortcuts. `[]` means unbound. Only commands that differ from the defaults are listed. Contexts are not stored: they belong to the command.

```ts
import { BindingTable, createLocalStorageStore, parseSequence } from '@solid/keymap';

const defaults = [{ command: 'edit.undo', keys: parseSequence('Ctrl+Z') }];
const store = createLocalStorageStore('myapp.keymap');

const first = store.read(); // nothing saved yet
assert.equal(first.loaded, false);
assert.equal(first.reason, 'missing'); // or 'corrupt', 'format', 'version', 'invalid', 'unavailable'
const table = new BindingTable(defaults, first.overrides);

table.set('edit.undo', [parseSequence('Ctrl+U')]);
assert.deepEqual(store.save(table.overrides()), { ok: true }); // { ok: false, message } if storage fails

const again = new BindingTable(defaults, store.load() ?? {});
assert.deepEqual(again.overrides(), { 'edit.undo': ['Ctrl+u'] });
store.clear();
```

## Mouse gestures

A gesture binding is a drag button (`left`, `middle`, `right`) plus modifiers, written `Shift+Middle` (canonical order `Ctrl+Alt+Shift+Meta+Button`). `GestureTable` works like `BindingTable`, but the library does not know your gestures: you pass their ids, defaults and an `isReserved` rule (for example `plainButtons('left', 'right')`, so a plain left or right drag stays free for selection and menus). The same chord on two gestures is a conflict.

```ts
import { GestureTable, findGestureConflicts, parseGestureChord, plainButtons } from '@solid/keymap';

const gestures = new GestureTable({
  gestures: ['pan', 'orbit', 'zoom'],
  defaults: { pan: ['Middle'], orbit: ['Shift+Middle'], zoom: ['Ctrl+Middle'] },
  isReserved: plainButtons('left', 'right'),
});
assert.equal(gestures.gestureFor(parseGestureChord('shift+middle')), 'orbit');
assert.deepEqual(gestures.check('pan', parseGestureChord('Left')), {
  ok: false,
  reason: 'reserved',
});
gestures.set('orbit', [parseGestureChord('Alt+Left')]); // throws on a reserved chord or unknown gesture
assert.deepEqual(gestures.overrides(), { orbit: ['Alt+Left'] });
gestures.set('zoom', [parseGestureChord('Middle')]); // allowed, but pan has it too
assert.equal(findGestureConflicts(gestures.all()).length, 1);
```

`parseGestureChord` also accepts these modifier names, in any case: `Control` (Ctrl), `Option` and `Opt` (Alt), `Cmd`, `Command`, `Super` and `Win` (Meta). `formatGestureChord` always writes the canonical names. The buttons are `Left`, `Middle` and `Right`; a chord needs exactly one button, and it comes last.

A gesture chord never conflicts with a keyboard shortcut: they are different inputs. Gesture overrides are stored by the app, with `parseGestureOverrides` to validate them; this package's keyboard store holds keyboard bindings only.

The gesture table does not have to describe a drag. solid keeps four gestures in one table: `pan` (`Middle`), `orbit` (`Shift+Middle`), `zoom` (`Ctrl+Middle`) and `drawOnGround` (`Alt+Left`), which is a modifier the draw box tool reads on its first press, not a camera drag. The package knows nothing about that. The meaning of each id, and the rule that `drawOnGround` must use the left button with a modifier, belong to the app (`src/prefs/gestures.ts`).

## API reference

One heading per public export. Type names are shown in the signatures.

### `VERSION`

`const VERSION: string`. The package version.

### `NAMED_KEYS`

`const NAMED_KEYS: readonly NamedKey[]`. Every supported named key.

### `chordFromEvent`

`chordFromEvent(e: KeyboardEventLike): Chord | null`. Reads `code` for letters and digits (so Alt+s stays `s` on a Mac) and `key`/`code` for named keys. `null` for bare modifier presses and unsupported keys. A `Chord` is `{ key, ctrl, alt, shift, meta }`.

### `parseChord`

`parseChord(text: string): Chord`. One chord such as `Ctrl+Shift+z`. Case-insensitive; throws on invalid text.

### `formatChord`

`formatChord(c: Chord): string`. Canonical text, modifiers in the order Ctrl, Alt, Shift, Meta.

### `chordEquals`

`chordEquals(a: Chord, b: Chord): boolean`.

### `parseSequence`

`parseSequence(text: string): Sequence`. `Ctrl+Shift+Z`, `s r` or `Shift+ArrowUp`. Throws when the text or the shortcut is invalid.

### `formatSequence`

`formatSequence(seq: Sequence): string`. The inverse of `parseSequence`.

### `sequenceEquals`

`sequenceEquals(a: Sequence, b: Sequence): boolean`.

### `classify`

`classify(seq: Sequence): { kind: 'modifier' | 'combo' | 'single' } | { error: string }`.

### `BindingTable`

`new BindingTable(defaults: Binding[], overrides?: Overrides, opts?: BindingTableOptions)`. A `Binding` is `{ command, keys, context? }`; `Overrides` is `Record<commandId, string[]>`.

- `opts.contexts`: `Readonly<Record<commandId, context>>`. The context of a command, so a command with no default shortcut still belongs to its modal context when it is bound, when stored overrides are loaded and when a keymap file is imported. A command's context is `opts.contexts[id]`, else the context of its defaults, else `'global'`. The constructor throws on a default whose context differs from the map, and on a context that is not a non-empty string.
- `all(): Binding[]`: every binding, as copies.
- `forCommand(id): Sequence[]`.
- `commandsFor(seq, context?): string[]`: the commands bound to `seq` in a context (default `'global'`).
- `set(commandId, seqs: Sequence[])`: replaces the command's bindings and keeps its context.
- `reset(commandId?)`: one command, or all.
- `overrides(): Overrides`: only what differs from the defaults.

### `createMatcher`

`createMatcher(getBindings: () => Binding[], opts?: { contexts?: () => string[] }): Matcher`. `getBindings` is read on every key. `contexts()` returns the active contexts, most specific first (default `['global']`). A `Matcher` has:

- `feed(chord: Chord | null, event?: { repeat?: boolean }): MatchResult`;
- `pending(): Pending | null` (a copy) and `cancel(): void`.

`MatchResult` is one of `{ type: 'run', command, keys }`, `{ type: 'pending', keys, candidates, complete }`, `{ type: 'end', reason: 'no-match' | 'cancelled' | 'enter-no-match' | 'emptied' }` and `{ type: 'none' }` (not a shortcut and no combo pending: let the browser have it).

### `findConflicts`

`findConflicts(bindings: Binding[]): Conflict[]`. `{ keys, context, commands }` for the same keys on different commands in the same context. A prefix (`s` and `s r`), one command bound twice, and the same keys in different contexts are not conflicts.

### `browserReserved`

`browserReserved(seq: Sequence): boolean`.

### `attachKeymap`

`attachKeymap(target, matcher, handlers, opts?): () => void`.

- `target`: anything with `addEventListener` and `removeEventListener` for both `keydown` and `focusin`.
- `handlers`: `onRun(result, event)`, and optional `onPending(result, event)` and `onEnd(result, event?)`.
- `opts.isEditable(target)`: replaces `defaultIsEditable`. `opts.enabled()`: false switches everything off.
- Returns the detach function (safe to call twice).

### `defaultIsEditable`

`defaultIsEditable(target: unknown): boolean`. The editable test the adapter uses by default.

### `createRecorder`

`createRecorder(): Recorder`. `feed(chord | null): RecorderState`, `keys(): Sequence`, `reset(): void`. `RecorderState` is `{ status: 'idle' | 'recording' | 'done' | 'cancelled', keys, error? }`.

### `serializeOverrides`

`serializeOverrides(overrides: Overrides): string`. The JSON above, with canonical shortcut text. Throws `KeymapFormatError` for invalid overrides.

### `parseOverrides`

`parseOverrides(json: string): Overrides`. Throws `KeymapFormatError` with a clear message for text that is not JSON, a wrong `format`, an unknown `version`, a non-string shortcut or an invalid shortcut (the message names the command).

### `KeymapFormatError`

`class KeymapFormatError extends Error`. `reason` is `'corrupt'` (not JSON), `'format'`, `'version'` or `'invalid'`.

### `createLocalStorageStore`

`createLocalStorageStore(key: string, opts?: { storage?: StorageLike }): OverridesStore`. `storage` defaults to `globalThis.localStorage`, looked up on each call.

- `load(): Overrides | null`: null when nothing usable is stored.
- `read(): { overrides, loaded, reason?, message? }`: `overrides` is `{}` unless `loaded`; `reason` is `'missing'`, `'unavailable'` (storage threw or does not exist), `'corrupt'`, `'format'`, `'version'` or `'invalid'`.
- `save(overrides): { ok: true } | { ok: false, message }`: never throws; invalid input is not stored.
- `clear(): { ok: true } | { ok: false, message }`.

### `parseGestureChord`

`parseGestureChord(text: string): GestureChord`. `Shift+Middle`, case-insensitive; throws on invalid text.

### `formatGestureChord`

`formatGestureChord(c: GestureChord): string`. Canonical `Ctrl+Alt+Shift+Meta+Left|Middle|Right`.

### `gestureChordFromEvent`

`gestureChordFromEvent(e: MouseEventLike): GestureChord | null`. Button 0 is left, 1 middle, 2 right; the back and forward buttons give `null`.

### `plainButtons`

`plainButtons(...buttons: MouseButton[]): (c: GestureChord) => boolean`. True for those buttons with no modifier; use it as `isReserved`.

### `GestureTable`

`new GestureTable({ gestures, defaults, overrides?, isReserved? })`. `all()`, `forGesture(id)`, `gestureFor(chord)`, `check(id, chord)` (`{ ok: true }` or `{ ok: false, reason: 'reserved' | 'unknown-gesture' }`), `set(id, chords)` (throws on a reserved chord or an unknown gesture), `reset(id?)`, `overrides()`.

### `findGestureConflicts`

`findGestureConflicts(bindings: GestureBinding[]): { chord, gestures }[]`. Chords bound to two or more gestures.

### `parseGestureOverrides`

`parseGestureOverrides(value: unknown, gestures: string[]): GestureOverrides`. Validates stored overrides and returns a fresh object with canonical text; throws with a clear message.
