# solid: Plan for v1 Phase 1

**Status:** revision 1 (architect), for owner review
**Date:** 2026-12-08
**Inputs:** `SPEC.md` with Spec amendment 1 (`main` 172a57d), `README.md` (empty). There is no code yet.

This plan turns SPEC §4 and §5 into 22 tasks. T1 sets up the scaffold and CI. The command API (T2) and the `packages/keymap` package (T3–T5, T20) come next because everything else depends on them. Then the model, user preferences, the app shell, the canvas and navigation, rooms, selection, editing, the Inspector, the shortcut manager, save/open, copy and paste, a performance pass and the docs.

**Revision 1 (2026-12-08)** applies the owner's answers to Q1–Q7 (Spec amendment 1, PR #3). They are recorded in §11. What changed:

- **Mouse gestures (R4.4).** Pan, orbit and zoom are bound in user preferences, not in the shortcut manager. A new task, **T20**, adds a small gesture-binding model to `packages/keymap` (D21, §3.9). T9 uses it for the camera, and T10's dialog becomes the **Preferences** dialog with a gesture editor.
- **Paste (R5.10).** D12 is replaced by one paste pipeline with pluggable placement strategies, a versioned clipboard format and a modal paste preview (§3.10). Old T15 is split into **T15a** (clipboard format, pipeline, copy/cut/delete, paste in place) and **T15b** (paste at cursor and paste adjacent, with the preview). Preview keys are ordinary reassignable commands in a keyboard **context** (D22), which T3, T4, T8 and T16 support.
- **User preferences (R6.3).** A new task, **T21**, adds a preferences store (`solid.prefs.v1`, separate from `solid.keymap.v1`) holding units, grid size, snap and the gesture bindings (§3.11, D14, D24). It also takes over the grid and units commands. T17 starts new projects from the preferences.
- **SPEC renumbering.** Amendment 1 inserted R4.4, so the old R4.4 (orbit centre) is now R4.5 and the old R4.5 (50 rooms) is R4.6. Every reference below uses the new numbers.

---

## 1. Task overview

| # | Task | Depends on | Good parallel partner | Owner approval before merge |
| --- | --- | --- | --- | --- |
| T1 | Scaffold and CI | — | — | no |
| T2 | Command API: registry, app store, undo history, modes | T1 | T3 | no |
| T3 | keymap: chords, sequences, binding table, contexts, conflicts | T1 | T2 | no |
| T4 | keymap: combo matcher with active contexts | T3 | T6 | no |
| T20 | keymap: mouse gesture bindings | T4 | T6 or T7 | no |
| T5 | keymap: DOM adapter, recorder, storage, README and API docs | T20 | T7 or T21 | no |
| T6 | Model: rooms, faces, units, surface typing | T2 | T4 or T20 | no |
| T7 | Model: edit operations (push, shared walls, clamp, move, duplicate) | T6 | T20 or T5 | no |
| T21 | User preferences store, grid and units commands | T2, T20 | T5 | no |
| T8 | App shell and keyboard wiring | T2, T5, T21 | T9 | no |
| T9 | Canvas: renderer, grid, camera navigation with gesture bindings | T2, T21 | T8 | no |
| T10 | Orbit cube, view commands, Preferences dialog | T8, T9 | T16 | no |
| T11 | Draw box and room rendering | T7, T10 | T16 or T17 | no |
| T12 | Selection | T11 | T17 | no |
| T13 | Surface drag and nudge | T12 | T15a | no |
| T14 | Inspector | T13 | T15a or T15b | no |
| T15a | Clipboard format, paste pipeline, copy, cut, delete, paste in place | T12, T17 | T13 or T14 | no |
| T15b | Paste previews: paste at cursor and paste adjacent | T15a, T16 | T14 | no |
| T16 | Shortcut manager | T8 | T10, T11 | no |
| T17 | Save, Open, New | T6, T8, T21 | T11 or T12 | no |
| T18 | Responsiveness with 50 rooms | T13, T14, T15b, T17 | — | no |
| T19 | Docs, FLUID_INTERFACE.md, Phase 1 acceptance walk | T16, T18 | — | no |

The machine runs at most two cards at once. The "parallel partner" column lists pairs whose **Files** lists do not overlap. Any pair not listed there runs in sequence. The table is in schedule order: T20 and T21 are new in revision 1 and keep their numbers so that older references stay valid, and T15a/T15b replace the old T15.

One schedule that keeps two lanes busy:

```
lane 1: T1 ─ T2 ─ T6 ─ T7 ─ T21 ─ T9 ─ T10 ─ T11 ─ T12 ─ T13 ─ T14 ─ T18 ─ T19
lane 2:      T3 ─ T4 ─ T20 ─ T5 ─ T8 ─ T16 ─ T17 ─ T15a ─ T15b ┘
```

T15a waits for T12 from lane 1, so lane 2 idles for about one task there. That was already true of the old T15.

No task needs the owner's approval before merge. Nothing here migrates data, handles credentials, reaches the network at runtime, or deletes existing features. Revision 1 adds browser storage (`solid.prefs.v1`), but there is no released version and no stored data to migrate yet. The owner approves this plan, and later reads the T19 acceptance walk (§9).

---

## 2. What the architect checked before planning (2026-12-08)

I ran a throwaway probe in the team's sandbox: Linux arm64 container, Node 26, Playwright 1.65.2, Three.js 0.187, Firefox 159 and Chromium 159. The probe page renders 300 Three.js boxes, reads back a pixel and logs keyboard events.

| Check | Result |
| --- | --- |
| `npx playwright install firefox chromium` | Fails with `ENOSPC`: `/tmp` is a 512 MB tmpfs that is nearly full. It works with `TMPDIR=$HOME/pwtmp`. Browsers go to `$PLAYWRIGHT_BROWSERS_PATH` (`/opt/playwright`) |
| Chromium headless shell: WebGL | WebGL2 works (ANGLE on SwiftShader). The pixel reads back correctly. 0.3–0.4 ms per frame for 300 meshes |
| Firefox **headless**: WebGL | **No WebGL context** (`FEATURE_FAILURE_WEBGL_EXHAUSTED_DRIVERS`), even with `webgl.force-enabled` and with `libegl1` installed |
| Firefox **headed under Xvfb** (`xvfb-run -a`) | WebGL2 works (`llvmpipe`). The pixel reads back correctly. 3.6 ms per frame for 300 meshes. (I had installed `libegl1 libegl-mesa0` in the sandbox before this run; it may or may not be needed.) |
| Keyboard events in both browsers | `Alt+s`, `Shift+s`, `Ctrl+Shift+Z`, `Shift+ArrowUp`, `Alt+1`, Delete, Backspace, Esc and Enter all arrive with the expected `code` (`KeyS`, `KeyZ`, `Digit1`) and modifier flags. `key` changes with Shift (`Z`), and on macOS Option changes it too (Option+S gives `ß`), so letters and digits must be read from `code` (decision D6) |
| Google Chrome in the sandbox | Not available (arm64 Linux has no Chrome build). The sandbox tests Chromium; CI tests real Google Chrome, which `ubuntu-latest` has preinstalled (§3.7) |
| Current versions | vite 8.4, react 19.3, three 0.187, typescript 7.0, vitest 5.1, eslint 10.16, typescript-eslint 8.75, @playwright/test 1.65, jsdom 31, prettier 3.10. vite needs Node ≥ 20.19 or ≥ 22.12 |
| Mouse gestures (revision 1 probe, both browsers) | Playwright drags with the middle button (plain, Shift, Ctrl, Ctrl+Alt+Shift), the right button (plain, Alt) and the left button (Shift, Ctrl, Meta) all deliver `pointerdown`, 5 of 5 `pointermove`s with the button held, and `pointerup`, with the right `button` and modifier flags. Pointer capture keeps the drag. On Linux, `contextmenu` fires on the right **press**, and `preventDefault()` on it lets the right-button drag continue. `auxclick` follows every middle and right release. So e2e tests can drive every gesture binding with real `page.mouse` and `page.keyboard.down()` input |
| Paste preview keys (revision 1 probe) | `PageUp`, `PageDown`, `Tab`, `Shift+Tab`, `Enter` and `Space` arrive with `code` equal to the key name (`Space` has `key` `" "`). `preventDefault()` on Tab keeps focus where it is |

---

## 3. Architecture

### 3.1 Components and data flow

```
             keyboard                     mouse / toolbar / Inspector / dialogs
                 │                                        │
  packages/keymap (framework-agnostic, no deps)           │  gesture.ts: modifier+button → pan/orbit/zoom
   chord ─► matcher(active contexts) ─► {run, pending, end}│  (read by src/canvas/camera, set in Preferences)
                 │                                        │
  src/keyboard/dispatcher ──────────────► registry.run(id, args?, source) ◄──── tests
                                                │  (mode guard: §3.2)
                                   src/core: Command registry
                                                │ run(ctx, args)
                                                ▼
         CommandContext: transact() │ setSelection() │ setTool() │ setMode() │ setProjectSettings() │ setPrefs() │ ui port
                                                │
                              src/core/store (AppState, immutable) ── history (undo/redo of the model)
                                                │ subscribe
                   ┌────────────────────────────┼──────────────────────────┬─────────────────────┐
                   ▼                            ▼                          ▼                     ▼
        React panels (src/ui)   canvas scene sync + paste ghost (src/canvas)   status / combo panel   src/prefs → localStorage
```

- **packages/keymap** turns key events into matches, and mouse-button events into gesture ids (§3.9). It knows command and gesture ids only as strings. It never imports from the app (A11).
- **src/core** holds the command registry, the app store and the undo history. This is the only place that can change app state.
- **src/model** is pure TypeScript with no DOM and no Three.js: room geometry, surface typing, units, edit operations and the project file format. It has the most unit tests.
- **src/clipboard** is pure TypeScript too: the versioned clipboard format, the paste pipeline and its placement strategies (§3.10).
- **src/prefs** holds the user-preferences schema, its localStorage store and the app's gesture list and defaults (§3.11).
- **src/features/<area>/commands.ts** defines the commands for one area (edit, selection, room, surface, nudge, view, tool, file, keymap, prefs, clipboard, paste, units, grid). Vite's `import.meta.glob('../features/*/commands.ts', { eager: true })` registers them all, so no shared list file is edited by many tasks.
- **src/canvas** owns the Three.js renderer, the camera controller, the grid, the orbit cube, picking, the paste ghost and the mouse tools. It is written imperatively, without react-three-fiber (D4).
- **src/ui** holds the React panels: toolbar, status bar, combo panel, paste preview panel, Inspector, Preferences dialog and shortcut manager.

### 3.2 Command API (R2)

```ts
// src/core/command.ts
export interface Command<A = unknown> {
  id: string;              // 'area.verb', e.g. 'edit.undo', 'selection.selectRoom'
  name: string;            // 'Undo'
  description: string;     // one sentence, shown in the shortcut manager
  category: string;        // 'Edit', 'Selection', 'View', ... (grouping in toolbar and manager)
  parseArgs?(raw: unknown): A;          // validates optional arguments; throws on bad input
  isEnabled(ctx: CommandContext, args?: A): boolean;
  run(ctx: CommandContext, args?: A): void | Promise<void>;
  defaultKeys?: string[];  // keymap string form, e.g. ['Ctrl+Z'], ['s r']  (§3.3)
  keyContext?: string;     // keyboard context of its bindings; default 'global' (D22), e.g. 'pastePreview'
  modes?: ModeKind[];      // modes in which it may run; default ['idle'] (mode guard below)
  toolbar?: { group: string; order: number; icon?: string };
}

export interface CommandContext {
  readonly state: AppState;
  transact(label: string, update: (m: Model) => Model,
           opts?: { selectionAfter?: SelectionItem[] }): void;  // one undo step
  setSelection(items: SelectionItem[]): void;   // not an undo step
  setTool(tool: ToolId): void;
  setMode(mode: Mode): void;                    // enter or leave a modal mode, not an undo step
  setProjectSettings(patch: Partial<ProjectSettings>): void;  // units/grid/snap: writes the project AND
                                                              // the same keys in prefs (D24), not an undo step
  setPrefs(patch: Partial<UserPrefs>): void;    // prefs only (gesture bindings), not an undo step
  setClipboard(payload: ClipboardPayload): void; // copy/cut only, not an undo step (§3.10)
  ui: UiPort;   // focusField, openDialog, closeDialog, pickFile, download, notify,
                // pointerGroundPoint, camera (view commands)
}

// src/core/registry.ts
registry.register(cmd); registry.list(); registry.get(id);
registry.isEnabled(id, args?);
registry.run(id, args?, source: 'keyboard' | 'toolbar' | 'mouse' | 'inspector' | 'dialog' | 'test')
  → { ran: boolean; reason?: 'unknown' | 'disabled' | 'mode' | 'bad-args' };
registry.onRun(listener)   // { id, args, source, ran } for the status bar and tests
```

**State** (`src/core/state.ts`):

```ts
interface AppState {
  project: ProjectState;           // saved in the project file
  selection: SelectionItem[];
  tool: ToolId;                    // 'select' | 'drawBox'
  mode: Mode;                      // 'idle', or a modal preview (§3.10)
  clipboard: ClipboardPayload | null;   // internal clipboard (D13, §3.10)
  prefs: UserPrefs;                // per browser, localStorage solid.prefs.v1 (§3.11)
  dialog: DialogId | null;         // 'prefs' | 'shortcuts' | null
}
interface ProjectState { model: Model; settings: ProjectSettings }   // only `model` is under undo
interface ProjectSettings { units: 'IP' | 'SI'; gridSize: number; snap: boolean }
interface UserPrefs extends ProjectSettings {
  gestures: Record<string /* 'pan' | 'orbit' | 'zoom' */, string[]>;  // overrides only, gesture string form (§3.9)
}
type Mode = { kind: 'idle' } | { kind: 'pastePreview'; session: PasteSession };   // PasteSession: §3.10
type ModeKind = Mode['kind'];
type SelectionItem = { kind: 'room'; roomId: string } | { kind: 'surface'; roomId: string; face: FaceKey };
```

T2 writes all of these types. `PasteSession` and `ClipboardPayload` are declared, types only, in `src/clipboard/types.ts` by T2, so that `src/core` compiles before T15a exists. `store.ts` takes its initial state from `main.tsx` (`initStore(initial)`), so T21 can start the app from the stored preferences.

**Rules:**

- Every user action is a registered command. Toolbar buttons, menus, mouse tools, Inspector edits, dialog buttons, shortcuts and tests all call `registry.run`. Only a command's `run` receives a `CommandContext`, so only commands can change state. A lint rule enforces this (rule B, §4).
- **No-argument rule.** Every command can run with no arguments, because a shortcut has none. Without arguments a command acts on the current context (the selection, or the cursor on the grid), or it opens or focuses the UI that asks for the input. For example: `room.drawBox` starts the draw tool, `room.setHeight` focuses the Inspector's height field, `surface.push` pushes the selected surfaces out by one grid step, and `file.open` opens the file picker. With arguments (from a mouse tool, the Inspector or a test) it acts on them directly. So every command can be bound (R3.1).
- **Undo** (R2.3, R5.11): the model is immutable plain data. `transact` stores the `Model` before and after, plus the selection before and after. History holds at most 500 steps. A change that leaves the model identical adds no step. Undo restores the model and the selection. New and Open clear the history (R6.2). Units, grid size and snap are settings, not model changes, so they are not undo steps (D24).
- **One user action, one step:** a mouse drag shows a live preview that is not in the store (§3.6). Releasing the mouse runs one command, `surface.push { surface, distance }`. Each nudge is one command. Holding an arrow key repeats the command, and each repeat is one step. A paste is one step when it is placed, and a cancelled preview adds none (§3.10).
- **Not commands:** continuous camera gestures (pan, orbit, zoom by drag or wheel), hover highlight, the drag preview, the paste ghost following the cursor, the pending combo and typing inside a form field are transient feedback, not actions. Discrete view actions (orbit cube clicks, views, frame selection) are commands. Gesture bindings are edited in user preferences, not in the shortcut manager (SPEC R4.4, owner decision Q3).
- **Modes and the mode guard** (D23): `state.mode` is `idle` or a modal preview (only `pastePreview` in Phase 1). A command runs only in the modes listed in its `modes` (default `['idle']`). Otherwise `run` returns `ran: false, reason: 'mode'`, and the status bar says "Finish or cancel the paste first". View commands list every mode, so the user can still turn the view during a preview. The dispatcher also turns the mode into the keyboard's active context (D22), so a preview's keys win over global ones.
- **Disabled commands:** a matched shortcut is always consumed (`preventDefault`). If the command is disabled, nothing runs and the status bar says "<name> is not available now".

### 3.3 Keymap package (R3, A11)

Package `@solid/keymap` in `packages/keymap/`. Plain TypeScript, ESM, no runtime dependencies, its own `tsconfig.json`, Vitest tests and README. It is not published to npm in Phase 1 (owner decision Q7), but it stays publish-ready: no dependencies, a clean `exports` map, and the standalone check in CI (§3.7). Another project uses it with `npm pack` or a git dependency. Besides keyboard shortcuts it holds the small mouse gesture-binding module (§3.9, D21).

```ts
// Data
type NamedKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Escape' | 'Enter'
  | 'Backspace' | 'Delete' | 'Tab' | 'Space' | 'Home' | 'End' | 'PageUp' | 'PageDown'
  | 'Insert' | `F${1|2|3|4|5|6|7|8|9|10|11|12}`;
