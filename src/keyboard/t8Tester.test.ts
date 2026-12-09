// Tester cases for T8 (card t_3d5b12eb). Independent of the developer's tests.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PasteSession } from '../clipboard/types';
import { registry } from '../core/registry';
import { registerAll } from '../core/registerAll';
import { createInitialState } from '../core/state';
import { getState, initStore, replaceState } from '../core/store';
import { findConflicts } from '@solid/keymap';
import { createBindingsStore, tableInputs, type BindingsStore } from './bindings';
import { startDispatcher } from './dispatcher';
import { MODE_MESSAGE, getFeedback, resetFeedback } from './feedback';

registerAll();
const ran: string[] = [];
const reg = (id: string, extra: Record<string, unknown>) =>
  registry.register({
    id,
    name: `T ${id}`,
    description: 't',
    category: 'Test',
    isEnabled: () => true,
    run: () => {
      ran.push(id);
    },
    ...extra,
  } as never);
reg('tt.comboRun', { defaultKeys: ['w e'] });
reg('tt.up', { defaultKeys: ['ArrowUp'] });
reg('tt.previewUp', {
  defaultKeys: ['ArrowUp'],
  keyContext: 'pastePreview',
  modes: ['pastePreview'],
});
reg('tt.idleOnly', { defaultKeys: ['Alt+9'] });
reg('tt.anyMode', { defaultKeys: ['Alt+8'], modes: ['idle', 'pastePreview'] });
reg('tt.previewOnly', { keyContext: 'pastePreview', modes: ['pastePreview'] });
reg('tt.altJ', { defaultKeys: ['Alt+j'] });
reg('tt.off', { defaultKeys: ['Alt+7'], isEnabled: () => false });

function press(name: string, mods: { ctrl?: boolean; alt?: boolean } = {}) {
  const letter = /^[a-z]$/.test(name);
  const e = new KeyboardEvent('keydown', {
    key: name,
    code: letter ? `Key${name.toUpperCase()}` : /^\d$/.test(name) ? `Digit${name}` : name,
    ctrlKey: mods.ctrl,
    altKey: mods.alt,
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  document.body.dispatchEvent(e);
  return e;
}
const preview = () =>
  replaceState({
    ...getState(),
    mode: { kind: 'pastePreview', session: {} as PasteSession },
  });

let stop: () => void;
let store: BindingsStore;
beforeEach(() => {
  ran.length = 0;
  localStorage.clear();
  initStore(createInitialState());
  resetFeedback();
  store = createBindingsStore();
  stop = startDispatcher({ bindings: store });
});
afterEach(() => stop());

describe('AC5 dialog pauses dispatcher', () => {
  it('cancels a pending combo, clears panel, combo never runs', () => {
    press('w');
    expect(getFeedback().combo).not.toBeNull();
    replaceState({ ...getState(), dialog: 'shortcuts' });
    expect(getFeedback().combo).toBeNull();
    replaceState({ ...getState(), dialog: null });
    press('e');
    expect(ran).toEqual([]);
    expect(getFeedback().combo).toBeNull();
  });
  it('runs nothing and does not consume while dialog is open', () => {
    replaceState({ ...getState(), dialog: 'prefs' });
    const e = press('ArrowUp');
    expect(ran).toEqual([]);
    expect(e.defaultPrevented).toBe(false);
  });
  it('disabled command: consumed, nothing runs, message says not available', () => {
    const e = press('7', { alt: true });
    expect(e.defaultPrevented).toBe(true);
    expect(ran).toEqual([]);
    expect(getFeedback().message).toBe('T tt.off is not available now');
  });
  it('stopped dispatcher runs nothing', () => {
    stop();
    press('ArrowUp');
    expect(ran).toEqual([]);
    stop = startDispatcher({ bindings: store });
  });
});

describe('AC6 context precedence', () => {
  it('idle: global; preview: context command only', () => {
    press('ArrowUp');
    expect(ran).toEqual(['tt.up']);
    ran.length = 0;
    preview();
    press('ArrowUp');
    expect(ran).toEqual(['tt.previewUp']);
  });
  it('preview: disallowed global consumed with mode message; allowed global runs', () => {
    preview();
    const e = press('9', { alt: true });
    expect(e.defaultPrevented).toBe(true);
    expect(ran).toEqual([]);
    expect(getFeedback().message).toBe(MODE_MESSAGE);
    expect(MODE_MESSAGE).toBe('Finish or cancel the paste first');
    press('8', { alt: true });
    expect(ran).toEqual(['tt.anyMode']);
  });
});

describe('AC5 defaults / AC8 context map', () => {
  it('real defaults have no conflicts and hold R3.8 rows', () => {
    const real = registry
      .list()
      .filter((c) => !c.id.startsWith('tt.') && !c.id.startsWith('test.'));
    const { defaults } = tableInputs(real);
    expect(findConflicts(defaults as never)).toEqual([]);
    const has = (id: string, k: string) => expect(registry.get(id)?.defaultKeys, id).toContain(k);
    has('edit.undo', 'Ctrl+Z');
    has('edit.redo', 'Ctrl+Y');
    has('edit.redo', 'Ctrl+Shift+Z');
    has('units.toggle', 'u t');
    has('grid.toggleSnap', 'g s');
    has('keymap.openManager', 'k m');
  });
  it('tableInputs maps contexts; keyContext-only command without defaults', () => {
    const { contexts, defaults } = tableInputs();
    expect(contexts['tt.previewOnly']).toBe('pastePreview');
    expect(contexts['edit.undo']).toBe('global');
    expect(defaults.some((d) => d.command === 'tt.previewOnly')).toBe(false);
  });
  it('apply binds in pastePreview; dispatch honours mode; persists; import; draft', () => {
    expect(store.apply({ 'tt.previewOnly': ['Alt+j'] }).ok).toBe(true);
    const b = store.bindings().filter((x) => x.command === 'tt.previewOnly');
    expect(b).toHaveLength(1);
    expect(b[0]?.context).toBe('pastePreview');
    press('j', { alt: true });
    expect(ran).toEqual(['tt.altJ']);
    ran.length = 0;
    preview();
    press('j', { alt: true });
    expect(ran).toEqual(['tt.previewOnly']);

    const fresh = createBindingsStore();
    expect(fresh.bindings().find((x) => x.command === 'tt.previewOnly')?.context).toBe(
      'pastePreview',
    );
    const json = store.export();
    const other = createBindingsStore({
      storage: { getItem: () => null, setItem() {}, removeItem() {} } as never,
    });
    other.import(json);
    expect(other.bindings().find((x) => x.command === 'tt.previewOnly')?.context).toBe(
      'pastePreview',
    );

    const draft = store.createDraft();
    const before = store.bindings().length;
    draft.set('edit.undo', []);
    expect(store.bindings()).toHaveLength(before);
    expect(store.bindings().some((x) => x.command === 'edit.undo')).toBe(true);
    draft.reset('edit.undo');
    expect(
      draft
        .all()
        .map((x) => `${x.context}:${x.command}`)
        .sort(),
    ).toEqual(
      store
        .bindings()
        .map((x) => `${x.context}:${x.command}`)
        .sort(),
    );
  });
});
