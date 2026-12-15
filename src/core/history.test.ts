import { beforeEach, describe, expect, it } from 'vitest';
import type { Model, Room } from '../model/types';
import type { Command } from './command';
import { createContext, redo, undo } from './context';
import * as history from './history';
import { createRegistry } from './registry';
import { createInitialState, emptyModel, type SelectionItem } from './state';
import { getState, initStore } from './store';

// Test-only commands that change the model.
const r = createRegistry();
const room = (id: string): Room => ({
  id,
  name: id,
  x: 0,
  y: 0,
  width: 1,
  depth: 1,
  base: 0,
  height: 3,
  typeOverrides: {},
});
const sel = (roomId: string): SelectionItem => ({ kind: 'room', roomId });

const base: Pick<Command, 'name' | 'description' | 'category' | 'isEnabled'> = {
  name: 't',
  description: 't',
  category: 'Test',
  isEnabled: () => true,
};
r.register<{ id: string }>({
  ...base,
  id: 'test.addRoom',
  run: (ctx, a) => {
    const id = a?.id ?? 'r';
    ctx.transact('Add room', (m: Model) => ({ ...m, rooms: [...m.rooms, room(id)] }), {
      selectionAfter: [sel(id)],
    });
  },
} as Command<{ id: string }>);
r.register({
  ...base,
  id: 'test.noop',
  run: (ctx) => ctx.transact('Nothing', (m) => m),
});
r.register({
  ...base,
  id: 'test.sameValues',
  run: (ctx) => ctx.transact('Same values', (m) => ({ ...m, rooms: [...m.rooms] })),
});
r.register<{ angle: number }>({
  ...base,
  id: 'test.setNorth',
  run: (ctx, a) => ctx.transact('North angle', (m) => ({ ...m, northAngle: a?.angle ?? 0 })),
} as Command<{ angle: number }>);
r.register({
  ...base,
  id: 'test.select',
  run: (ctx) => ctx.setSelection([sel('x')]),
});

const add = (id = 'r') => r.run('test.addRoom', { id });

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
});