interface Chord { key: string /* 'a'–'z', '0'–'9' or a NamedKey */; ctrl: boolean; alt: boolean; shift: boolean; meta: boolean }
type Sequence = Chord[];
interface Binding { command: string; keys: Sequence; context?: string /* default 'global' */ }
type Kind = 'modifier' | 'combo' | 'single';

// chord.ts / sequence.ts (T3)
chordFromEvent(e: KeyboardEventLike): Chord | null;  // null for bare modifier presses and unsupported keys
classify(seq): { kind: Kind } | { error: string };
parseSequence('Ctrl+Shift+Z' | 's r' | 'Shift+ArrowUp'): Sequence;   // throws on invalid
formatSequence(seq): string;                                          // inverse of parse
sequenceEquals(a, b): boolean;

// keymap.ts (T3)
class BindingTable {
  constructor(defaults: Binding[], overrides?: Overrides);   // a command's context comes from its defaults
  all(): Binding[]; forCommand(id): Sequence[]; commandsFor(seq, context?): string[];
  set(commandId, seqs: Sequence[]): void;      // replaces that command's bindings, keeps its context
  reset(commandId?): void;                     // one command, or all
  overrides(): Overrides;                      // only what differs from the defaults
}
type Overrides = Record<string /* command id */, string[] /* formatted sequences; [] = unbound */>;
findConflicts(bindings: Binding[]): Conflict[];       // { keys, context, commands[] }: same keys, same context, different commands
browserReserved(seq): boolean;                         // Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab, ...

// matcher.ts (T4)
createMatcher(getBindings: () => Binding[], opts?: { contexts?: () => string[] }): Matcher;
//   contexts(): the active contexts, most specific first; default () => ['global'] (D22)
matcher.feed(chord): MatchResult;  matcher.pending(): Pending | null;  matcher.cancel(): void;
type MatchResult =
  | { type: 'run'; command: string; keys: Sequence }
  | { type: 'pending'; keys: Sequence; candidates: Binding[]; complete: Binding | null }
  | { type: 'end'; reason: 'no-match' | 'cancelled' | 'enter-no-match' | 'emptied' }
  | { type: 'none' };   // not a shortcut and no combo pending: let the browser have it

// dom.ts, recorder.ts, storage.ts (T5)
attachKeymap(target: EventTarget, matcher, handlers: { onRun, onPending, onEnd },
             opts?: { isEditable?(t: EventTarget | null): boolean; enabled?(): boolean }): () => void;
createRecorder(): { feed(chord): RecorderState; keys(): Sequence; reset(): void };
serializeOverrides(o): string;  parseOverrides(json): Overrides;   // {"format":"keymap","version":1,"overrides":{...}}
createLocalStorageStore(key: string): { load(): Overrides | null; save(o): void; clear(): void };

// gesture.ts (T20): see §3.9
```

**Shortcut kinds** (R3.2, R3.3):

- **modifier**: one chord with at least one of Ctrl, Alt, Shift or Meta plus a letter or digit. Example: `Ctrl+Z`. Meta (Cmd on a Mac) can be bound by the user, but no default uses it (owner decision Q1).
- **combo**: one or more chords, each an unmodified letter or digit. Example: `s r`, `b`.
- **single**: one chord of a named key, with or without modifiers. Examples: `Delete`, `ArrowUp`, `Shift+ArrowUp`, `F2`, `PageUp`.
- Anything else is invalid, for example punctuation keys or a combo with a modifier in it. Punctuation depends on the keyboard layout, so Phase 1 leaves it out.

**Contexts** (D22): every binding belongs to one context, `'global'` unless its command says otherwise (`keyContext`). The matcher only considers bindings whose context is active. When two active contexts bind the same keys, the more specific context (earlier in the list) wins. The app layers contexts: while a paste preview shows, the active list is `['pastePreview', 'global']`, so preview keys win, global keys still match, and the registry's mode guard (D23) decides whether a global command may run. (A user of the package can also make one context active alone to block everything else.) Conflicts are checked per context, so `ArrowLeft` can be `nudge.left` globally and `paste.side.left` in the paste preview.

**Matcher rules** (R3.3; T4's tests cover each line). "Bound" means bound in an active context (D22); bindings in inactive contexts are invisible to every rule below.

1. No combo pending:
   - a modifier or single chord that is bound → `run`;
   - an unmodified letter or digit → starts combo mode, then rule 2 applies to that first key;
   - anything else → `none`.
2. After each combo key:
   - the keys so far equal exactly one binding and no longer binding starts with them → `run`;
   - the keys are the start of longer bindings → `pending` (with `complete` set if the keys are also a whole binding);
   - the keys match nothing → `end: no-match`, and nothing runs.
   Matching is on whole bindings only: typing `s` never runs `s r` early (D7).
3. While pending:
   - **Enter** runs `complete` if there is one, otherwise `end: enter-no-match`;
   - **Esc** → `end: cancelled`, and the Esc binding does **not** also run;
   - **Backspace** removes the last key, and `end: emptied` if none are left;
   - any other key that cannot extend a combo (a named key, or any chord with a modifier) → `end: no-match`, and nothing runs;
   - bare modifier presses and auto-repeat (`event.repeat`) are ignored.
4. No timeout.
5. Arrow keys, Esc, Delete, Backspace, Enter, Tab, Space and F-keys never start a combo.

**DOM adapter** (R3.5): listens to `keydown` on the target and skips IME composition events. When focus is in an editable element (`input` other than buttons/checkboxes, `textarea`, `select`, `[contenteditable]`, `role="textbox"`), only Esc is handled: it blurs the field and nothing else runs. `enabled()` returns false while a modal dialog is open. Matched keys get `preventDefault()`.

**Recorder** (shortcut capture in the manager): a first chord with a modifier, or a named key, completes at once. Letters and digits accumulate as a combo until Enter. Esc cancels and Backspace removes the last key.

**Persistence** (R3.7): the app stores only the overrides, under localStorage key `solid.keymap.v1`. A command listed in the overrides uses exactly those sequences, and `[]` means unbound. Every other command keeps its defaults, so commands added later still get their defaults. Overrides are keyed by command id, and a command's context is fixed by the command, so contexts need no change to this format. Export and import use the same JSON. Import loads into the manager's draft, and nothing is saved until the user clicks Save. This store holds keyboard bindings only. User preferences, including mouse gestures, have their own store (§3.11, owner decision Q5).

### 3.4 Default bindings

Defaults live next to each command (`defaultKeys`). A unit test (T8) asserts that the full default set has no conflicts (per context) and that the spec-mandated rows are present.

| Command | Default | Source |
| --- | --- | --- |
| `edit.undo` | `Ctrl+Z` | R3.8 |
| `edit.redo` | `Ctrl+Y`, `Ctrl+Shift+Z` | R3.8 |
| `edit.copy` / `edit.cut` | `Ctrl+C` / `Ctrl+X` | R3.8 |
| `edit.paste` (paste in place) | `Ctrl+V` | R3.8, R5.10 |
| `edit.pasteAtCursor` | `Ctrl+Shift+V` | R5.10 |
| `edit.pasteAdjacent` | `p a` | R5.10 gives no default. A combo avoids `Ctrl+Alt+V`, which is AltGr+V on some Windows layouts |
| `edit.delete` | `Delete`, `Backspace` | R3.8; Backspace because the Mac "delete" key sends Backspace |
| `nudge.up` / `.down` / `.left` / `.right` | arrow keys | R3.8; Up/Right push out, Down/Left pull in (D11, owner decision Q2) |
| `nudge.upLarge` / `.downLarge` / `.leftLarge` / `.rightLarge` | `Shift+` arrow keys | R3.8 |
| `selection.selectRoom` | `s r` | R3.8 |
| `selection.clear` | `Escape` | R3.8 |
| `selection.selectAll` | `Ctrl+A` | convention |
| `room.drawBox` | `b` | |
| `view.orbitToSelection` | `f` (frame) | |
| `view.top` / `.bottom` / `.front` / `.back` / `.left` / `.right` / `.home` | `v t` / `v u` / `v f` / `v k` / `v l` / `v r` / `v h` | |
| `grid.toggleSnap` | `g s` | |
| `units.toggle` | `u t` | |
| `file.new` / `file.open` / `file.save` | `Alt+N` / `Ctrl+O` / `Ctrl+S` | Ctrl+N cannot be overridden in Chrome |
| `keymap.openManager` | `k m` | |
| `prefs.open` | `o p` | |

**Paste preview context** (`keyContext: 'pastePreview'`, active only while a paste preview shows; D22, §3.10). These are ordinary commands, listed and rebindable in the shortcut manager under "Paste preview":

| Command | Default | Source |
| --- | --- | --- |
| `paste.side.left` / `.right` | `ArrowLeft` / `ArrowRight` | R5.10 (west / east) |
| `paste.side.back` / `.front` | `ArrowUp` / `ArrowDown` | R5.10 (north / south, like a room nudge, D25) |
| `paste.side.above` / `.below` | `PageUp` / `PageDown` | R5.10 |
| `paste.side.next` / `.prev` | `Tab` / `Shift+Tab` | R5.10 "cycling with a key" |
| `paste.confirm` | `Enter` | R5.10 |
| `paste.cancel` | `Escape` | R5.10 |

Meta (Cmd) does not mirror Ctrl in any default (owner decision Q1). All other commands start unbound, and every one of them can be bound in the manager. Pan, orbit and zoom are not commands and are not in this table. Their mouse bindings are in §3.9.

### 3.5 Model and geometry (R5, R6.1)

```ts
// src/model/types.ts (created by T2, logic added by T6 and T7)
type FaceKey = 'bottom' | 'top' | 'north' | 'south' | 'east' | 'west';
type SurfaceType = 'floor' | 'externalWall' | 'internalWall' | 'ceiling' | 'roof';
interface Room {
  id: string;            // crypto.randomUUID()
  name: string;          // 'Room 1', ...
  x: number; y: number;  // south-west corner of the footprint, metres
  width: number;         // along +x (east), metres
  depth: number;         // along +y (north), metres
  base: number;          // base elevation (floor), metres
  height: number;        // floor to ceiling, metres
  typeOverrides: Partial<Record<FaceKey, SurfaceType>>;
}
interface Model { rooms: readonly Room[] }
```

- **Axes:** Z-up throughout. x is east, y is north, z is up. Three.js is set to Z-up (`camera.up = (0, 0, 1)`), so there is no axis swap between the model and the renderer. Face normals: east +x, west −x, north +y, south −y, top +z, bottom −z.
- **Tolerance:** `EPS = 0.0005` m (0.5 mm) for coplanarity and overlap. Stored values are rounded to 1e-6 m after every operation, to stop float drift from the 0.3048 m grid.
- **Surface typing** (`typeSurfaces(model)`, R5.2–R5.4):
  - `bottom` is always a floor;
  - a wall is internal if another room has an **opposite-facing** wall in the same plane (within EPS) and the two rectangles overlap with positive area (more than EPS in both directions). Otherwise it is external;
  - `top` is a ceiling if another room's `bottom` lies in the same plane and the footprints overlap with positive area. Otherwise it is a roof;
  - touching only along an edge or at a corner does not count;
  - the effective type is the override if there is one, otherwise the automatic type. The result lists `{ auto, effective, overridden }` per face;
  - this is O(n²) over rooms, which is well under 1 ms for 50 rooms. It is recomputed whenever the model changes, and memoized on the model reference.
- **Push** (`pushFace(model, roomId, face, distance, gridSize)`, R5.6–R5.9):
  1. Find the **partner set**: the transitive closure of faces in that plane linked by the "internal" relation above. All of them move by the same world-space distance, so rooms that shared the plane keep sharing it (R5.8).
  2. Moving a top or bottom face changes the height or the base and height. Moving a wall changes x/width or y/depth.
  3. **Clamp:** no affected room may get a width, depth or height below `gridSize`. If one would, the distance is cut back until the smallest dimension equals `gridSize` exactly, for all moved faces together (R5.9).
  4. A drag snaps the face's **absolute** coordinate to the grid when snapping is on. A nudge moves by ±1 or ±10 grid steps (a delta).
- **Room move** (`moveRooms`, nudge with whole rooms selected): moves x and y only. Neighbours do not move with it, and surface types update.
- **Duplicate** (`duplicateRooms(rooms, offset: {x, y, z})`): new ids, names `"<name> copy"`, overrides kept. `z` shifts the base elevation. The paste pipeline uses it for every paste mode (§3.10).
- **Overlapping volumes** are allowed and not validated in Phase 1 (risk K7). Paste in place creates exactly this case on purpose.
- **Units** (`src/model/units.ts`): SI is stored internally (R6.1).
  - IP display is feet and inches to the nearest 1/16" (`10' 6 1/2"`). SI display is metres with up to 3 decimals (`3.05 m`).
  - Input accepts `10'`, `10' 6"`, `10'6`, `126"`, `10.5` (in the current unit), `3.05 m`, `305 cm` and `3050 mm`.
  - Built-in defaults (used when there are no stored preferences, §3.11): units IP, grid 1 ft (0.3048 m), snap on. New room height 10 ft (3.048 m). SPEC's "10 ft / 3.05 m" is the same height rounded. In SI, the new-room height field defaults to 3.05 m.

### 3.6 Canvas (R4)

