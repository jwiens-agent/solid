import { beforeEach, describe, expect, it } from 'vitest';
import {
  findConflicts,
  formatSequence,
  parseSequence,
  serializeOverrides,
  type Binding,
  type StorageLike,
} from '@solid/keymap';
import { KeymapFormatError } from '@solid/keymap';
import { registry } from '../core/registry';
import type { ModeKind } from '../core/state';
import { registerAll } from '../core/registerAll';
import { KEYMAP_KEY, createBindingsStore, tableInputs } from './bindings';

registerAll();

// Test-only commands (R3.9, D34): a preview command with no default keys, and a global one.
registry.register({
  id: 'test.previewOnly',
  name: 'Preview only',
  description: 'test',
  category: 'Test',
  keyContext: 'pastePreview',
  modes: ['pastePreview'],
  isEnabled: () => true,
  run: () => {},
});
registry.register({
  id: 'test.altJ',
  name: 'Alt J',
  description: 'test',
  category: 'Test',
  defaultKeys: ['Alt+j'],
  isEnabled: () => true,
  run: () => {},
});

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const keysOf = (bs: Binding[], command: string) =>
  bs
    .filter((b) => b.command === command)
    .map((b) => `${b.context ?? 'global'}:${formatSequence(b.keys)}`);

beforeEach(() => localStorage.clear());

describe('default bindings (AC5)', () => {
  const { defaults } = tableInputs();

  it('has no conflicts within any context', () => {
    expect(findConflicts(defaults)).toEqual([]);
  });

  // R3.8 rows from PLAN §3.4. A row is checked when its command is registered; the commands of
  // later tasks (copy, paste, nudge, selection, files) add theirs and are then checked too.
  const R38: Record<string, string[]> = {
    'edit.undo': ['Ctrl+Z'],
    'edit.redo': ['Ctrl+Y', 'Ctrl+Shift+Z'],
    'edit.copy': ['Ctrl+C'],
    'edit.cut': ['Ctrl+X'],
    'edit.paste': ['Ctrl+V'],
    'edit.delete': ['Delete', 'Backspace'],
    'nudge.up': ['ArrowUp'],
    'nudge.down': ['ArrowDown'],
    'nudge.left': ['ArrowLeft'],
    'nudge.right': ['ArrowRight'],
    'nudge.upLarge': ['Shift+ArrowUp'],
    'nudge.downLarge': ['Shift+ArrowDown'],
    'nudge.leftLarge': ['Shift+ArrowLeft'],
    'nudge.rightLarge': ['Shift+ArrowRight'],
    'selection.selectRoom': ['s r'],
    'selection.stepUp': ['Escape'], // D53: Esc moved from selection.clear (P2-R1.8)
    'grid.toggleSnap': ['g s'],
    'units.toggle': ['u t'],
    'keymap.openManager': ['k m'],
    'prefs.open': ['o p'],
  };

  it('contains every R3.8 row whose command exists', () => {
    for (const [id, keys] of Object.entries(R38)) {
      if (!registry.get(id)) continue;
      const have = defaults.filter((b) => b.command === id).map((b) => formatSequence(b.keys));
      expect(have, id).toEqual(keys.map((k) => formatSequence(parseSequence(k))));
    }
  });

  it('has the rows of the commands that exist today', () => {
    for (const id of [
      'edit.undo',
      'edit.redo',
      'grid.toggleSnap',
      'units.toggle',
      'keymap.openManager',
      'prefs.open',
    ]) {
      expect(registry.get(id), id).toBeDefined();
      expect(
        defaults.some((b) => b.command === id),
        id,
      ).toBe(true);
    }
  });
});

describe('tableInputs (AC8, D34)', () => {
  it('maps every command to its context, including one without defaults', () => {
    const { contexts } = tableInputs();
    expect(contexts['test.previewOnly']).toBe('pastePreview');
    for (const c of registry.list()) {
      expect(contexts[c.id], c.id).toBe(c.keyContext);
      if (c.id !== 'test.previewOnly' && !c.id.startsWith('paste.'))
        expect(contexts[c.id], c.id).toBe('global');
    }
    expect(Object.keys(contexts).length).toBe(registry.list().length);
  });

  it('puts defaults in their command context', () => {
    const { defaults } = tableInputs();
    expect(
      defaults.every(
        (b) => b.context === (b.command.startsWith('paste.') ? 'pastePreview' : 'global'),
      ),
    ).toBe(true);
    expect(keysOf(defaults, 'test.altJ')).toEqual(['global:Alt+j']);
  });

  it('works on a list given to it', () => {
    const only = registry.list().filter((c) => c.id === 'test.previewOnly');
    expect(tableInputs(only)).toEqual({
      defaults: [],
      contexts: { 'test.previewOnly': 'pastePreview' },
    });
  });
});

