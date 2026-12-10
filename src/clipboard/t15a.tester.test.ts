import { beforeEach, describe, expect, it } from 'vitest';
import { createContext, undo, redo } from '../core/context';
import * as history from '../core/history';
import { registerAll } from '../core/registerAll';
import { registry } from '../core/registry';
import { createInitialState, type SelectionItem } from '../core/state';
import { getState, initStore } from '../core/store';
import { box, modelOf } from '../model/testFixtures';
import { makePayload, parsePayload, serializePayload } from './format';

registerAll();

const rooms = () => getState().project.model.rooms;
const sel = (...items: SelectionItem[]) => createContext().setSelection(items);
const room = (roomId: string): SelectionItem => ({ kind: 'room', roomId });
const wall = (roomId: string): SelectionItem => ({ kind: 'surface', roomId, face: 'east' });

beforeEach(() => {
  const s = createInitialState();
  s.project.model = modelOf(
    box(0, 0, 4, 3, 0, 3, 'A', { top: 'roof' }),
    box(10, 0, 4, 3, 0, 3, 'B'),
    box(20, 5, 2, 2, 1, 3, 'C'),
  );
  initStore(s);
  history.clear();
});

describe('T15a tester: format', () => {
  const good = () => JSON.parse(serializePayload(makePayload(getState().project.model, ['A'])));
  it('rejects non-objects, arrays and wrong format', () => {
    for (const v of [null, 5, 'x', [], {}, { format: 'other', version: 1 }]) {
      expect(parsePayload(v)).toEqual({ error: 'not solid clipboard data (wrong format)' });
    }
  });
  it('rejects bad versions', () => {
    for (const v of [0, -1, 1.5, '1', null]) {
      expect('error' in parsePayload({ ...good(), version: v })).toBe(true);
    }
    expect(parsePayload({ ...good(), version: 3 })).toEqual({
      error: expect.stringContaining('newer version of solid'),
    });
  });
  it('rejects empty rooms, invalid rooms and bad bounds', () => {
    expect(parsePayload({ ...good(), rooms: [] })).toEqual({ error: 'the clipboard has no rooms' });
    const bad = good();
    bad.rooms[0].depth = 0;
    expect(parsePayload(bad)).toEqual({ error: expect.stringContaining('room 1:') });
    const nb = good();
    delete nb.bounds;
    expect('error' in parsePayload(nb)).toBe(true);
    const nb2 = good();
    nb2.bounds.max.z = 'a';
    expect('error' in parsePayload(nb2)).toBe(true);
  });
  it('makePayload computes bounds across rooms and throws on none', () => {
    const p = makePayload(getState().project.model, ['A', 'C']);
    expect(p.bounds.min).toEqual({ x: 0, y: 0, z: 0 });
    expect(p.bounds.max).toEqual({ x: 22, y: 7, z: 4 });
    expect(() => makePayload(getState().project.model, ['nope'])).toThrow();
  });
  it('payload is a copy by value of overrides', () => {
    const p = makePayload(getState().project.model, ['A']);
    p.rooms[0]!.typeOverrides.top = 'roof2' as never;
    expect(rooms()[0]!.typeOverrides).toEqual({ top: 'roof' });
  });
});

describe('T15a tester: commands', () => {
  it('multi-room paste keeps relative geometry; undo/redo one step', () => {
    sel(room('A'), room('C'));
    registry.run('edit.copy');
    registry.run('edit.paste');
    const r = rooms();
    expect(r).toHaveLength(5);
    expect(r.slice(3).map((x) => [x.x, x.y, x.base, x.name])).toEqual([
      [0, 0, 0, 'A copy'],
      [20, 5, 1, 'C copy'],
    ]);
    expect(new Set(r.map((x) => x.id)).size).toBe(5);
    expect(history.undoDepth()).toBe(1);
    undo();
    expect(rooms()).toHaveLength(3);
    redo();
    expect(rooms()).toHaveLength(5);
  });
  it('pasting twice makes two independent copies and two undo steps', () => {
    sel(room('A'));
    registry.run('edit.copy');
    registry.run('edit.paste');
    registry.run('edit.paste');
    expect(rooms()).toHaveLength(5);
    expect(history.undoDepth()).toBe(2);
  });
  it('clipboard is by value: editing/deleting the source later does not change it', () => {
    sel(room('A'));
    registry.run('edit.copy');
    registry.run('edit.delete');
    expect(rooms().map((r) => r.id)).toEqual(['B', 'C']);
    registry.run('edit.paste');
    expect(rooms().at(-1)).toMatchObject({ name: 'A copy', width: 4 });
  });
  it('D38: mixed selection, copy takes rooms only', () => {
    sel(room('A'), wall('B'));
    registry.run('edit.copy');
    expect(getState().clipboard?.rooms.map((r) => r.id)).toEqual(['A']);
  });
  it('D38 / AC9: mixed cut removes only the room; surface of other room stays selected', () => {
    sel(room('A'), wall('B'));
    expect(registry.run('edit.cut').ran).toBe(true);
    expect(rooms().map((r) => r.id)).toEqual(['B', 'C']);
    expect(getState().selection).toEqual([wall('B')]);
    undo();
    expect(rooms().map((r) => r.id)).toEqual(['A', 'B', 'C']);
  });
  it('delete multiple rooms is one undo step; selection emptied', () => {
    sel(room('A'), room('C'));
    registry.run('edit.delete');
    expect(rooms().map((r) => r.id)).toEqual(['B']);
    expect(getState().selection).toEqual([]);
    expect(history.undoDepth()).toBe(1);
  });
  it('a surface of a deleted room is also dropped from selection', () => {
    sel(room('A'), wall('A'), wall('B'));
    registry.run('edit.delete');
    expect(getState().selection).toEqual([wall('B')]);
  });
  it('surface-only or empty selection: copy/cut/delete disabled and change nothing', () => {
    for (const items of [[], [wall('A')]]) {
      sel(...items);
      for (const id of ['edit.copy', 'edit.cut', 'edit.delete']) {
        expect(registry.run(id)).toEqual({ ran: false, reason: 'disabled' });
      }
    }
    expect(rooms()).toHaveLength(3);
    expect(getState().clipboard).toBeNull();
    expect(history.undoDepth()).toBe(0);
  });
  it('stale selected room id is ignored', () => {
    sel(room('ghost'));
    expect(registry.isEnabled('edit.copy')).toBe(false);
  });
  it('commands are refused in pastePreview mode', () => {
    sel(room('A'));
    registry.run('edit.copy');
    createContext().setMode({
      kind: 'pastePreview',
      session: { strategy: 'x', payload: getState().clipboard!, state: null },
    });
    for (const id of ['edit.paste', 'edit.delete', 'edit.cut']) {
      expect(registry.run(id).ran).toBe(false);
    }
    expect(rooms()).toHaveLength(3);
  });
  it('commands have the documented keys', () => {
    const keys = (id: string) => registry.get(id)?.defaultKeys;
    expect(keys('edit.copy')).toEqual(['Ctrl+C']);
    expect(keys('edit.cut')).toEqual(['Ctrl+X']);
    expect(keys('edit.paste')).toEqual(['Ctrl+V']);
    expect(keys('edit.delete')).toEqual(['Delete', 'Backspace']);
  });
});
