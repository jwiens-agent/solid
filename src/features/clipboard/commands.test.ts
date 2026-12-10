import { beforeEach, describe, expect, it } from 'vitest';
import { redo, undo } from '../../core/context';
import { createContext } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState, type SelectionItem } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { box, modelOf } from '../../model/testFixtures';

registerAll();

const run = (id: string) => registry.run(id);
const rooms = () => getState().project.model.rooms;
const sel = (...items: SelectionItem[]) => createContext().setSelection(items);
const room = (roomId: string): SelectionItem => ({ kind: 'room', roomId });
const wall = (roomId: string): SelectionItem => ({ kind: 'surface', roomId, face: 'east' });

beforeEach(() => {
  const s = createInitialState();
  s.project.model = modelOf(
    box(0, 0, 4, 3, 0, 3, 'A', { top: 'roof' }),
    box(10, 0, 4, 3, 0, 3, 'B'),
  );
  initStore(s);
  history.clear();
});

describe('copy, cut, paste, delete', () => {
  it('copy stores a validated payload, not an undo step; paste is disabled while empty', () => {
    expect(registry.isEnabled('edit.paste')).toBe(false);
    expect(run('edit.paste')).toEqual({ ran: false, reason: 'disabled' });
    sel(room('A'));
    expect(run('edit.copy').ran).toBe(true);
    expect(getState().clipboard?.rooms.map((r) => r.id)).toEqual(['A']);
    expect(history.undoDepth()).toBe(0);
    expect(registry.isEnabled('edit.paste')).toBe(true);
  });

  it('paste in place: same geometry, new id, selected, one undo step', () => {
    sel(room('A'));
    run('edit.copy');
    run('edit.paste');
    expect(rooms()).toHaveLength(3);
    const p = rooms()[2]!;
    expect(p).toMatchObject({ x: 0, y: 0, base: 0, width: 4, depth: 3, height: 3, name: 'A copy' });
    expect(p.id).not.toBe('A');
    expect(p.typeOverrides).toEqual({ top: 'roof' });
    expect(getState().selection).toEqual([room(p.id)]);
    expect(history.undoDepth()).toBe(1);
    undo();
    expect(rooms()).toHaveLength(2);
  });

  it('cut is one step; undo restores the same id; paste puts it back in place', () => {
    sel(room('A'));
    run('edit.cut');
    expect(rooms().map((r) => r.id)).toEqual(['B']);
    expect(getState().selection).toEqual([]);
    expect(history.undoDepth()).toBe(1);
    run('edit.paste');
    expect(rooms()[1]).toMatchObject({ x: 0, y: 0, width: 4, depth: 3 });
    undo();
    undo();
    expect(rooms().map((r) => r.id)).toEqual(['A', 'B']);
  });

  it('delete removes the selected rooms; undo and redo', () => {
    sel(room('A'), room('B'));
    run('edit.delete');
    expect(rooms()).toHaveLength(0);
    expect(getState().selection).toEqual([]);
    expect(getState().clipboard).toBeNull();
    undo();
    expect(rooms()).toHaveLength(2);
    expect(getState().selection).toEqual([room('A'), room('B')]);
    redo();
    expect(rooms()).toHaveLength(0);
  });

  it('only surfaces, or nothing, selected: copy, cut and delete are disabled (Q6)', () => {
    sel(room('A'));
    run('edit.copy');
    const clip = getState().clipboard;
    for (const items of [[wall('A')], []]) {
      sel(...items);
      for (const id of ['edit.copy', 'edit.cut', 'edit.delete']) {
        expect(run(id)).toEqual({ ran: false, reason: 'disabled' });
      }
    }
    expect(rooms()).toHaveLength(2);
    expect(getState().clipboard).toBe(clip);
    expect(history.undoDepth()).toBe(0);
  });

  it('mixed selection acts on the rooms only (D38)', () => {
    sel(room('A'), wall('B'));
    run('edit.copy');
    expect(getState().clipboard?.rooms.map((r) => r.id)).toEqual(['A']);
    run('edit.paste');
    expect(rooms()).toHaveLength(3);
    const copyId = rooms()[2]!.id;
    expect(copyId).not.toBe('A');
    sel(room('A'), wall('B'));
    run('edit.delete');
    expect(rooms().map((r) => r.id)).toEqual(['B', copyId]);
    expect(getState().selection).toEqual([wall('B')]);
    undo();
    expect(rooms().map((r) => r.id)).toContain('A');
  });

  it('cut drops the cut rooms from a mixed selection', () => {
    sel(room('A'), wall('A'), wall('B'));
    run('edit.cut');
    expect(getState().selection).toEqual([wall('B')]);
  });

  it('the commands are blocked in pastePreview mode (D23)', () => {
    sel(room('A'));
    createContext().setMode({
      kind: 'pastePreview',
      session: {
        strategy: 'x',
        payload: {
          format: 'solid-clipboard',
          version: 1,
          rooms: [],
          bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
        },
        state: null,
      },
    });
    expect(run('edit.delete')).toEqual({ ran: false, reason: 'mode' });
  });
});