describe('bindings store', () => {
  it('apply binds a no-default command in its own context, without conflicts', () => {
    const store = createBindingsStore({ storage: memoryStorage() });
    store.apply({ 'test.previewOnly': ['Alt+j'] });
    expect(keysOf(store.bindings(), 'test.previewOnly')).toEqual(['pastePreview:Alt+j']);
    expect(keysOf(store.bindings(), 'test.altJ')).toEqual(['global:Alt+j']);
    expect(findConflicts(store.bindings())).toEqual([]);
  });

  it('apply replaces the overrides: the old key stops working, the new one works', () => {
    const store = createBindingsStore({ storage: memoryStorage() });
    store.apply({ 'edit.undo': ['Alt+u'] });
    expect(keysOf(store.bindings(), 'edit.undo')).toEqual(['global:Alt+u']);
    store.apply({});
    expect(keysOf(store.bindings(), 'edit.undo')).toEqual(['global:Ctrl+z']);
  });

  it('saves to solid.keymap.v1 and a fresh store loads it, keeping the context', () => {
    const a = createBindingsStore();
    expect(a.apply({ 'test.previewOnly': ['Alt+j'] })).toEqual({ ok: true });
    expect(localStorage.getItem(KEYMAP_KEY)).toContain('test.previewOnly');
    const b = createBindingsStore();
    expect(keysOf(b.bindings(), 'test.previewOnly')).toEqual(['pastePreview:Alt+j']);
    expect(b.loadProblem()).toBeNull();
  });

  it('import of the exported JSON keeps the context', () => {
    const a = createBindingsStore({ storage: memoryStorage() });
    a.apply({ 'test.previewOnly': ['Alt+j'] });
    const json = a.export();
    const b = createBindingsStore({ storage: memoryStorage() });
    b.import(json);
    expect(keysOf(b.bindings(), 'test.previewOnly')).toEqual(['pastePreview:Alt+j']);
    expect(b.export()).toBe(json);
  });

  it('a bad import throws and changes nothing', () => {
    const store = createBindingsStore({ storage: memoryStorage() });
    store.apply({ 'edit.undo': ['Alt+u'] });
    expect(() => store.import('not json')).toThrow();
    expect(keysOf(store.bindings(), 'edit.undo')).toEqual(['global:Alt+u']);
  });

  it('resetAll returns to the defaults and clears the stored value', () => {
    const storage = memoryStorage();
    const store = createBindingsStore({ storage });
    store.apply({ 'edit.undo': ['Alt+u'] });
    expect(storage.data.has(KEYMAP_KEY)).toBe(true);
    store.resetAll();
    expect(keysOf(store.bindings(), 'edit.undo')).toEqual(['global:Ctrl+z']);
    expect(storage.data.has(KEYMAP_KEY)).toBe(false);
  });

  it('a corrupt stored value gives the defaults and a load problem', () => {
    localStorage.setItem(KEYMAP_KEY, '{nope');
    const store = createBindingsStore();
    expect(keysOf(store.bindings(), 'edit.undo')).toEqual(['global:Ctrl+z']);
    expect(store.loadProblem()?.reason).toBe('corrupt');
  });

  it('createDraft has the same bindings and contexts, and changing it leaves the table alone', () => {
    const store = createBindingsStore({ storage: memoryStorage() });
    store.apply({ 'test.previewOnly': ['Alt+j'], 'edit.undo': ['Alt+u'] });
    const draft = store.createDraft();
    expect(draft.all()).toEqual(store.table().all());
    draft.set('test.altJ', []);
    draft.reset();
    expect(keysOf(draft.all(), 'test.previewOnly')).toEqual([]);
    expect(keysOf(store.bindings(), 'test.previewOnly')).toEqual(['pastePreview:Alt+j']);
    expect(keysOf(store.bindings(), 'edit.undo')).toEqual(['global:Alt+u']);
  });

  it('createDraft and the table see commands registered later', () => {
    const store = createBindingsStore({ storage: memoryStorage() });
    store.table();
    registry.register({
      id: 'test.late',
      name: 'Late',
      description: 'test',
      category: 'Test',
      keyContext: 'pastePreview',
      defaultKeys: ['Alt+l'],
      isEnabled: () => true,
      run: () => {},
    });
    expect(keysOf(store.createDraft().all(), 'test.late')).toEqual(['pastePreview:Alt+l']);
    expect(keysOf(store.bindings(), 'test.late')).toEqual(['pastePreview:Alt+l']);
  });

  it('tells subscribers about each change', () => {
    const store = createBindingsStore({ storage: memoryStorage() });
    let n = 0;
    const off = store.subscribe(() => n++);
    store.apply({});
    store.resetAll();
    off();
    store.apply({});
    expect(n).toBe(2);
  });
});