describe('undo and redo (R2.3)', () => {
  it('each transact is one step', () => {
    add('a');
    add('b');
    add('c');
    expect(history.undoDepth()).toBe(3);
    undo();
    expect(getState().project.model.rooms.map((x) => x.id)).toEqual(['a', 'b']);
    undo();
    expect(getState().project.model.rooms.map((x) => x.id)).toEqual(['a']);
  });

  it('undo then redo restores the exact same model object and the selection', () => {
    const initial = getState().project.model;
    add('a');
    const afterAdd = getState().project.model;
    expect(getState().selection).toEqual([sel('a')]);

    expect(undo()).toBe(true);
    expect(getState().project.model).toBe(initial);
    expect(getState().selection).toEqual([]);

    expect(redo()).toBe(true);
    expect(getState().project.model).toBe(afterAdd);
    expect(getState().selection).toEqual([sel('a')]);
  });

  it('a new transact after undo clears redo', () => {
    add('a');
    add('b');
    undo();
    expect(history.canRedo()).toBe(true);
    add('c');
    expect(history.canRedo()).toBe(false);
    expect(redo()).toBe(false);
    expect(getState().project.model.rooms.map((x) => x.id)).toEqual(['a', 'c']);
  });

  it('a no-op transact adds no step, even with equal but new objects', () => {
    r.run('test.noop');
    r.run('test.sameValues');
    expect(history.canUndo()).toBe(false);
    add('a');
    const model = getState().project.model;
    r.run('test.sameValues');
    expect(history.undoDepth()).toBe(1);
    expect(getState().project.model).toBe(model);
  });

  it('the cap drops the oldest step', () => {
    for (let i = 0; i < history.HISTORY_CAP + 5; i++) add(`r${i}`);
    expect(history.undoDepth()).toBe(history.HISTORY_CAP);
    let n = 0;
    while (undo()) n++;
    expect(n).toBe(history.HISTORY_CAP);
    // The first five steps were dropped, so those rooms remain after undoing everything.
    expect(getState().project.model.rooms.map((x) => x.id)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
  });

  it('clear() empties both stacks', () => {
    add('a');
    add('b');
    undo();
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(true);
    history.clear();
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
    expect(undo()).toBe(false);
    expect(redo()).toBe(false);
  });

  it('setSelection is not an undo step', () => {
    r.run('test.select');
    expect(getState().selection).toEqual([sel('x')]);
    expect(history.canUndo()).toBe(false);
  });

  it('records labels for the next undo and redo', () => {
    add('a');
    expect(history.undoLabel()).toBe('Add room');
    undo();
    expect(history.undoLabel()).toBeNull();
    expect(history.redoLabel()).toBe('Add room');
  });

  it('notifies history listeners', () => {
    let n = 0;
    const off = history.onHistoryChange(() => n++);
    add('a');
    undo();
    off();
    add('b');
    expect(n).toBe(2);
  });
});

describe('settings, prefs and clipboard are not undo steps (D24, D13)', () => {
  it('setProjectSettings changes project settings and prefs together', () => {
    const ctx = createContextForTest();
    const model = getState().project.model;
    ctx.setProjectSettings({ units: 'SI' });
    expect(getState().project.settings.units).toBe('SI');
    expect(getState().prefs.units).toBe('SI');
    expect(getState().project.settings.gridSize).toBe(getState().prefs.gridSize);
    expect(getState().project.model).toBe(model);
    expect(history.canUndo()).toBe(false);
  });

  it('setProjectSettings ignores undefined values in the patch', () => {
    const ctx = createContextForTest();
    ctx.setProjectSettings({ units: undefined, snap: false });
    expect(getState().project.settings).toMatchObject({ units: 'IP', snap: false });
    expect(getState().prefs).toMatchObject({ units: 'IP', snap: false });
  });

  it('setPrefs changes only prefs', () => {
    const ctx = createContextForTest();
    const before = getState();
    ctx.setPrefs({ gestures: { orbit: ['Alt+Right'] } });
    expect(getState().prefs.gestures).toEqual({ orbit: ['Alt+Right'] });
    expect(getState().project).toBe(before.project);
    expect(history.canUndo()).toBe(false);
  });

  it('setClipboard stores the payload and adds no undo step', () => {
    const ctx = createContextForTest();
    const payload = {
      format: 'solid-clipboard' as const,
      version: 1 as const,
      rooms: [room('a')],
      bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 3 } },
    };
    ctx.setClipboard(payload);
    expect(getState().clipboard).toBe(payload);
    expect(history.canUndo()).toBe(false);
  });
});

describe('initial state and model (rev 2, D31)', () => {
  it('the initial model is the empty model', () => {
    expect(getState().project.model).toEqual({
      rooms: [],
      northAngle: 0,
      site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
    });
    expect(emptyModel()).toEqual(getState().project.model);
  });

  it('built-in defaults: IP, 1 ft grid, snap on, idle, select tool, no dialog', () => {
    const s = getState();
    expect(s.project.settings).toEqual({ units: 'IP', gridSize: 0.3048, snap: true });
    expect(s.prefs).toEqual({
      units: 'IP',
      gridSize: 0.3048,
      snap: true,
      projection: 'perspective',
      gestures: {},
    });
    expect(s.mode).toEqual({ kind: 'idle' });
    expect(s.tool).toBe('select');
    expect(s.dialog).toBeNull();
    expect(s.clipboard).toBeNull();
    expect(s.selection).toEqual([]);
  });

  it('a command that changes only northAngle is one undo step, and undo restores 0', () => {
    r.run('test.setNorth', { angle: 30 });
    expect(getState().project.model.northAngle).toBe(30);
    expect(history.undoDepth()).toBe(1);
    undo();
    expect(getState().project.model.northAngle).toBe(0);
    redo();
    expect(getState().project.model.northAngle).toBe(30);
  });

  it('setting the same northAngle is a no-op', () => {
    r.run('test.setNorth', { angle: 0 });
    expect(history.canUndo()).toBe(false);
  });

  it('createInitialState returns fresh objects each time', () => {
    const a = createInitialState();
    const b = createInitialState();
    expect(a).not.toBe(b);
    expect(a.project.settings).not.toBe(b.project.settings);
  });
});

function createContextForTest() {
  return createContext();
}