- `src/canvas/renderer.ts` owns one `WebGLRenderer`, renders **on demand** (only when something changed), and resizes with the container.
- `sceneSync.ts` diffs the model by room object identity. Each room is 6 face meshes (one per face, for picking and per-face colour) plus edge lines. Colours come from the effective surface type, and overridden faces get a marker. Selected faces and rooms are highlighted.
- `camera.ts`: our own controller (D5).
  - **Pan** moves camera and target in the view plane.
  - **Orbit** rotates the camera and target about the **pivot**. The pivot is fixed when the orbit starts: the bounding-box centre of the selection, or of the model if nothing is selected, or the grid origin when the model is empty (R4.5).
  - **Zoom** by drag moves the camera toward or away from the point under the press, by the vertical drag distance. The **wheel** always zooms toward the point under the cursor (R4.3). The wheel is not a gesture binding in Phase 1.
  - **Gesture bindings** (R4.4) come from `gestureTable(state.prefs)` in `src/prefs/gestures.ts` (§3.9, §3.11). On `pointerdown` the viewport turns the event into a gesture chord (`gestureChordFromEvent`) and asks the table for a gesture. If there is one, the camera takes the drag with pointer capture. Otherwise the event goes to the paste preview (if one shows) or to the active tool.
  - **Click versus drag:** a gesture bound to the left button with modifiers (for example Shift+Left) only starts after the pointer moves more than 4 px. A press and release without that movement goes to the tool as a click, so Shift-click still toggles the selection (R5.5).
  - The viewport calls `preventDefault()` on `contextmenu` (Phase 1 has no context menu, and right-button drags need it, §2) and on middle-button `mousedown` (Firefox autoscroll on Windows).
- `grid.ts`: a ground grid at z = 0 with a line every grid step and a heavier line every 10 steps, faded with distance. `snapPoint()` and `snapValue()` respect `snap`.
- `orbitCube.ts`: a small second scene drawn in a corner viewport (scissor), with a labelled cube (Top, Bottom, Front, Back, Left, Right) that turns with the main camera.
  - Raycasting it picks one of 26 regions (6 faces, 12 edges, 8 corners), and the click runs `view.setOrientation { direction }`.
  - Front looks from −y toward +y.
  - View changes animate for 200 ms, or not at all under `prefers-reduced-motion`.
- **Tools** (`src/canvas/tools/`): `select` (click, Shift-click, drag a selected surface) and `drawBox`. A tool gets pointer events from the viewport and calls `registry.run`. During a gesture, Esc cancels it and is consumed by the tool, like releasing the mouse. While a paste preview shows, tools get no pointer events (§3.10).
- **Paste ghost** (`src/canvas/ghost.ts`, T15b): translucent, unpickable meshes of the clipboard rooms at the preview's current placement. Like the drag preview, it is drawn without touching the store.
- **Drag** (R5.6): the drag only starts on a surface that is **already selected**, after the pointer moves more than 4 px. The pointer ray is projected onto the face's normal line (closest point between two lines). The preview is a model computed with `pushFace` and rendered without touching the store. On release, `surface.push { surface, distance }` runs once.
- **Draw box** (R5.1):
  - press and drag, or click twice, for the footprint corners, snapped;
  - a height field appears near the cursor with the default height; Enter or a click confirms, and Esc cancels;
  - the confirm runs `room.drawBox { x, y, width, depth, base, height }`;
  - if the first corner is on a room's top face, the work plane is that face's elevation, so drawing on a roof stacks a room (A2). The base elevation can also be edited in the Inspector;
  - afterwards the tool returns to `select`.