describe('round 1 fixes', () => {
  it('loadProblem reports a corrupt stored value with no earlier table() call', () => {
    const storage = memoryStorage();
    storage.setItem(KEYMAP_KEY, '{not json');
    const store = createBindingsStore({ storage });
    const problem = store.loadProblem();
    expect(problem).not.toBeNull();
    expect(problem?.loaded).toBe(false);
  });

  it('loadProblem is null for a missing value', () => {
    expect(createBindingsStore({ storage: memoryStorage() }).loadProblem()).toBeNull();
  });

  it('apply throws KeymapFormatError on bad key text and changes nothing', () => {
    const storage = memoryStorage();
    const store = createBindingsStore({ storage });
    store.apply({ 'edit.undo': ['Alt+u'] });
    const saved = storage.data.get(KEYMAP_KEY);
    let emitted = 0;
    store.subscribe(() => emitted++);
    const table = store.table();
    expect(() => store.apply({ 'edit.undo': ['Bogus+++'] })).toThrow(KeymapFormatError);
    expect(store.table()).toBe(table);
    expect(store.overrides()).toEqual({ 'edit.undo': ['Alt+u'] });
    expect(storage.data.get(KEYMAP_KEY)).toBe(saved);
    expect(emitted).toBe(0);
  });

  it('dialog.close is allowed in every mode, so a modal can always be closed', () => {
    const ALL: Record<ModeKind, true> = { idle: true, pastePreview: true };
    const modes = registry.get('dialog.close')?.modes ?? [];
    for (const kind of Object.keys(ALL) as ModeKind[]) expect(modes).toContain(kind);
  });
});

describe('saved shortcuts win over defaults (Q19/D46)', () => {
  const phase1 = serializeOverrides({ 'selection.clear': ['Escape', 'Alt+u'] });
  const holders = (store: ReturnType<typeof createBindingsStore>, chord: string) =>
    store
      .bindings()
      .filter((b) => (b.context ?? 'global') === 'global' && formatSequence(b.keys) === chord)
      .map((b) => b.command);
  const MESSAGE =
    'Shortcuts: "Escape" is bound to Clear selection, so "Step selection up" has no key now. Pick one in the shortcut manager.';

  it('Phase 1 record: Escape goes to selection.clear only, one message, nothing written', () => {
    const storage = memoryStorage();
    storage.data.set(KEYMAP_KEY, phase1);
    let writes = 0;
    const setItem = storage.setItem;
    storage.setItem = (k, v) => {
      writes++;
      setItem(k, v);
    };
    const store = createBindingsStore({ storage });
    expect(holders(store, 'Escape')).toEqual(['selection.clear']);
    expect(keysOf(store.bindings(), 'selection.stepUp')).toEqual([]);
    expect(findConflicts(store.bindings())).toEqual([]);
    expect(store.loadNotices()).toEqual([MESSAGE]);
    expect(store.loadProblem()).toBeNull();
    expect(writes).toBe(0);
    expect(storage.data.get(KEYMAP_KEY)).toBe(phase1);
  });

  it('after apply the record holds selection.stepUp: [] and a new store shows no message', () => {
    const storage = memoryStorage();
    storage.data.set(KEYMAP_KEY, phase1);
    const store = createBindingsStore({ storage });
    store.apply(store.createDraft().overrides());
    expect(JSON.parse(storage.data.get(KEYMAP_KEY)!).overrides['selection.stepUp']).toEqual([]);
    expect(store.loadNotices()).toEqual([]);
    const again = createBindingsStore({ storage });
    expect(again.loadNotices()).toEqual([]);
    expect(holders(again, 'Escape')).toEqual(['selection.clear']);
  });

  it('a fresh profile: Escape goes to stepUp, no message', () => {
    const store = createBindingsStore({ storage: memoryStorage() });
    expect(holders(store, 'Escape')).toEqual(['selection.stepUp']);
    expect(store.loadNotices()).toEqual([]);
  });

  it('a replacement-only override ["Alt+u"] leaves Escape on stepUp, no message', () => {
    const storage = memoryStorage();
    storage.data.set(KEYMAP_KEY, serializeOverrides({ 'selection.clear': ['Alt+u'] }));
    const store = createBindingsStore({ storage });
    expect(holders(store, 'Escape')).toEqual(['selection.stepUp']);
    expect(store.loadNotices()).toEqual([]);
  });

  it('a stored-against-stored conflict is unchanged: both keep the key, no message', () => {
    const storage = memoryStorage();
    storage.data.set(
      KEYMAP_KEY,
      serializeOverrides({ 'selection.clear': ['Escape'], 'selection.stepUp': ['Escape'] }),
    );
    const store = createBindingsStore({ storage });
    expect(holders(store, 'Escape').sort()).toEqual(['selection.clear', 'selection.stepUp']);
    expect(findConflicts(store.bindings())).toHaveLength(1);
    expect(store.loadNotices()).toEqual([]);
  });
});