- **Test hook:** `window.__solid` is always installed (it is small and useful for debugging):
  - `run(id, args)`, `state()` (a snapshot), `commands()` and `log()` (the `onRun` events with their source);
  - `screenPoint(roomId, face)` (the projected face centre, so e2e tests can click surfaces);
  - `camera()` ({position, target, pivot, animating}), `ghost()` (the paste preview's current placement, or null; T15b) and `perf()` (T18).
  
  e2e tests drive the app with **real keyboard and mouse input** and use the hook only to set up fixtures and read state.

### 3.7 Testing and CI (R1.3, A12, A14)

- **Unit tests:** Vitest with two projects. `keymap` runs `packages/keymap/test/**/*.test.ts` in the `node` environment. The DOM adapter tests use jsdom through a per-file `// @vitest-environment jsdom` comment. `app` runs `src/**/*.test.{ts,tsx}` in `jsdom`.
- **e2e:** Playwright in `e2e/*.spec.ts`, always against the production build (`vite build` + `vite preview --port 4173 --strictPort`), never the dev server, so tests see what users get. Projects:
  - `firefox`: **headed**, run under `xvfb-run -a` on Linux. Headless Firefox has no WebGL in our sandbox (§2).
  - `chromium`: Playwright's bundled Chromium, headless. Used in the sandbox.
  - `chrome`: `channel: 'chrome'`, real Google Chrome, headless. Used in CI, where `ubuntu-latest` already has it, so nothing is downloaded.
  - `workers: 2`, `retries: 0`, `forbidOnly` in CI, reporters `list` plus `html` (never opens).
  - No screenshot-comparison tests: the Chromium headless shell in the arm64 sandbox crashes on screenshot-heavy runs. Read state through `window.__solid`. For rendering, read single pixels (`readPixels`) when needed.
- **Scripts** (root `package.json`):
  - `dev`, `build` (keymap, then app), `preview`, `typecheck` (`tsc -b`), `lint` (ESLint + `prettier --check`), `test` (Vitest, both projects);
  - `test:keymap` (`npm test -w @solid/keymap`), `check:keymap` (A11 standalone check, below);
  - `e2e:firefox` (wraps itself in `xvfb-run -a` on Linux when `DISPLAY` is unset), `e2e:chromium`, `e2e:chrome`.
- **A11 standalone check** (`scripts/check-keymap-standalone.mjs`):
  1. `npm pack -w @solid/keymap` into a temp dir;
  2. `npm init -y` and `npm install <tarball>` in a fresh temp dir outside the repo;
  3. import it in Node and call `parseSequence('Ctrl+Z')` (T20 adds `parseGestureChord('Shift+Middle')`);
  4. assert that the package's `dependencies` field is empty or missing.
  
  ESLint also forbids imports in `packages/keymap/**` that leave the package (rule C).

**CI workflow (`.github/workflows/ci.yml`), owned by T1:**

- `on: pull_request` (branches `[main]`) only. There is no `push`, no `schedule` and no `workflow_dispatch`, because SPEC R1.3 and §6 say pull requests only. A run can be repeated with "Re-run jobs" on the PR.
- `paths-ignore: ['**/*.md', 'docs/**']`.
- `concurrency: { group: "ci-${{ github.event.pull_request.number || github.ref }}", cancel-in-progress: true }`.
- `permissions: contents: read`.
- **Exactly one job, `ci`, on `ubuntu-latest`, `timeout-minutes: 10`.** There is no matrix and no macOS or Windows runner. Firefox and Chrome behave the same across operating systems for what we test. The OS-specific parts (Option-key characters on macOS, the Mac delete key) are pure key-normalization logic, covered by unit tests with synthetic events. The owner's Mac covers them by hand in the acceptance walk.
- Steps:
  1. checkout
  2. `actions/setup-node` (Node 24, `cache: npm`)
  3. `npm ci`
  4. `npm run typecheck`
  5. `npm run lint`
  6. `npm test`
  7. `npm run build`
  8. `npm run check:keymap`
  9. cache `~/.cache/ms-playwright`, keyed on the OS and the Playwright version
  10. `npx playwright install --with-deps firefox` on a cache miss, or `npx playwright install-deps firefox` on a hit. If `xvfb-run` is missing on the runner, this step also runs `sudo apt-get install -y xvfb`
  11. `npm run e2e:firefox`
  12. `npm run e2e:chrome`, with `if: ${{ !cancelled() }}` so both browsers report
  13. upload `playwright-report/` on failure only, `retention-days: 7`
- Target: the job finishes in under 6 minutes through T19. If e2e time grows past that, the task that grows it trims or parallelizes specs. It does not raise the timeout.

**Tester recipe for real-browser checks (sandbox):**

```sh
# in a fresh scratch copy of the PR head under $HOME (never /tmp)
npm ci
mkdir -p ~/pwtmp && TMPDIR=~/pwtmp npx playwright install firefox chromium   # /tmp is too small
npm run typecheck && npm run lint && npm test && npm run build && npm run check:keymap
npm run e2e:firefox      # headed Firefox under xvfb-run (WebGL via llvmpipe)
npm run e2e:chromium     # bundled Chromium headless (WebGL via SwiftShader)
```

- If Firefox reports no WebGL under Xvfb, install `libegl1 libegl-mesa0` with `apt-get` **inside the sandbox** (never on the owner's Mac) and note it in the report.
- Kill any `vite preview` still listening on 4173 before a run.
- Google Chrome results come from the CI `chrome` step. The sandbox has no Chrome.
- Every TEST_REPORT.md lists the browser versions, the commands, the pass/skip counts per browser, and the CI run link at the PR's exact head.

### 3.8 Project file (R6.2)

```json
{
  "format": "solid-project",
  "schemaVersion": 1,
  "units": "IP",
  "gridSize": 0.3048,
  "snap": true,
  "rooms": [
    { "id": "…uuid…", "name": "Room 1", "x": 0, "y": 0, "width": 4.2672, "depth": 3.6576,
      "base": 0, "height": 3.048, "typeOverrides": { "east": "externalWall" } }
  ]
}
```

- Save downloads `<name>.solid.json` through a Blob and an `<a download>` link. Both browsers support this, and it needs no File System Access API. Open uses `<input type="file">`.
- `src/model/project.ts` exports `toProjectJson(state)`, `fromProjectJson(text) → ProjectState | { error }` and `validateRoom(value)`, which the clipboard parser reuses (§3.10). The validator is hand-written (no schema library).
- `units`, `gridSize` and `snap` in the file are the project's `settings`. Opening a file uses them and leaves the user preferences alone. A new project takes them from the preferences (R6.3, D24, §3.11).
- It rejects:
  - a wrong `format`;
  - a `schemaVersion` above 1 ("made by a newer version of solid");
  - a bad number (non-finite, or a size of 0 or less);
  - a duplicate id;
  - an unknown face or type.
- On error the current project is untouched and the status bar shows the reason.
- `beforeunload` warns when the model or the project settings have changed since the last save, open or new.

### 3.9 Mouse gesture bindings (R4.4, owner decision Q3)

Pan, orbit and zoom are mouse gestures, not commands. They are bound in user preferences, never in the shortcut manager. A binding is a set of modifiers (Ctrl, Alt, Shift, Meta) plus one drag button (left, middle or right). A plain left or right button with no modifier is reserved for selection and context actions and cannot be assigned.

**Where it lives (D21):** a small generic module, `packages/keymap/src/gesture.ts`, plus the app's policy in `src/prefs/gestures.ts`.

- In the **package** (T20): the chord data type, its canonical string form, the event conversion, the binding table with defaults and overrides, conflict detection and the overrides parser. This is the same problem the package already solves for keys, and putting it there gives other projects one consistent, dependency-free input-binding library (the owner's reuse goal, R1.2). It is about 200 lines, separate from the keyboard matcher and from `BindingTable`, so keyboard users can ignore it. The standalone check (A11) covers it.
- In the **app** (T21): which gestures exist (`pan`, `orbit`, `zoom`), their defaults, the reserved rule (passed in as `isReserved`), storage inside the user preferences, the camera behaviour (T9) and the Preferences UI (T10).
- Rejected: an app-only model would repeat the package's modifier parsing, formatting and conflict rules in a second format and could not be reused. A third package would add a build, a README and a standalone check for very little code.

```ts
// packages/keymap/src/gesture.ts (T20)
type MouseButton = 'left' | 'middle' | 'right';
interface GestureChord { button: MouseButton; ctrl: boolean; alt: boolean; shift: boolean; meta: boolean }
interface GestureBinding { gesture: string; chord: GestureChord }
type GestureOverrides = Record<string /* gesture id */, string[] /* formatted chords; [] = unbound */>;

parseGestureChord('Shift+Middle'): GestureChord;   // case-insensitive; throws on invalid
formatGestureChord(c): string;                      // canonical 'Ctrl+Alt+Shift+Meta+Left|Middle|Right'
gestureChordFromEvent(e: { button: number; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean })
  : GestureChord | null;                            // button 0 left, 1 middle, 2 right; 3, 4 (back/forward) → null
plainButtons(...b: MouseButton[]): (c: GestureChord) => boolean;   // true for those buttons with no modifier

class GestureTable {
  constructor(opts: { gestures: string[]; defaults: Record<string, string[]>;
                      overrides?: GestureOverrides; isReserved?(c: GestureChord): boolean });
  all(): GestureBinding[]; forGesture(id): GestureChord[]; gestureFor(chord): string | null;
  check(id, chord): { ok: true } | { ok: false; reason: 'reserved' | 'unknown-gesture' };
  set(id, chords: GestureChord[]): void;   // throws on a reserved chord or an unknown gesture
  reset(id?): void;  overrides(): GestureOverrides;
}
findGestureConflicts(bindings: GestureBinding[]): { chord: GestureChord; gestures: string[] }[];
parseGestureOverrides(value: unknown, gestures: string[]): GestureOverrides;   // throws with a clear message
```

**App policy** (`src/prefs/gestures.ts`, T21):

| Gesture | Default | Source |
| --- | --- | --- |
| `pan` | `Middle` | R4.3 |
| `orbit` | `Shift+Middle` | R4.3 |
| `zoom` | `Ctrl+Middle` (drag up/down) | R4.4 lets zoom be a drag. The wheel always zooms as well (R4.3) |

- `isReserved = plainButtons('left', 'right')` (R4.4). Plain middle is allowed: it is the default pan.
- A gesture may have zero, one or more chords. One with none shows a note in Preferences ("Orbit has no mouse binding; use the orbit cube or the view shortcuts"). The wheel still zooms.
- The same chord on two gestures is a conflict. The Preferences dialog shows it on both rows and blocks Save, and `prefs.setGestures` refuses it (R4.4 "conflicts are shown").
- A gesture chord never conflicts with a keyboard shortcut: they are different inputs, and the keyboard matcher ignores bare modifier presses.

### 3.10 Clipboard and paste pipeline (R5.10, owner decisions Q4 and Q6)

Copy and paste will grow (owner, R5.10), so Phase 1 builds **one pipeline** with **pluggable placement strategies**, a **versioned clipboard format** and a **modal preview** whose keys are ordinary commands.

```ts
// src/clipboard/types.ts (T2, types only)
interface ClipboardPayload {
  format: 'solid-clipboard'; version: 1;
  rooms: Room[];                      // absolute SI coordinates, as copied
  bounds: { min: Vec3; max: Vec3 };   // of the copied group, at copy time
}
interface Placement { offset: Vec3 }  // Phase 1: a translation. Later versions may add rotation, mirroring, arrays
interface PasteSession { strategy: string; payload: ClipboardPayload; state: unknown }

// src/clipboard/format.ts (T15a)
makePayload(model, roomIds): ClipboardPayload;
serializePayload(p): string;  parsePayload(value: unknown): ClipboardPayload | { error: string };
//   rejects a wrong format, a version above 1 ("made by a newer version of solid") and bad rooms (validateRoom)

// src/clipboard/pipeline.ts (T15a)
interface PlacementInput { payload: ClipboardPayload; model: Model; settings: ProjectSettings; cursor: GroundPoint | null }
interface PlacementStrategy<S = unknown, O = unknown> {
  id: string;                                    // 'inPlace' | 'atCursor' | 'adjacent'
  parseOptions?(raw: unknown): O;                // options that place at once, e.g. { side: 'east' }, { at: {x, y} }
  start(input: PlacementInput, opts?: O): { placement: Placement } | { preview: S };
  place(state: S, input: PlacementInput): Placement;   // where the ghost is now
  pointer?(state: S, input: PlacementInput): S;        // the cursor moved (transient, not a command)
  act?(state: S, action: string): S;                    // a preview command: 'side.left', 'side.next', ...
  confirmOnClick: boolean;
}
registerStrategy(s); getStrategy(id);
beginPaste(ctx, strategyId, rawOpts?): void;   // places at once, or enters the pastePreview mode
commitPaste(ctx, payload, placement): void;    // the ONLY path that adds pasted rooms
```

**Flow:**

1. **Copy / cut** (`edit.copy`, `edit.cut`): `makePayload` from the selected rooms, then `parsePayload(JSON.parse(serializePayload(p)))`, so the clipboard holds a validated copy by value. `ctx.setClipboard(payload)` stores it in `AppState.clipboard` (not an undo step). Cut also removes the rooms in one `transact`. With only surfaces selected, copy, cut and delete are disabled and do nothing (owner decision Q6).
2. **Paste** (`edit.paste`, `edit.pasteAtCursor`, `edit.pasteAdjacent`): each is a thin command that calls `beginPaste` with its strategy id. If the strategy places at once (in place, or any strategy given options), `commitPaste` runs. Otherwise `ctx.setMode({ kind: 'pastePreview', session })`.
3. **Preview:** the canvas draws the ghost at `strategy.place(...)`. Pointer moves call `strategy.pointer` locally, which updates only the ghost, never the store (like the drag preview, D9). The keyboard's active contexts are `['pastePreview', 'global']` (D22), so the preview's commands own their keys (arrows, PageUp/PageDown, Tab, Enter, Esc). Other shortcuts still match, but the mode guard (D23) lets only view commands run, and the rest report "Finish or cancel the paste first", from the keyboard and the toolbar alike. Gestures (pan, orbit, zoom) and view commands still work.
4. **Confirm:** `paste.confirm` (Enter, or a plain left click when `confirmOnClick`) takes the current placement, using the cursor from `ui.pointerGroundPoint()`, then runs `commitPaste` and returns to `idle`. **Cancel:** `paste.cancel` (Esc) returns to `idle` with no change and no undo step.
5. **Commit:** one `transact('Paste')` adds `duplicateRooms(payload.rooms, placement.offset)` and selects the new rooms. Every paste mode ends here, so undo, naming and selection behave the same for all of them.

**Strategies in Phase 1:**

| Strategy | Command, default | Preview | Placement |
| --- | --- | --- | --- |
| `inPlace` | `edit.paste`, `Ctrl+V` | none | offset (0, 0, 0): exactly on the originals |
| `atCursor` | `edit.pasteAtCursor`, `Ctrl+Shift+V` | ghost follows the cursor; a click or Enter places it; Esc cancels | the group's bounding-box south-west corner goes to the snapped cursor ground point; z is unchanged. Before the pointer has been over the canvas, the ghost sits on the originals. Options `{ at: {x, y} }` place at once |
| `adjacent` | `edit.pasteAdjacent`, `p a` | ghost beside the originals; side keys or the cycle key move it; Enter or a click places it; Esc cancels | the group is shifted by its own bounding-box size along the chosen side, so it touches the originals' bounds. Sides (D25): right = east +x, left = west −x, back = north +y, front = south −y, above = +z, below = −z. It starts on the right. The cycle order is right, back, left, front, above, below. Options `{ side }` place at once |

Positions are relative to the copy-time bounds, so pasting after a cut, or after the originals have moved, uses where they were when copied.

**Adding a mode later** means a new strategy file, one `registerStrategy` call and one thin command with its default keys. The pipeline, the format and the other strategies do not change. A later version of the format (for example to put the payload on the system clipboard, or to carry rooms between projects) gets `version: 2`, and `parsePayload` keeps reading version 1.

### 3.11 User preferences (R6.3, owner decision Q5)

The browser keeps one preferences record, separate from the keyboard bindings (`solid.keymap.v1`, §3.3):

```json
{ "format": "solid-prefs", "version": 1,
  "units": "IP", "gridSize": 0.3048, "snap": true,
  "gestures": { "orbit": ["Alt+Right"] } }
```

- **Store** (`src/prefs/`, T21): localStorage key `solid.prefs.v1`. `parsePrefs` fills a missing field with its built-in default (so fields added later get defaults), ignores unknown keys, and replaces an invalid field with its default. A wrong `format`, a newer `version` or unreadable JSON gives all defaults. Each case is reported once in the status bar, and the app never fails to start because of it. The store saves whenever `state.prefs` changes.
- **New and opened projects** (D24):
  - at startup and on `file.new`, the project's units, grid size and snap come from the preferences;
  - `file.open` uses the values saved in the file and does **not** change the preferences;
  - an explicit change (the units and grid commands, or Save in the Preferences dialog) goes through `ctx.setProjectSettings`, which writes the current project **and** the preferences, so the next new project starts with what the user last chose. It is not an undo step, and it marks the project as changed.
- **Gesture bindings** are in the same record (`gestures`, overrides only, §3.9) and change only through `ctx.setPrefs`.
- **Commands** (T21): `prefs.open` (`o p`), `prefs.apply { units?, gridSize?, snap?, gestures? }` (the dialog's Save: validates everything, then writes once), `prefs.setGestures { gesture, chords }`, `prefs.resetGestures { gesture? }`, `grid.setSize { size }`, `grid.toggleSnap`, `units.toggle`, `units.setIP`, `units.setSI`.
- **Two stores on purpose:** resetting or importing keyboard shortcuts never touches units, grid or gestures, and the other way round. SPEC asks for export/import of keyboard bindings only (R3.7), so preferences have no export in Phase 1.

### 3.12 Decisions

| # | Decision | Reason |
| --- | --- | --- |
| D1 | npm workspaces. The app sits at the repo root, the package in `packages/keymap` | Simplest layout, and npm is already available. The app resolves `@solid/keymap` to the package source through a Vite/Vitest alias and TS project references, so there is no build step during dev |
| D2 | The keymap package builds on its own with `tsc` to `dist/` (ESM + `.d.ts`) | A11 and R1.2: usable without the rest of solid |
| D3 | Only commands can change state (`CommandContext`), enforced by lint | R2.2/A12 becomes structural, not a matter of discipline |
| D4 | Plain Three.js, managed imperatively. No react-three-fiber | Pointer moves and drags never go through React reconciliation (R4.6). React renders panels only |
| D5 | Our own camera controller, not `OrbitControls` | Rebindable modifier + button gestures for pan, orbit and zoom (R4.4), and an orbit pivot from the selection, do not fit OrbitControls' fixed mappings |
| D6 | Letters and digits come from `KeyboardEvent.code`, named keys from `key` | Shift and macOS Option change `key` (`ß`), which would break modifier shortcuts. `code` stays stable (§2) |
| D7 | A combo runs only on a complete match, never on a unique prefix | Predictable behaviour. It matches R3.3 ("no longer shortcut starts with them") |
| D8 | Undo stores whole immutable snapshots of the model | 50 rooms are a few KB. It is exact, with no inverse operations to get wrong |
| D9 | The drag preview and the paste ghost stay outside the store. One command runs on release or confirm | One drag or one paste = one undo step (R2.3), and still a single command path |
| D10 | Shared walls move as the transitive set of coplanar linked faces | Keeps every adjacency along that plane (R5.8), including three or more rooms in a row |
| D11 | Up/Right push a selected surface out, Down/Left pull it in. With whole rooms selected, arrows move them in plan (Up = north, +y). Reassignable like every binding | Owner decision Q2 (2026-12-08) |
| D12 | One paste pipeline with pluggable placement strategies (§3.10): `edit.paste` = paste in place (`Ctrl+V`), `edit.pasteAtCursor` = ghost at the cursor (`Ctrl+Shift+V`), `edit.pasteAdjacent` = ghost beside the originals (`p a`). Every paste ends in one `commitPaste` | R5.10 and owner decision Q4. New modes plug in without touching the others, and A6 holds because every mode is a command |
| D13 | The clipboard is internal to the app (`AppState.clipboard`), in a versioned format (`solid-clipboard` v1) | The async Clipboard API needs permissions and behaves differently in Firefox. The version lets a later phase use the system clipboard or paste between projects without breaking old data |
| D14 | Units, grid size and snap are saved in the project file **and** in the user preferences (`solid.prefs.v1`). Gesture bindings are in the preferences. Keyboard bindings are in `solid.keymap.v1` | R6.3 and owner decision Q5. Separate stores keep keyboard reset/import from touching preferences |
| D15 | Selection changes are not undo steps, but each undo step restores the selection it had | Common CAD behaviour, and undo stays one step per model change |
| D16 | Dialogs are modal. Shortcuts are paused while one is open, and Esc closes it | Typing in the manager or Preferences must never run commands |
| D17 | e2e in CI: headed Firefox under Xvfb plus real Chrome (preinstalled), in one job | Both SPEC browsers are tested on every PR at no download cost for Chrome. Headless Firefox has no WebGL here |
| D18 | Commands self-register through `import.meta.glob`, and defaults and toolbar entries live on the command | No shared registration file for parallel tasks to collide on |
| D19 | TypeScript: the newest version that `typescript-eslint` supports (7.x if supported, else the latest 5.x/6.x) | The lint toolchain must parse the code. T1 records the versions it chose |
| D20 | Node 24 in CI, `engines.node: ">=22.12"` | The current LTS. vite and vitest need ≥ 22.12 |
| D21 | The gesture-binding model is a separate module in `packages/keymap` (`gesture.ts`). The gesture list, defaults, reserved rule, storage, camera and UI stay in the app | Same problem as key bindings (modifiers, canonical strings, overrides, conflicts), reusable by other projects, no dependencies, covered by the standalone check. See §3.9 for the rejected options |
| D22 | Key bindings have a **context** (default `global`). The matcher takes the active contexts, most specific first; the dispatcher uses `['pastePreview', 'global']` while a preview shows | Preview keys must be reassignable bindings (R5.10) that reuse Arrow keys, Enter, Tab and Esc without conflicting with nudge and selection, and without stealing Tab when no preview shows. Layering keeps view shortcuts working during a preview |
| D23 | Modal modes (`state.mode`) with a registry-level mode guard. Commands declare the modes they may run in | During a preview, a toolbar click or a stray shortcut cannot change the model under the ghost. Later modal tools can reuse it |
| D24 | Units, grid and snap are settings, not undo steps. Explicit changes write the project and the preferences together. Opening a file never changes the preferences | R6.3: new projects start from what the user last chose, and opened projects keep their own values. Undoing a unit switch would leave project and preferences out of step |
| D25 | Paste adjacent sides follow the plan view: Right/Left = east/west, Up/Down = north/south (back/front, as for room nudges), PageUp/PageDown = above/below | Matches D11's room move and the orbit cube's Front (looking from −y). All of them are rebindable |

---

## 4. Rules for every task

- **A. Scope.** A task changes only the files in its **Files** list. A small edit elsewhere is allowed only when typecheck, lint or the build needs it, and the PR explains it.
  - Shared-file owners:
    - `package.json` / `package-lock.json`: T1, later tasks only to add a dependency they need, never in parallel;
    - `.github/workflows/ci.yml`, `playwright.config.ts`, `vitest.config.ts`, `eslint.config.js`: T1 only;
    - `src/App.tsx` (layout regions): T1 only;
    - `src/core/**`: T2;
    - `src/clipboard/types.ts`: T2 (types only), then T15a;
    - `src/testing/hook.ts`: T2, extended by T9, T12, T15b and T18 in sequence;
    - `src/main.tsx`: T1, T2, T21, T8, in that order;
    - `src/canvas/Viewport.tsx`: T1 stub, then T9, T11 (tool wiring and legend), T15b (paste preview routing);
    - `src/features/clipboard/commands.ts`: T15a, then T15b;
    - `src/ui/DialogHost.tsx`: T1 stub, T8.
  - Later tasks fill in their own components and files, which T1 created as stubs.
- **B. Commands only.** UI, canvas and keyboard code may read state (`useAppState`, `getState`, `subscribe`) and call `registry.run`. They may not import `src/core/store.ts`'s write functions or `src/core/history.ts`. ESLint `no-restricted-imports` enforces this for `src/ui/**`, `src/canvas/**`, `src/keyboard/**`, `src/prefs/**`, `src/clipboard/**` and `src/features/**/!(commands).ts*`. `src/clipboard/pipeline.ts` changes state only through the `CommandContext` that a command passes in. `src/prefs/storage.ts` only reads state and writes localStorage. The reviewer checks each PR for new action paths that bypass the registry (A12).
- **C. Keymap independence (A11).** Nothing under `packages/keymap/` imports from outside the package. It has no runtime `dependencies`, and it uses no React and no app types. `npm run check:keymap` must pass.
- **D. Tests.**
  - Unit tests sit next to the code (`*.test.ts`) or in `packages/keymap/test/`. The tester adds `*.tester.test.ts` beside them.
  - e2e specs live in `e2e/*.spec.ts`, and the tester adds `e2e/*.tester.spec.ts`.
  - Every behaviour in an acceptance criterion has an automated test, unless the criterion says "manual".
  - e2e tests use real `page.keyboard` and `page.mouse` input for the behaviour under test.
- **E. Browsers.** Every e2e criterion passes in the `firefox` and `chromium` projects in the sandbox (tester), and in `firefox` and `chrome` in CI. Firefox runs headed under Xvfb.
- **F. Merge.** A task merges only on a green `ci` job at the PR's exact head. T19 is docs-only and merges on review, because `paths-ignore` means no CI runs for it.
- **G. Project data.** Phase 1 needs no external data. Fixtures are small, synthetic and committed (for example the 50-room project in T18). Bulky generated output (Playwright reports, traces, perf logs) stays git-ignored. If it needs to be kept, it goes to `/Volumes/Samsung USB/hermes/data/solid/` (ignore `._*` files there) and is never committed.
- **H. fluid.** Do no work on the fluid repo. Reading its docs is fine (T19). If solid needs something from fluid, post an issue or comment on jwiens-agent/fluid.
- **I. Dependencies.** Runtime dependencies for the app are `react`, `react-dom` and `three` only. Dev tooling is fine. Install no system software on the owner's Mac.

---

## 5. Tasks: foundation

### T1 — Scaffold and CI

**Goal:** an empty app that builds, lints, tests and runs in both browsers on every PR, plus the empty `packages/keymap` package.

**Build:**
- Root: `package.json` (npm workspaces `["packages/*"]`, scripts from §3.7, `engines.node >=22.12`), `.nvmrc` (24), `.gitignore` (`node_modules`, `dist`, `playwright-report`, `test-results`, `*.tsbuildinfo`), `tsconfig.json` (project references) + `tsconfig.app.json` + `tsconfig.node.json`, `vite.config.ts` (React plugin, alias `@solid/keymap` → `packages/keymap/src/index.ts`), `vitest.config.ts` (projects `app` and `keymap`), `eslint.config.js` (typescript-eslint recommended, react-hooks, rule B and rule C import restrictions), `.prettierrc`, `playwright.config.ts` (§3.7), `scripts/check-keymap-standalone.mjs`, `scripts/e2e-firefox.mjs` (xvfb wrapper).
- App: `index.html`, `src/main.tsx`, `src/App.tsx` with the layout regions:
  - toolbar (top), viewport (centre), Inspector (right), status bar (bottom);
  - combo panel (over the viewport, bottom-left) and a dialog host.
  - Each region is its own stub component: `src/ui/Toolbar.tsx`, `src/canvas/Viewport.tsx`, `src/ui/Inspector.tsx`, `src/ui/StatusBar.tsx`, `src/ui/ComboPanel.tsx`, `src/ui/DialogHost.tsx`.
  - `Viewport.tsx` creates a `WebGLRenderer` and clears to the background colour, so the smoke test can check WebGL.
- Package: `packages/keymap/package.json` (`name: @solid/keymap`, `type: module`, `exports` → `dist/index.js` + types, no `dependencies`, scripts `build`, `test`), `tsconfig.json`, `src/index.ts` (exports `VERSION`), `test/index.test.ts`, `README.md` (stub).
- `e2e/smoke.spec.ts`: the page loads with no console errors, a WebGL2 context exists, and a pixel in the viewport has the background colour. The test prints the WebGL renderer string.
- `.github/workflows/ci.yml` exactly as in §3.7.
- `README.md`: one paragraph on what solid is, plus how to install, run, test and run e2e (the owner guide comes in T19).

**Acceptance criteria:**
1. `ci.yml` matches every bullet in §3.7: the trigger is `pull_request` only, plus `paths-ignore`, `concurrency`, a single `ci` job on `ubuntu-latest`, `timeout-minutes: 10`, the npm cache and the Playwright cache. The reviewer checks it line by line (R1.3).
2. The T1 PR's CI run is green at its exact head. The log shows typecheck, lint, unit tests (both projects), the build, `check:keymap`, Firefox e2e and Chrome e2e. Both e2e steps print a WebGL renderer string. The PR body states the job time and the Firefox and Chrome versions.
3. `npm run build -w @solid/keymap && npm test -w @solid/keymap` works on its own. `npm run check:keymap` passes. Adding `import '../../../src/App'` to a keymap file makes `npm run lint` fail, and the PR shows this once (A11).
4. In the sandbox, `npm run e2e:firefox` and `npm run e2e:chromium` pass with the recipe in §3.7.
5. `npm run dev` serves the app. The page shows the layout regions and a cleared WebGL canvas.
6. The versions chosen (vite, react, three, typescript, eslint, vitest, Playwright) are listed in the PR (D19).

**Files:** everything listed under Build. **Depends on:** —.

### T2 — Command API: registry, app store, undo history, modes

**Goal:** the single command path (R2) that every later task uses.

**Build:** as in §3.2.
- `src/core/command.ts` (types, including `keyContext` and `modes`), `registry.ts` (with the mode guard, D23), `state.ts` (AppState with `project.settings`, `mode`, `clipboard`, `prefs`, and the built-in defaults from §3.5 and §3.9), `store.ts` (immutable store: `initStore(initial)`, `getState`, `subscribe`, `useAppState(selector)` via `useSyncExternalStore`; its write functions are internal to `src/core`), `history.ts` (model snapshots, 500-step cap, `canUndo`/`canRedo`, `clear()`), `context.ts` (builds `CommandContext` with `transact`, `setSelection`, `setTool`, `setMode`, `setProjectSettings`, `setPrefs`, `setClipboard`, and a `UiPort` that later tasks implement).
- `src/core/registerAll.ts` (the `import.meta.glob` loader).
- `src/model/types.ts`: the types from §3.5, types only. `src/clipboard/types.ts`: the types from §3.10, types only.
- `src/features/edit/commands.ts`: `edit.undo` and `edit.redo` with their default keys.
- `src/testing/hook.ts`: `window.__solid` with `run`, `state`, `commands`, `log`.

**Acceptance criteria:**
1. Unit tests show: registering a duplicate id throws; `list()` returns every command with id, name, description, category and key context (R2.1, R2.4); `run` on an unknown id or a disabled command returns `ran: false` with a reason; bad args return `bad-args`; `onRun` reports the id, args and source.
2. Undo/redo unit tests (R2.3), using a test-only command that changes the model:
   - each `transact` is one step;
   - undo then redo restores the exact same model object and the selection;
   - a new transact after undo clears redo;
   - a no-op transact adds no step;
   - the cap drops the oldest step;
   - `clear()` empties both stacks.
3. A unit test runs every registered command with no arguments against the initial state, and none of them throws (no-argument rule).
4. Lint fails if `src/ui/` imports `src/core/store.ts`'s write functions (rule B). The PR shows this once.
5. e2e: `window.__solid.commands()` lists `edit.undo` and `edit.redo` in both browsers.
6. Mode guard unit tests (D23), with test-only commands: in `pastePreview` mode a default command returns `ran: false, reason: 'mode'` and `isEnabled` is false; a command with `modes: ['idle', 'pastePreview']` runs in both; `setMode` adds no undo step.
7. Unit: `setProjectSettings({ units: 'SI' })` changes `project.settings.units` and `prefs.units` together and adds no undo step. `setPrefs` changes only `prefs`. `setClipboard` adds no undo step (D24, D13).

**Files:** `src/core/**`, `src/model/types.ts`, `src/clipboard/types.ts`, `src/features/edit/commands.ts`, `src/testing/hook.ts`, `src/main.tsx` (install the hook and registerAll, `initStore` with the built-in defaults), `e2e/commands.spec.ts`. **Depends on:** T1. **Parallel with:** T3.

### T3 — keymap: chords, sequences, binding table, contexts, conflicts

**Goal:** the data layer of the shortcut system.

**Build:** `packages/keymap/src/chord.ts`, `sequence.ts`, `keymap.ts`, `conflicts.ts` (with `browserReserved`), exported from `index.ts`, as in §3.3, including binding contexts (D22).

**Acceptance criteria:**
1. `chordFromEvent` unit tests:
   - `{code:'KeyS', key:'ß', altKey:true}` gives `Alt+s`;
   - `{code:'KeyZ', key:'Z', ctrlKey:true, shiftKey:true}` gives `Ctrl+Shift+z`;
   - `Digit1` and `Numpad1` give `1`;
   - bare `Shift`/`Control`/`Alt`/`Meta` presses give `null`;
   - named keys keep their names (D6).
2. `classify` accepts each example in §3.3 under its kind and rejects:
   - a combo with a modifier inside;
   - a modifier chord on a punctuation key;
   - an empty sequence;
   - Shift alone (R3.2, R3.3).
3. `parseSequence(formatSequence(s))` round-trips for every valid kind. Parsing is case-insensitive for modifiers and letters, and the formatted output is canonical (`Ctrl+Alt+Shift+Meta+key`).
4. `BindingTable`:
   - `set`, `reset(one)` and `reset()` work;
   - `overrides()` holds only the differences;
   - `[]` unbinds a command;
   - a default added after the overrides were saved still applies (R3.1, R3.6, R3.7);
   - `set` keeps the command's context from its defaults, and `commandsFor(keys, context)` filters by context (D22).
5. `findConflicts` reports the same keys on two commands in the same context, and does not report a prefix (`s` and `s r`), one command bound twice to the same keys, or the same keys in two different contexts (`ArrowLeft` in `global` and in `pastePreview`) (A9, D22).
6. The keymap package has no import from outside itself, and `npm test -w @solid/keymap` passes on its own (A11).

**Files:** `packages/keymap/src/{chord,sequence,keymap,conflicts,index}.ts`, `packages/keymap/test/{chord,sequence,keymap,conflicts}.test.ts`. **Depends on:** T1. **Parallel with:** T2.

### T4 — keymap: combo matcher with active contexts

**Goal:** R3.3 as a pure state machine, with the active contexts of D22.

**Build:** `packages/keymap/src/matcher.ts` as in §3.3, rules 1–5, with `opts.contexts`.

**Acceptance criteria:** one unit test per rule (A8, A12), with bindings `Ctrl+z`, `s r`, `s`, `g s`, `b`, `ArrowUp`, `Shift+ArrowUp`, `Escape` (all `global`):
1. `Ctrl+z` runs at once. `ArrowUp` and `Shift+ArrowUp` run at once.
2. `b` runs at once (unique, complete). `s` then `r` runs `s r` when the second key is typed.
3. `s` alone is pending, with `complete = s` and candidates `[s, s r]`. Enter runs `s`. Typing `r` instead runs `s r`.
4. `g` is pending. Enter gives `end: enter-no-match` and nothing runs.
5. `s` then `x` gives `end: no-match`. `q` (bound to nothing) gives `end: no-match`.
6. `g`, then Backspace, then `s` runs `g s`. `g`, then Backspace gives `emptied`.
7. `g` then Escape gives `cancelled`, and the `Escape` binding does not run. Escape with nothing pending runs the `Escape` binding.
8. `g` then ArrowUp, or `g` then `Ctrl+z`, gives `end: no-match`, and nothing runs.
9. Repeated keydowns and bare modifiers do not change a pending combo. There is no timeout: a fake clock advanced by 1 hour leaves the combo pending.
10. Arrows, Esc, Delete, Backspace, Enter, Tab, Space and F1 never start combo mode.
11. Bindings changed between keys are honoured (`getBindings` is called on each feed).
12. Contexts (D22), adding `ArrowUp`, `Escape`, `Enter` and `Tab` bound in context `preview`:
    - with the default contexts (`['global']`), `ArrowUp` runs the global binding and `Tab` gives `none`;
    - with `['preview']`, `ArrowUp`, `Escape`, `Enter` and `Tab` run the preview bindings, and `Ctrl+z` and `b` do not run anything;
    - with `['preview', 'global']`, `ArrowUp` runs the preview binding and `Ctrl+z` runs the global one;
    - the active contexts are read on each feed, so a change between keys is honoured.

**Files:** `packages/keymap/src/matcher.ts`, `packages/keymap/src/index.ts`, `packages/keymap/test/matcher.test.ts`. **Depends on:** T3. **Parallel with:** T6.

### T20 — keymap: mouse gesture bindings

**Goal:** the reusable gesture-binding model of §3.9 (R4.4, D21), in the package and with its own tests. No app code.

**Build:** `packages/keymap/src/gesture.ts` exactly as in §3.9, exported from `index.ts`. It shares no state with the keyboard modules. It may reuse the package's internal modifier-parsing helper, and it imports nothing from outside the package. Extend `scripts/check-keymap-standalone.mjs` step 3 with `parseGestureChord('Shift+Middle')`.

**Acceptance criteria** (unit tests in `packages/keymap/test/gesture.test.ts`):
1. `formatGestureChord(parseGestureChord(s))` round-trips all 48 chords (3 buttons × 16 modifier sets). Output is canonical (`Ctrl+Alt+Shift+Meta+Button`), and parsing is case-insensitive. Parsing rejects an unknown button, a missing button, two buttons, a repeated modifier and an empty string, each with a clear message.
2. `gestureChordFromEvent` maps `button` 0, 1 and 2 to left, middle and right with all four modifier flags, and returns `null` for buttons 3 and 4.
3. `GestureTable` with gestures `pan`, `orbit`, `zoom`, defaults `Middle`, `Shift+Middle`, `Ctrl+Middle` and `isReserved: plainButtons('left', 'right')`:
   - `gestureFor` finds the gesture of each default chord, and returns `null` for an unbound chord;
   - `set`, `reset(one)` and `reset()` work; `overrides()` holds only the differences; `[]` unbinds; a default added after the overrides were made still applies;
   - `check` and `set` refuse plain `Left` and plain `Right` (`reserved`) and an unknown gesture, and accept `Middle`, `Shift+Left`, `Alt+Right` and `Ctrl+Alt+Shift+Meta+Left`;
   - without `isReserved`, nothing is reserved (the package has no app policy built in).
4. `findGestureConflicts` reports one chord on two gestures, and does not report one gesture bound twice to the same chord.
5. `parseGestureOverrides` accepts valid overrides and rejects a non-object, an unknown gesture, a non-string chord and an invalid chord, each with a clear message.
6. `npm run check:keymap` passes with the extended step. `packages/keymap/package.json` still has no `dependencies`, and no file in the package imports from outside it (A11, owner decision Q7). The existing keyboard tests are unchanged and pass.

**Files:** `packages/keymap/src/{gesture,index}.ts`, `packages/keymap/test/gesture.test.ts`, `scripts/check-keymap-standalone.mjs`. **Depends on:** T4 (both touch `index.ts`). **Parallel with:** T6 or T7.

### T5 — keymap: DOM adapter, recorder, storage, README and API docs

**Goal:** finish the package so another project can use it alone (R1.2, R3.5, R3.7, A11).

**Build:** `dom.ts`, `recorder.ts`, `storage.ts` as in §3.3.
- `packages/keymap/README.md`:
  - what it is and how to install it (`npm pack` or a git dependency; not published to npm yet, owner decision Q7);
  - a 20-line framework-free usage example;
  - the rules of the three shortcut kinds and of combo mode;
  - binding contexts and how to make a modal context active (D22);
  - mouse gesture bindings: the chord format, `GestureTable`, reserved chords and conflicts, with a 10-line example (§3.9);
  - the JSON formats;
  - an **API reference** with one heading per public export.
- `packages/keymap/examples/vanilla.html`: plain HTML and JS that uses the built package. It is not part of the app.

**Acceptance criteria:**
1. DOM adapter unit tests (jsdom):
   - a keydown in an `input`, `textarea`, `select` or `contenteditable` runs nothing;
   - Esc in an input blurs it and runs nothing else;
   - checkboxes and buttons do not count as editable;
   - `enabled() === false` blocks everything;
   - matched keys are `defaultPrevented`, and unmatched keys (`none`) are not;
   - `isComposing` events are ignored;
   - the detach function removes the listener (R3.5).
2. Recorder tests: `Ctrl+Shift+z` completes at once; `s`, `r`, Enter completes `s r`; Backspace edits; Esc cancels; `ArrowUp` completes at once.
3. Storage tests: serialize then parse round-trips. Parse rejects a wrong `format`, an unknown `version`, a non-string sequence and an invalid sequence, each with a clear message. The localStorage store works against jsdom's storage (R3.7).
4. A unit test imports `*` from `src/index.ts` and checks that every runtime export name, including the gesture exports from T20, appears as a heading in `README.md`.
5. `npm run check:keymap` passes. `packages/keymap/package.json` has no `dependencies` (A11, owner decision Q7).
6. Manual, by the tester: `examples/vanilla.html` served from `packages/keymap/` with the built `dist/` runs a combo in Firefox and Chromium. The tester records this in TEST_REPORT.md.

**Files:** `packages/keymap/src/{dom,recorder,storage,index}.ts`, `packages/keymap/test/{dom,recorder,storage,readme}.test.ts`, `packages/keymap/README.md`, `packages/keymap/examples/**`. **Depends on:** T20. **Parallel with:** T7 or T21.

### T6 — Model: rooms, faces, units, surface typing

**Goal:** the pure model behind R5.2–R5.4 and R6.1.

**Build:** `src/model/room.ts` (`createRoom`, `faceRect(room, face)`, `faceNormal`, `roomBounds`, `modelBounds`), `typing.ts` (`typeSurfaces`, memoized), `units.ts` (format and parse, §3.5), `geometry.ts` (EPS, rounding, rectangle overlap).

**Acceptance criteria** (unit tests):
1. One room: floor, roof and four external walls (A1).
2. Two rooms sharing a full wall: both walls are internal. The same with a partial overlap: still internal (R5.4). Rooms touching only at a corner edge, or walls in the same plane facing the same way: external (A2).
3. A room stacked on top with an overlapping footprint: the lower top becomes a ceiling and the upper bottom stays a floor. A 1 cm gap leaves a roof (A2).
4. An override wins over the automatic type, is reported as `overridden`, and stays on that face key after the room changes size. Removing it brings back the automatic type (R5.3, A3 model part).
5. Units: formatting and parsing each listed form, round-trips at 1/16" and 1 mm, and rejection of bad input with a message (R6.1).
6. Typing 50 rooms takes under 5 ms in Vitest (logged, not asserted strictly: CI machines vary; it fails only above 50 ms).

**Files:** `src/model/{room,typing,units,geometry}.ts` and their `*.test.ts`. **Depends on:** T2 (`types.ts`). **Parallel with:** T4 or T20.

### T7 — Model: edit operations

**Goal:** the pure operations behind R5.6–R5.10.

**Build:** `src/model/ops.ts`: `pushFace` (partner set, clamp, snapping helper), `moveRooms`, `duplicateRooms`, `deleteRooms`, `setRoomProps` (name, base, height, width, depth, with the same clamp), `setTypeOverride` / `clearTypeOverride`, `addRoom`.

**Acceptance criteria** (unit tests):
1. Pushing a wall out by 1 step grows the room by 1 step. Pulling it in shrinks it. Top and bottom change the height or the base (R5.6, R5.7).
2. A shared wall between A and B: pushing A's wall moves B's wall too, so they stay adjacent and internal. With three rooms in a row along the same plane, all of them move together (R5.8, D10).
3. Clamp: pulling a wall past the opposite wall leaves a width of exactly one grid step. A shared move that would collapse the neighbour is clamped for both (R5.9).
4. Snapping: `snapValue` is absolute on the grid when snap is on, and the identity when off.
5. `duplicateRooms` gives new ids, `" copy"` names, kept overrides and the offset in x, y and z (z shifts the base). A zero offset gives rooms at exactly the same coordinates. `moveRooms` changes x and y only.
6. Every op returns the same `Model` object when nothing changed (so `transact` adds no step), and never mutates its input (frozen inputs in the tests).

**Files:** `src/model/ops.ts`, `src/model/ops.test.ts`. **Depends on:** T6. **Parallel with:** T20 or T5.

### T21 — User preferences store, grid and units commands

**Goal:** the user-preferences store of §3.11 (R6.3, D14, D24) with the gesture policy of §3.9 (R4.4), and the commands that change units, grid and snap. No dialog UI (T10 builds it).

**Build:**
- `src/prefs/schema.ts`: the `solid-prefs` v1 format, built-in defaults, `parsePrefs` and `serializePrefs` (§3.11).
- `src/prefs/gestures.ts`: `GESTURES = ['pan', 'orbit', 'zoom']`, the defaults table of §3.9, `isReserved = plainButtons('left', 'right')`, and `gestureTable(prefs)` (memoized on the prefs object), all on top of T20's `GestureTable`.
- `src/prefs/storage.ts`: load `solid.prefs.v1` at startup (reporting any parse problem once), and save whenever `state.prefs` changes. It never reads or writes `solid.keymap.v1`.
- `src/prefs/project.ts`: `settingsFromPrefs(prefs): ProjectSettings`, used at startup and by `file.new` (T17).
- `src/features/prefs/commands.ts`: `prefs.open` (`o p`; opens the dialog, a stub until T10), `prefs.apply`, `prefs.setGestures`, `prefs.resetGestures`. `prefs.setGestures` and `prefs.apply` return `bad-args` with a message for a reserved chord, an unknown gesture or a conflict.
- `src/features/grid/commands.ts`: `grid.setSize { size }` (without arguments: opens Preferences with the grid field focused), `grid.toggleSnap` (`g s`).
- `src/features/units/commands.ts`: `units.toggle` (`u t`), `units.setIP`, `units.setSI`, with toolbar entries. All of these go through `ctx.setProjectSettings`.
- `src/main.tsx`: load the preferences, build the initial state with `project.settings = settingsFromPrefs(prefs)`, and start the save subscriber.

**Acceptance criteria:**
1. Unit: `serializePrefs` → `parsePrefs` round-trips. A missing field takes its default. An invalid field (grid size ≤ 0 or not finite, unknown units, non-boolean snap, reserved or invalid gesture chord, unknown gesture) takes its default with a message. A wrong `format`, a `version` above 1 or bad JSON gives all defaults with a message. Nothing throws.
2. Unit: `units.toggle`, `units.setSI`, `grid.setSize { size: 0.5 }` and `grid.toggleSnap` change `project.settings` and `prefs` together, and add no undo step (D24). `grid.setSize` refuses 0, a negative size and `NaN` with `bad-args`.
3. Unit: `prefs.setGestures` refuses plain `Left` and plain `Right` (the message cites R4.4) and a chord already bound to another gesture, and accepts `Alt+Right`, `Ctrl+Shift+Left` and `Middle` (after pan is moved off it). `prefs.resetGestures` restores the defaults. None of these touch `project.settings`.
4. Unit: with stored prefs `{ units: 'SI', gridSize: 0.5, snap: false }`, the initial state's `project.settings` equals them. With nothing stored, it equals the built-in defaults (IP, 0.3048 m, snap on).
5. e2e (both browsers): `__solid.run('units.toggle')` and `__solid.run('grid.toggleSnap')`, then a reload: the new project starts in SI with snap off, and `localStorage['solid.prefs.v1']` holds them. A value written to `solid.keymap.v1` survives untouched, and clearing it does not change the preferences (A13 part, D14). (The keyboard does not exist until T8, so this task drives the commands through the hook. T8 checks `u t` and `g s` from the keyboard.)
6. e2e: a corrupt `solid.prefs.v1` (set through `page.addInitScript`) still starts the app with the defaults, and the problem is reported once through `ui.notify` (the status bar shows it from T8 on).

**Files:** `src/prefs/**` (+ tests), `src/features/{prefs,grid,units}/commands.ts`, `src/main.tsx`, `e2e/prefs.spec.ts`. **Depends on:** T2, T20. **Parallel with:** T5.

### T8 — App shell and keyboard wiring

**Goal:** keys and toolbar both drive the registry, the combo panel is visible, and bindings persist (R2.2, R3.4, R3.5, R3.7, R3.8).

**Build:**
- `src/keyboard/dispatcher.ts`: builds the `BindingTable` from every command's `defaultKeys` and `keyContext` plus the stored overrides, attaches `attachKeymap(window, …)`, and runs matches with `source: 'keyboard'`. It passes `contexts: () => state.mode.kind === 'idle' ? ['global'] : [state.mode.kind, 'global']` to the matcher, so a modal mode's bindings win over global ones (D22). It is paused while `state.dialog` is set. It also shows "not available" for disabled commands, and "Finish or cancel the paste first" for `reason: 'mode'`.
- `src/keyboard/bindings.ts`: a small store holding the current `BindingTable`, with `apply(overrides)`, `export()`, `import(json)` and `resetAll()`, saved to `solid.keymap.v1`. The shortcut manager (T16) uses it.
- `src/ui/Toolbar.tsx`: rendered from `registry.list()` entries that have `toolbar`. The tooltip shows the name and the current shortcut(s), and disabled commands are greyed out. Each button calls `registry.run(id, undefined, 'toolbar')`.
- `src/ui/StatusBar.tsx`: the last command and its result, messages (including `ui.notify`), units, and snap state.
- `src/ui/ComboPanel.tsx`: while a combo is pending, shows the keys typed so far and each candidate's keys and command name. A complete match shows "Enter → <name>". It uses `aria-live="polite"`.
- A defaults test: the default set across all commands has no conflicts within any context and contains every R3.8 row from §3.4.
- `src/features/tool/commands.ts`: `tool.select`.
- `src/features/keymap/commands.ts`: `keymap.openManager` (opens an empty dialog stub until T16).
- `src/ui/DialogHost.tsx`: renders the dialog named by `state.dialog` as a modal (`<dialog>`), where Esc closes it. It imports two stubs that T8 creates, `src/ui/PreferencesDialog.tsx` and `src/ui/shortcuts/ShortcutManager.tsx`, so T10 and T16 each fill in only their own file.
- `src/main.tsx`: start the dispatcher.

**Acceptance criteria:**
1. e2e (both browsers): pressing Ctrl+Z, and clicking the Undo toolbar button, each log one `edit.undo` run in `__solid.log()`, with sources `keyboard` and `toolbar` (R2.2, A6 groundwork).
2. e2e: with a test-only binding set through `__solid`, typing `k` shows the combo panel with the candidates and names. Esc hides it, and Backspace removes a key (R3.4, A8).
3. e2e: typing letters in a text field (the Inspector stub gets one text input for this test) runs nothing and starts no combo. Esc leaves the field (R3.5).
4. e2e: after `bindings.apply` (through `__solid`) and a page reload, the new binding works and the old one does not (R3.7, A7 groundwork).
5. Unit: the defaults test above. The dispatcher pauses while `state.dialog` is set. A disabled command's shortcut is consumed and reports "not available".
6. Unit (D22, D23): with test-only commands bound to `ArrowUp` in `global` and in a test context, and `state.mode` set to that context, `ArrowUp` runs only the context's command. A global shortcut whose command does not allow the mode is consumed and reports "Finish or cancel the paste first". A global command that allows the mode runs. Back in `idle`, `ArrowUp` runs the global command.
7. e2e: `u t` and `g s` from the keyboard switch the units and snap shown in the status bar (T21's commands, R3.8 defaults).

**Files:** `src/keyboard/**`, `src/ui/{Toolbar,StatusBar,ComboPanel,DialogHost}.tsx` (+ CSS modules), `src/ui/PreferencesDialog.tsx` and `src/ui/shortcuts/ShortcutManager.tsx` (stubs only), `src/features/tool/commands.ts`, `src/features/keymap/commands.ts`, `src/ui/Inspector.tsx` (the test input only), `src/main.tsx`, `e2e/keyboard.spec.ts`. **Depends on:** T2, T5, T21. **Parallel with:** T9.

---

## 6. Tasks: canvas, rooms and editing

### T9 — Canvas: renderer, grid, camera navigation with gesture bindings

**Goal:** a navigable 3D canvas (R4.1, R4.3, R4.4, R4.5 with an empty model).

**Build:**
- `src/canvas/{renderer,grid,camera,pointer}.ts`. `pointer.ts` tracks the cursor's grid point for paste at cursor and draw box. `camera.ts` does pan, orbit, drag zoom and wheel zoom (§3.6).
- `src/canvas/Viewport.tsx`: mounts the renderer and routes pointer and wheel events. On `pointerdown` it asks `gestureTable(state.prefs).gestureFor(gestureChordFromEvent(e))` (T20, T21). A bound gesture goes to the camera, with the 4 px click-versus-drag rule for left-button gestures. Anything else goes to the active tool. It suppresses `contextmenu` and middle-button `mousedown` defaults on the canvas. The tool interface is `src/canvas/tools/types.ts`, and an empty `select` tool is registered.
- Extend `src/testing/hook.ts` with `camera()`.
- `src/features/view/commands.ts`: `view.home`, `view.zoomExtents`, with `modes: ['idle', 'pastePreview']` (D23).

**Acceptance criteria:**
1. e2e (both browsers), default bindings:
   - middle-drag pans: the target moves and the view direction is unchanged;
   - Shift+middle-drag orbits: the view direction changes and the distance to the pivot is unchanged;
   - Ctrl+middle-drag zooms: the distance changes and the view direction does not;
   - the wheel zooms: the distance changes (A10, R4.3).
2. With an empty model, the orbit pivot is the origin (R4.5). Unit: the pivot is the selection's bbox centre, else the model's, else the origin. It is tested with a stubbed selection, because selection arrives in T12.
3. e2e (both browsers), rebinding through `__solid.run('prefs.setGestures', …)`: orbit = `Alt+Right`, pan = `Shift+Left`, zoom = `Ctrl+Alt+Middle`. Then Alt+right-drag orbits and no context menu opens, Shift+left-drag pans, Ctrl+Alt+middle-drag zooms, and plain middle-drag and Shift+middle-drag do nothing. After a reload the new bindings still work (R4.4, A10).
4. e2e: with pan bound to `Shift+Left`, a Shift+left click without movement does not move the camera and reaches the tool as a click (checked through a tool-event counter on the hook, since selection arrives in T12).
5. The grid draws at the project's grid size. `snapPoint` respects `snap` (unit) (R4.1).
6. Render-on-demand: no frames render while idle (a unit or e2e counter).

**Files:** `src/canvas/{renderer,grid,camera,pointer}.ts`, `src/canvas/Viewport.tsx`, `src/canvas/tools/{types,select}.ts`, `src/features/view/commands.ts`, `src/testing/hook.ts`, `e2e/navigation.spec.ts`, and unit tests. **Depends on:** T2, T21. **Parallel with:** T8.

### T10 — Orbit cube, view commands, Preferences dialog

**Goal:** R4.2, and the Preferences dialog for units, grid size, snap (R4.1, R6.3) and mouse gestures (R4.4).

**Build:**
- `src/canvas/orbitCube.ts` (§3.6) and view animation in `camera.ts`.
- `src/features/view/commands.ts`: `view.setOrientation { direction }`, `view.top|bottom|front|back|left|right|home`, `view.orbitToSelection` (frames the pivot box), all with `modes: ['idle', 'pastePreview']`. Its no-argument behaviour on an empty model frames the origin.
- `src/ui/PreferencesDialog.tsx` (+ `src/ui/prefs/GestureEditor.tsx`), opened by `prefs.open` (`o p`). It works on a **draft**:
  - **Units, grid and snap:** a units switch, a unit-aware grid-size input with validation messages, and a snap checkbox. A note says "These apply to this project and are remembered for new projects" (R6.3).
  - **Mouse gestures:** one row each for Pan, Orbit and Zoom, with chord chips (`Shift+Middle`) that can be removed, and "Add" that opens a capture area: the user holds modifiers and presses a mouse button inside it (`gestureChordFromEvent`; the area suppresses the context menu). Plain left and plain right are refused there with the message "Plain left and right clicks are reserved for selecting" (R4.4). A conflict (one chord on two gestures) shows on both rows and disables Save. A gesture with no chord shows the note of §3.9. "Reset gestures" restores the defaults. A line says "The mouse wheel always zooms". There is no gesture entry in the shortcut manager.
  - **Save** runs `prefs.apply` once with the whole draft. **Cancel** and Esc discard it.

**Acceptance criteria:**
1. e2e: clicking the cube's Top face makes the camera look straight down, with north (+y) up on the screen. A corner click gives an isometric direction. An edge click gives a 45° direction. Each runs `view.setOrientation` (A10).
2. e2e: the cube turns with the main camera after an orbit (its rotation matches within 1°).
3. e2e: changing the grid size in Preferences changes the grid spacing and the snap step. Turning snapping off allows off-grid values (R4.1). After a reload, the new project has the new grid size and snap (R6.3, A13).
4. e2e (both browsers), real mouse input in the capture area: rebind Orbit to Alt+right, Save, reload. Alt+right-drag orbits, and Shift+middle-drag no longer does (R4.4, A10).
5. e2e: capturing a plain left click or a plain right click shows the refusal and adds no chip (A10). Capturing Shift+middle for Pan (Orbit's default) shows the conflict on both rows and disables Save. Removing one chip enables Save (R4.4).
6. e2e: Cancel after edits leaves `state.prefs` and `project.settings` unchanged.
7. The `v t`, `v h`, `f` and `o p` defaults work from the keyboard (e2e).

**Files:** `src/canvas/{orbitCube,camera}.ts`, `src/features/view/commands.ts`, `src/ui/PreferencesDialog.tsx`, `src/ui/prefs/**`, `e2e/view.spec.ts`, `e2e/preferences.spec.ts`. **Depends on:** T8, T9. **Parallel with:** T16.

### T11 — Draw box and room rendering

**Goal:** R5.1 and the visible automatic typing (A1, A2).

**Build:**
- `src/canvas/sceneSync.ts`: room meshes, per-type colours and the override marker. `src/canvas/Legend.tsx` is a small colour legend over the viewport.
- `src/canvas/tools/drawBox.ts` with the height field (`src/ui/HeightPrompt.tsx`).
- `src/features/room/commands.ts`: `room.drawBox`. Without arguments it activates the tool. With arguments it adds the room through `ops.addRoom` in one `transact`. Default key `b`.

**Acceptance criteria:**
1. e2e (both browsers): `b`, then two clicks on the grid, then a height of `12'` and Enter creates one room with snapped corners and a height of 3.6576 m. Its six faces are typed floor, roof and 4 external walls in `__solid.state()` (A1).
2. e2e: drawing a second room sharing a wall makes both walls internal. Drawing a room starting on the first room's roof stacks it (base = the lower top), and the lower top becomes a ceiling (A2).
3. e2e: the canvas pixel at a face's `screenPoint` has that face type's colour (one check per type, `readPixels`).
4. e2e: Esc during drawing cancels and adds no undo step. One draw is one undo step: undo removes the room and redo restores it (R5.11).
5. The toolbar "Draw box" button does the same as `b` (A6 pattern).

**Files:** `src/canvas/{sceneSync.ts,Legend.tsx}`, `src/canvas/tools/drawBox.ts`, `src/canvas/Viewport.tsx` (tool wiring and legend only), `src/ui/HeightPrompt.tsx`, `src/features/room/commands.ts`, `e2e/draw.spec.ts`. **Depends on:** T7, T10. **Parallel with:** T16 or T17.

### T12 — Selection

**Goal:** R5.5 and the orbit pivot from the selection (R4.5, A5).

**Build:**
- `src/canvas/picking.ts`: raycast to a `(roomId, face)`.
- The `select` tool: click selects, Shift-click toggles, a click on empty space clears.
- `src/features/selection/commands.ts`:
  - `selection.selectSurface { roomId, face, toggle }` (without arguments: the surface under the cursor);
  - `selection.selectRoom` (`s r`: the rooms of the selected surfaces);
  - `selection.selectAll`;
  - `selection.clear` (Esc).
- Highlight in `sceneSync.ts`. `screenPoint` added to the hook.

**Acceptance criteria:**
1. e2e: clicking a wall selects that surface. Shift-click adds a second one, and Shift-click again removes it. Clicking empty space clears (R5.5).
2. e2e: with a surface selected, typing `s` `r` selects the whole room. With nothing selected it reports "not available" and changes nothing (A5).
3. e2e: Esc clears the selection. Esc while a combo is pending only cancels the combo (A8, R3.3).
4. e2e: with a room selected, Shift+middle-drag orbits about that room's bbox centre (`camera().pivot`). With nothing selected, it orbits about the model's centre (R4.5, A10).
5. Picking 50 rooms takes under 2 ms per raycast (logged).

**Files:** `src/canvas/{picking,sceneSync}.ts`, `src/canvas/tools/select.ts`, `src/features/selection/commands.ts`, `src/testing/hook.ts`, `e2e/selection.spec.ts`. **Depends on:** T11. **Parallel with:** T17.

### T13 — Surface drag and nudge

**Goal:** R5.6–R5.9 in the UI (A4).

**Build:**
- Drag in the `select` tool (§3.6, D9).
- `src/features/surface/commands.ts`: `surface.push { roomId, face, distance }`. Without arguments it pushes every selected surface out one step.
- `src/features/nudge/commands.ts`: the 8 nudge commands (D11). Nudging surfaces uses `pushFace`, nudging rooms uses `moveRooms`, and each run is one `transact`.

**Acceptance criteria:**
1. e2e (both browsers): selecting a wall and dragging it 2.4 grid steps outward ends 2 steps out (snapped). The room size and `__solid.log()` show exactly one `surface.push`, and one undo restores the size (A4, R2.3).
2. e2e: ArrowRight moves a selected surface out 1 step. Shift+ArrowLeft moves it in 10 steps (clamped at one grid step) (A4, R5.9).
3. e2e: dragging a shared wall keeps both rooms adjacent, and their walls stay internal (R5.8).
4. e2e: with a room selected (`s r`), ArrowUp moves it 1 step north and Shift+ArrowRight moves it 10 steps east (R5.7).
5. e2e: snap off, then a drag gives an unsnapped result.
6. e2e: Esc during a drag restores the preview and adds no step.

**Files:** `src/canvas/tools/select.ts`, `src/features/{surface,nudge}/commands.ts`, `e2e/edit-surface.spec.ts`. **Depends on:** T12. **Parallel with:** T15a.

### T14 — Inspector

**Goal:** R5.12, R5.3 (override UI), A3, and unit-aware display of every length (R6.1).

**Build:**
- `src/ui/Inspector.tsx`:
  - with one room selected: name, base elevation, height, width and depth;
  - with one surface selected: also its type, as a select with "Automatic (<auto type>)" plus the five types, and a "Reset to automatic" button;
  - with several selected: a count only.
- Each field commits on Enter or blur through a command:
  - `room.setName`, `room.setBaseElevation`, `room.setHeight`, `room.setSize`;
  - `surface.setType`, `surface.resetType`.
  - Without arguments, each of these focuses its field.
- Lengths are shown and parsed in the project's current units (`project.settings.units`). The units commands themselves come from T21.
- Invalid input shows a message and runs nothing.

**Acceptance criteria:**
1. e2e: setting the type of an external wall to internal shows it as overridden. It survives pushing that wall, adding a neighbour room, and undo/redo of those edits. "Reset to automatic" restores the automatic type, and that reset can itself be undone (A3).
2. e2e: editing the height to `9' 6"` in IP, then switching to SI with `u t`, shows `2.896 m`. Typing `3 m` sets 3.0 m. Each height edit is one undo step, and the unit switch is none (R5.11, R6.1, D24).
3. e2e: an invalid entry (`abc`) shows an error and adds no step.
4. e2e: the Inspector reflects keyboard nudges right away.
5. Unit: each new command's no-argument behaviour focuses the right field (through a `UiPort` spy).

**Files:** `src/ui/Inspector.tsx` (+ CSS), `src/features/room/commands.ts` (property commands), `src/features/surface/commands.ts` (type commands), `e2e/inspector.spec.ts`. **Depends on:** T13. **Parallel with:** T15a or T15b.

### T15a — Clipboard format, paste pipeline, copy, cut, delete, paste in place

**Goal:** the core of R5.10 (§3.10): the versioned clipboard format, the pipeline with its strategy interface, the `inPlace` strategy, and copy, cut, delete and paste in place (R5.11, A6, A6.1 in-place part). No preview yet.

**Build:**
- `src/clipboard/format.ts`: `makePayload`, `serializePayload`, `parsePayload` (§3.10), using `validateRoom` from `src/model/project.ts` (T17).
- `src/clipboard/pipeline.ts`: `PlacementStrategy`, `registerStrategy`, `getStrategy`, `beginPaste` and `commitPaste`. `beginPaste` already handles both outcomes of `start` (place at once, or `ctx.setMode` to `pastePreview`), so T15b only adds strategies, commands and UI.
- `src/clipboard/strategies/inPlace.ts`.
- `src/features/clipboard/commands.ts`, with toolbar entries:
  - `edit.copy` and `edit.cut` act on the selected rooms (D13), and cut is one step;
  - `edit.paste` = paste in place (`Ctrl+V`), disabled while the clipboard is empty;
  - `edit.delete` removes the selected rooms;
  - pasted rooms are selected afterwards;
  - with only surfaces selected, copy, cut and delete are disabled and do nothing (owner decision Q6).

**Acceptance criteria:**
1. Unit: `serializePayload` → `parsePayload` round-trips a two-room payload with overrides. `parsePayload` rejects a wrong `format`, `version: 2` ("made by a newer version of solid") and a bad room, each with its message. The stored payload is a copy by value: later model edits do not change it.
2. Unit (pluggability): a test-only strategy registered in the test places rooms through `beginPaste` without any change to the pipeline or to `inPlace`. A test-only interactive strategy makes `beginPaste` set `mode` to `pastePreview` and adds no undo step. `commitPaste` is one `transact`: new ids, `" copy"` names, kept overrides, the given offset, and the new rooms selected.
3. e2e (both browsers): for each of copy, cut, paste, delete, undo and redo, the keyboard path and the toolbar path from the same starting project give identical `__solid.state().project`, ignoring new ids (A6).
4. e2e: copy a room, then `Ctrl+V`: the new room has exactly the original's x, y, base, width, depth and height, it is selected, and one undo removes it. Cut, then `Ctrl+V`, puts the room back in its place (R5.10, A6.1).
5. e2e: cut then undo restores the room with the same id. Delete then redo removes it again (R5.11).
6. e2e: with only a surface selected, `Ctrl+C`, `Ctrl+X` and `Delete` report "not available" and change nothing, and the clipboard stays as it was (Q6).
7. e2e: Backspace deletes like Delete. Backspace inside a pending combo edits the combo instead (R3.3).

**Files:** `src/clipboard/{format,pipeline}.ts`, `src/clipboard/strategies/inPlace.ts` (+ tests), `src/clipboard/types.ts` (only if a type needs a fix), `src/features/clipboard/commands.ts`, `e2e/clipboard.spec.ts`. **Depends on:** T12, T17 (`validateRoom`). **Parallel with:** T13 or T14.

### T15b — Paste previews: paste at cursor and paste adjacent

**Goal:** the two interactive paste modes of R5.10, with the ghost, the modal preview and its reassignable keys (A6.1, §3.10, D22, D23, D25).

**Build:**
- `src/clipboard/strategies/atCursor.ts` and `adjacent.ts` (§3.10 table), registered with the pipeline.
- `src/features/clipboard/commands.ts`: add `edit.pasteAtCursor` (`Ctrl+Shift+V`) and `edit.pasteAdjacent` (`p a`), with toolbar entries next to Paste.
- `src/features/paste/commands.ts`: `paste.side.left|right|back|front|above|below`, `paste.side.next|prev`, `paste.confirm`, `paste.cancel`, all with `keyContext: 'pastePreview'`, `modes: ['pastePreview']`, category "Paste preview", and the defaults of §3.4. `paste.side.*` are enabled only for strategies with `act` (adjacent).
- `src/canvas/ghost.ts`: the translucent, unpickable ghost (§3.6).
- `src/canvas/Viewport.tsx`: while `mode` is `pastePreview`, gestures still go to the camera; other pointer moves update the ghost through `strategy.pointer` (not the store); a plain left click runs `paste.confirm` with source `mouse` when the strategy has `confirmOnClick`; tools get no pointer events.
- `src/ui/PastePreviewPanel.tsx`, over the viewport: the mode name and the **current** bindings of the preview commands (read from the binding table, so rebinding shows), for example "←→↑↓ PgUp PgDn: side · Tab: next · Enter: place · Esc: cancel".
- `src/testing/hook.ts`: `ghost()`.

**Acceptance criteria:**
1. e2e (both browsers): copy a room, `Ctrl+Shift+V`, move the mouse over two grid points: `ghost()` follows the snapped cursor each time and the model is unchanged. A click places the copy there (its south-west corner on the clicked grid point, same base), selected, as one undo step (A6.1).
2. e2e: Esc during the at-cursor preview leaves the model, the selection and the undo history unchanged, and `mode` returns to `idle` (A6.1).
3. e2e: `p a` shows the ghost on the right (east, touching). ArrowUp moves it to the back (north), PageUp above (base = the original's top), PageDown below. Tab cycles right, back, left, front, above, below, and Shift+Tab goes back. Enter places it. Placed on the right, the shared walls of the original and the copy become internal. Placed above, the original's roof becomes a ceiling (A6.1, A2).
4. e2e: a plain left click also confirms paste adjacent. Esc cancels it with no change.
5. e2e: while a paste-adjacent preview shows, ArrowLeft moves the ghost and does not nudge anything; `Ctrl+Z` and a click on the toolbar Undo button both report "Finish or cancel the paste first" and change nothing (D22, D23). Pan and orbit gestures and `v t` still work, and the preview is still there afterwards.
6. e2e (shortcut manager, R3.6): rebind `paste.side.next` to `Space`, Save: the next preview cycles with Space, and Tab no longer cycles. `ArrowLeft` on `paste.side.left` and on `nudge.left` is not shown as a conflict. Binding `Enter` to `paste.cancel` as well as `paste.confirm` is shown as a conflict. The preview panel shows the new keys.
7. e2e: the toolbar "Paste at cursor" and "Paste adjacent" buttons start the same previews as the keys. After clicking the "Paste adjacent" button, Enter places the copy and does not click the button again.
8. Unit: `adjacent` offsets for every side on a two-room group (bounding-box based); `atCursor` with snap on and off; both strategies with options (`{ side }`, `{ at }`) place at once without a preview; without a pointer position, `atCursor` starts on the originals.

**Files:** `src/clipboard/strategies/{atCursor,adjacent}.ts` (+ tests), `src/features/clipboard/commands.ts`, `src/features/paste/commands.ts`, `src/canvas/ghost.ts`, `src/canvas/Viewport.tsx` (paste preview routing only), `src/ui/PastePreviewPanel.tsx`, `src/testing/hook.ts`, `e2e/paste-preview.spec.ts`. **Depends on:** T15a, T16 (AC 6 uses the manager). **Parallel with:** T14.

### T16 — Shortcut manager

**Goal:** R3.1, R3.6, R3.7 in the UI (A7, A9).

**Build:** `src/ui/shortcuts/ShortcutManager.tsx` (+ components) in the dialog host. `keymap.openManager` opens it. It works on a **draft** of the binding overrides:
- **List and search:** every command from `registry.list()`, grouped by category, with name, description and binding chips. Commands with a `keyContext` other than `global` show it ("Active only during a paste preview"). One search box matches the command name, the description or the formatted keys. A "search by keys" toggle captures a key press with the recorder and filters by it. Pan, orbit and zoom are not commands, so they are not listed. A note links to Preferences for mouse gestures (R4.4).
- **Add, edit, remove:** capture through `createRecorder`, with a live preview of the keys. A chip can be removed.
- **Conflicts** (A9): `findConflicts` per context (D22). Shown inline on both commands, plus a summary at the top, each with a "remove the other binding" action. **Save is disabled while exact conflicts exist.** The same keys in two contexts are not a conflict. Browser-reserved shortcuts get a warning, but are not blocked.
- **Reset:** "Reset" per command and "Reset all" restore the defaults.
- **Save and Cancel:** Save runs `keymap.apply { overrides }`. Cancel discards the draft.
- **Export and import:** Export downloads `solid-keymap.json`. Import reads a file into the draft and shows any errors.

**Acceptance criteria:**
1. e2e (both browsers):
   - rebind `edit.undo` to the combo `u n`, `edit.copy` to `Alt+C`, and `selection.selectRoom` to `Ctrl+Shift+R`, then Save;
   - the new shortcuts work, and the old `Ctrl+Z`, `Ctrl+C` and `s r` no longer do;
   - after a reload they still work;
   - export, then Reset all, then import the file, then Save: the new bindings are back (A7).
   `Ctrl+Shift+R` is a hard reload in both browsers, so the test first checks that capturing it shows the browser-reserved warning. It then uses `Ctrl+Alt+R` for `selection.selectRoom` instead.
2. e2e: binding `Ctrl+Y` to `edit.copy` shows a conflict with `edit.redo` on both rows and disables Save. Removing one makes Save available (A9).
3. e2e: searching "undo" finds `edit.undo`. Capture-searching Ctrl+Z also finds it.
4. e2e: global shortcuts do not fire while the manager is open (D16). Esc closes it without saving.
5. e2e: Reset on one command restores only that command's defaults.
6. e2e: the manager lists no pan, orbit or zoom entry, and shows the note pointing to Preferences (R4.4). Unit, with test-only commands in a second context: the same keys in two contexts are not a conflict, and the same keys twice in one context are (D22).

**Files:** `src/ui/shortcuts/**`, `src/features/keymap/commands.ts`, `e2e/shortcut-manager.spec.ts`. **Depends on:** T8. **Parallel with:** T10 or T11.

### T17 — Save, Open, New

**Goal:** R6.2, R6.3 (project side), A13.

**Build:**
- `src/model/project.ts` (§3.8), including `validateRoom` for T15a.
- `src/features/file/commands.ts`:
  - `file.new` asks for confirmation if the project has changed, then starts an empty model with `settingsFromPrefs(state.prefs)` (T21);
  - `file.save` downloads the file, with the project's settings;
  - `file.open { text }` loads the given text, and without arguments opens the picker. The opened project uses the file's units, grid size and snap, and the preferences do not change (D24).
- After a new or open, the history is cleared and the selection is empty.
- A dirty flag and the `beforeunload` guard.

**Acceptance criteria:**
1. Unit: `toProjectJson` → `fromProjectJson` round-trips a model with overrides and both unit systems. Each rejection case in §3.8 gives its message. `validateRoom` accepts a valid room and rejects each bad field.
2. e2e (both browsers): draw 3 rooms (one stacked) and override a type, then Save. Catch the download, reload the page, Open that file through the file chooser. `__solid.state().project` deep-equals the saved one, and undo is unavailable (A13, R6.2).
3. e2e: opening an invalid file leaves the current model unchanged and shows the error.
4. e2e: `Ctrl+S` and `Ctrl+O` do not trigger the browser's own save/open dialogs (`preventDefault`).
5. e2e (R6.3, A13): with preferences IP / 1 ft / snap on, open a file saved with SI / 0.5 m / snap off. The project shows SI, 0.5 m and snap off, and `state.prefs` is unchanged. `Alt+N` (new) then gives IP / 1 ft / snap on again.
6. Unit: changing units, grid or snap marks the project as changed, so `file.new` asks for confirmation.

**Files:** `src/model/project.ts` (+ test), `src/features/file/commands.ts`, `src/features/file/dirty.ts` (compares the current `ProjectState`, model and settings, with the one last saved, opened or created, and installs the `beforeunload` guard), `e2e/file.spec.ts`. **Depends on:** T6, T8, T21. **Parallel with:** T11 or T12.

---

## 7. Tasks: responsiveness and documentation

### T18 — Responsiveness with 50 rooms

**Goal:** R4.6, measured and fixed where needed.

**Build:**
- `e2e/fixtures/rooms-50.solid.json`: 25 rooms in a 5×5 grid, ×2 storeys, all adjacent. A script generates it.
- `__solid.perf()`: per-event main-thread time (command + typing + scene sync, through `performance.measure`) and rAF frame intervals.
- `e2e/perf.spec.ts` runs scripted orbit, pan, drag, 20 nudges, and a paste-at-cursor ghost of 10 rooms following 50 pointer moves, on the fixture.
- Fix any hot spots found.

**Acceptance criteria:**
1. In the sandbox, in Firefox (Xvfb, llvmpipe) and Chromium (SwiftShader), with 50 rooms:
   - per-event main-thread time p95 ≤ 8 ms for drag pointermove, for a nudge, and for a ghost pointermove;
   - frame interval p95 ≤ 34 ms during a scripted orbit.
   The PR and TEST_REPORT.md record median and p95 per browser.
2. CI runs `perf.spec.ts` in report-only mode (it logs the numbers and never fails on them, because runner hardware varies). The sandbox numbers are the gate.
3. Each nudge on the fixture is still one undo step. Surface types are correct after 20 nudges (a regression check).
4. Manual, by the owner in the T19 walk: no visible lag on the owner's Mac in Firefox and Chrome (R4.6).

**Files:** `e2e/perf.spec.ts`, `e2e/fixtures/**`, `scripts/make-fixture-50.mjs`, `src/testing/hook.ts`, plus any perf fixes, listed in the PR (normally `src/canvas/sceneSync.ts`, `src/canvas/ghost.ts`, `src/model/typing.ts`). **Depends on:** T13, T14, T15b, T17.

### T19 — Docs, FLUID_INTERFACE.md, Phase 1 acceptance walk

**Goal:** R7, A14, and a recorded walk of A1–A14 and A6.1.

**Build (docs only):**
- `README.md`: what solid is, requirements, install, run, build, test, e2e (with the sandbox notes), and the project layout.
- `docs/OWNER_GUIDE.md`: the screen layout; drawing rooms; selecting; drag and nudge; the Inspector and overrides; units and grid; navigation and the orbit cube; **Preferences** (units, grid and snap as defaults for new projects, and mouse gesture bindings with the reserved plain left/right clicks); copy, cut and the **three paste modes** with the preview keys; the shortcut manager (both shortcut kinds, combos, contexts, conflicts, export/import); save/open; the default shortcut table and the default gesture table. Short sentences, with steps the owner can follow.
- `docs/FLUID_INTERFACE.md` (R7.2), a sketch and not a contract:
  - solid will export per-room results keyed by solid's room `id` and `name`, with geometry summaries (floor area, volume, external wall/roof areas by orientation) and, in a later phase, loads (heating and cooling peak, perhaps hourly; open question SPEC §8);
  - how a fluid `room` object could pick these up (a JSON file imported into fluid, matched by an id field stored on the fluid room), which fields fluid would need, and what stays open;
  - written by reading fluid's docs read-only. Nothing is changed in fluid. Questions for fluid go to an issue on jwiens-agent/fluid only if one is actually needed.
- `packages/keymap/README.md`: final check against the code, including the gesture module.
- `docs/ACCEPTANCE.md`: a table of A1–A14 and A6.1, each with the test(s) that cover it, the tester's sandbox result in Firefox and Chromium, the CI Chrome result, and the owner's manual checklist (§9).

**Acceptance criteria:**
1. Every A1–A14 and A6.1 row in `docs/ACCEPTANCE.md` names its automated tests and their results at `main`'s current head in both sandbox browsers and in CI (A12, A14).
2. Following the README from a clean clone works (the tester follows it word for word).
3. The owner guide covers every R3.8 default, every paste preview key, every default gesture binding and every toolbar command (a tester checks this against `registry.list()` and `src/prefs/gestures.ts`).
4. `docs/FLUID_INTERFACE.md` exists, says it is a sketch, and names its open questions (R7.2).

**Files:** `README.md`, `docs/OWNER_GUIDE.md`, `docs/FLUID_INTERFACE.md`, `docs/ACCEPTANCE.md`, `packages/keymap/README.md`. **Depends on:** T16, T18.

---

## 8. Requirement traceability

| Requirement | Tasks |
| --- | --- |
| R1.1 browser app, Firefox and Chrome | T1, every e2e task |
| R1.2 keymap package | T3, T4, T20, T5 |
| R1.3 CI on PRs | T1 |
| R2.1–R2.4 command API, undo, list | T2 (+ every feature task registers its commands) |
| R3.1, R3.6 bind anything, manager | T3, T16, T15b (preview keys) |
| R3.2, R3.3 modifier shortcuts and combos | T3, T4, T8 |
| R3.4 combo panel | T8 |
| R3.5 editable fields | T5, T8 |
| R3.7 persistence, export/import | T5, T8, T16 |
| R3.8 defaults | T8 (+ each command's task) |
| R4.1 grid, snap | T9, T21, T10 |
| R4.2 orbit cube | T10 |
| R4.3 middle pan, Shift+middle orbit, wheel zoom | T9 |
| R4.4 gesture bindings in user preferences | T20, T21, T9, T10, T16 (not listed there) |
| R4.5 orbit centre | T9, T12 |
| R4.6 responsive with 50 rooms | T18 |
| R5.1 draw box | T11 |
| R5.2–R5.4 surface typing, overrides | T6, T11, T14 |
| R5.5 selection | T12 |
| R5.6–R5.9 drag, nudge, shared walls, clamp | T7, T13 |
| R5.10 copy/cut/paste, paste modes, pipeline | T7 (duplicate), T15a, T15b, with T3/T4/T8 (contexts) and T2 (modes) |
| R5.11 undo/redo coverage | T2, T11, T13, T14, T15a, T15b |
| R5.12 Inspector | T14 |
| R6.1 units | T6, T21, T14 |
| R6.2 save/open | T17 |
| R6.3 user preferences | T2 (state), T21, T10, T17 |
| R7.1, R7.2 docs | T5, T19 |
| A1, A2 | T6, T11 |
| A3 | T6, T14 |
| A4 | T13 |
| A5 | T12 |
| A6 | T8, T15a |
| A6.1 | T15a (in place), T15b (at cursor, adjacent, Esc) |
| A7 | T16 |
| A8 | T4, T8, T12 |
| A9 | T3, T16 |
| A10 | T9, T10, T12, T20, T21 |
| A11 | T1, T3, T20, T5 |
| A12 | T2 (rule B), review of every PR, T19 |
| A13 | T17, T21, T10 |
| A14 | T1, T19 |

---

## 9. Owner checks at the end of Phase 1 (not merge gates)

These go in `docs/ACCEPTANCE.md` (T19) as checklist O1. The owner runs them on the Mac in current Firefox and Chrome:

1. Draw, stack, drag, nudge, copy, paste (all three modes), undo and redo with 50 rooms loaded (`e2e/fixtures/rooms-50.solid.json`). Is there any visible lag (R4.6)?
2. Do Option and Shift shortcuts work as bound (D6)? Do the Mac delete key (Backspace) and fn+delete both delete? The defaults use Ctrl, not Cmd (owner decision Q1): do they work, and does binding a Cmd shortcut in the manager work?
3. Do middle-mouse pan, Shift+middle orbit and Ctrl+middle zoom work with the owner's mouse? In Preferences, rebind orbit to a right-button drag (for example Alt+right) and pan to Shift+left: do they work, with no context menu? Is a plain left or right click refused? (Trackpad gestures are out of scope. On a Mac, Ctrl+left click is often turned into a right click by the system, risk K10.)
4. Paste at cursor (`Ctrl+Shift+V`) and paste adjacent (`p a`): does the ghost follow smoothly, do the arrow keys, PageUp/PageDown and Tab pick the side you expect (D25), and do Enter, a click and Esc behave as expected?
5. Set SI units and a 0.5 m grid, reload: does a new project start with them? Open an older IP project: does it keep IP and its own grid (R6.3)?

---

## 10. Risks

| # | Risk | Mitigation |
| --- | --- | --- |
| K1 | Headless Firefox has no WebGL in the sandbox, and CI might differ | Firefox runs headed under `xvfb-run` everywhere (§2, D17). T1's smoke test asserts WebGL in CI and prints the renderer |
| K2 | Browsers reserve some shortcuts (Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab, Ctrl+Shift+R in Firefox) and pages cannot override them | The defaults avoid them. The manager warns through `browserReserved` |
| K3 | macOS: Option changes `key`, the delete key is Backspace, and Cmd is the usual modifier | `code`-based letters (D6), Backspace bound to delete. The defaults stay on Ctrl (owner decision Q1), and users can bind Meta (Cmd) shortcuts in the manager |
| K4 | Non-QWERTY layouts: shortcuts follow physical key positions | Accepted for Phase 1. The manager shows what was captured. `navigator.keyboard.getLayoutMap()` labels can come later (Chrome only) |
| K5 | Software GL in the sandbox and CI is slower than the owner's GPU | The perf gate measures main-thread time and uses sandbox numbers. CI is report-only. The owner checks the feel (§9) |
| K6 | Float drift with the 0.3048 m grid | Rounding to 1e-6 m after every op, EPS of 0.5 mm, and unit tests with long nudge sequences |
| K7 | Overlapping room volumes are allowed and may type oddly. Paste in place creates them on purpose | Out of scope for Phase 1. A later phase may validate them. The pasted rooms are selected, so the next move separates them |
| K8 | CI time grows with e2e | Target under 6 of the 10 minutes. Specs share fixtures through `__solid.run('file.open', {text})` instead of drawing through the UI each time. Revision 1 adds about four e2e specs (prefs, preferences, paste preview, more navigation); the T15b and T10 PRs report the job time |
| K9 | TypeScript 7 and typescript-eslint compatibility | D19: T1 picks the newest pair that works and records it |
| K10 | Some mouse chords never reach the page: on macOS, Ctrl+left click is usually turned into a right click (context menu); some Linux desktops take Alt+drag or Meta+drag to move windows | The defaults use only the middle button. The Preferences dialog captures what the browser actually delivers, so the user sees at once if a chord does not arrive. The owner checks it on the Mac (§9). CI under Xvfb has no window manager, so tests are not affected |
| K11 | A modal paste preview could leave the user "stuck" | The preview panel always shows the current keys, Esc (or its rebound key) always cancels, the toolbar explains why other commands are blocked, and gestures and view commands still work (D23) |
| K12 | Left-button gestures with modifiers (for example Shift+Left for pan) overlap with Shift-click selection | The 4 px click-versus-drag rule (§3.6): a click without movement still goes to the tool. T9 tests it |

---

## 11. Owner decisions (2026-12-08) and remaining open questions

The owner answered Q1–Q7 on 2026-12-08 (Spec amendment 1, PR #3). They are recorded here and applied throughout this revision.

| # | Question | Owner decision | Where it is applied |
| --- | --- | --- | --- |
| Q1 | On macOS, should Cmd mirror Ctrl in the default shortcuts? | **No.** The defaults use Ctrl. Users can bind Cmd (Meta) shortcuts themselves | §3.3, §3.4, K3, §9 item 2 |
| Q2 | Arrow keys on a selected surface | **Up/Right push out, Down/Left pull in**, reassignable like every binding | D11, §3.4 |
| Q3 | Are pan, orbit and zoom commands? | **No.** They are mouse gestures, bound in user preferences (any modifiers + left, right or middle drag; plain left/right cannot be assigned; conflicts shown), not in the shortcut manager. Discrete view actions are commands (SPEC R4.4) | §3.2, §3.6, §3.9, D21, T20, T21, T9, T10, T16 |
| Q4 | Paste behaviour | **`Ctrl+V` = paste in place, `Ctrl+Shift+V` = paste at cursor (ghost until a click, Esc cancels), plus paste adjacent (side by arrows, PageUp/PageDown or a cycle key; Enter or click confirms; Esc cancels).** One pipeline with pluggable strategies, a versioned clipboard format, and preview keys as reassignable bindings (SPEC R5.10) | §3.4, §3.10, D12, D13, D22, D23, D25, T15a, T15b |
| Q5 | Where are units, grid size and snap kept? | **In the project file and as persistent user preferences.** New projects start from the preferences; opened projects use their own values (SPEC R6.3) | §3.8, §3.11, D14, D24, T21, T10, T17 |
| Q6 | Copy, cut and delete with only surfaces selected | **Do nothing** | §3.10, T15a |
| Q7 | npm publishing | **Not in Phase 1.** `packages/keymap` stays publish-ready: no dependencies, and the standalone check stays | §3.3, §3.7, T5, T20 |

**Remaining open questions** (defaults chosen; the plan proceeds with them, and none blocks a task):

| # | Question | Default in this plan |
| --- | --- | --- |
| Q8 | When the user changes units, grid or snap in an **opened** project, should that also update the preferences for new projects? | Yes: every explicit change writes both. Only opening a file leaves the preferences alone (D24) |
| Q9 | Default key for paste adjacent (SPEC gives none), and its side mapping | `p a`; Up/Down = north/south, Right/Left = east/west, PageUp/PageDown = above/below, Tab/Shift+Tab cycle (D25) |
| Q10 | During a paste preview, should other shortcuts (for example undo) still work? | No. The preview keys, the mouse gestures and the view commands work. Every other command says "Finish or cancel the paste first" until the paste is placed or cancelled (D22, D23) |
| Q11 | Zoom has no drag default in SPEC | `Ctrl+Middle` drag. The wheel always zooms as well |
