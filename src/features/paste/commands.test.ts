import { beforeEach, describe, expect, it } from 'vitest';
import { ghostInfo, previewState } from '../../canvas/ghost';
import * as history from '../../core/history';
import { createContext, installUiPort, createNullUiPort, undo } from '../../core/context';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState, type SelectionItem } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { box, modelOf } from '../../model/testFixtures';
import { getStrategy } from '../../clipboard/pipeline';

registerAll();

const run = (id: string, args?: unknown) => registry.run(id, args);
const rooms = () => getState().project.model.rooms;
const sel = (...items: SelectionItem[]) => createContext().setSelection(items);
let cursor: { x: number; y: number } | null = null;

beforeEach(() => {
  const s = createInitialState();
  s.project.model = modelOf(box(2, 1, 4, 3, 0, 3, 'A'));
  initStore(s);
  history.clear();
  createContext().setProjectSettings({ gridSize: 1, snap: true });
  cursor = { x: 10, y: 6 };
  installUiPort({ ...createNullUiPort(), pointerGroundPoint: () => cursor });
  sel({ kind: 'room', roomId: 'A' });
  run('edit.copy');
});

describe('paste at cursor', () => {
  it('starts a preview with no model change and no undo step', () => {
    expect(run('edit.pasteAtCursor').ran).toBe(true);
    expect(getState().mode.kind).toBe('pastePreview');
    expect(rooms()).toHaveLength(1);
    expect(history.undoDepth()).toBe(0);
    expect(ghostInfo()?.offset).toEqual({ x: 8, y: 5, z: 0 });
  });

  it('Enter places at the cursor, selects the copy, one undo step; Esc changes nothing', () => {
    run('edit.pasteAtCursor');
    cursor = { x: 20, y: 8 };
    expect(run('paste.confirm').ran).toBe(true);
    expect(getState().mode.kind).toBe('idle');
    expect(rooms()).toHaveLength(2);
    expect(rooms()[1]).toMatchObject({ x: 20, y: 8, name: 'A copy' });
    expect(getState().selection).toEqual([{ kind: 'room', roomId: rooms()[1]!.id }]);
    expect(history.undoDepth()).toBe(1);
    undo();
    expect(rooms()).toHaveLength(1);

    run('edit.pasteAtCursor');
    const depth = history.undoDepth();
    expect(run('paste.cancel').ran).toBe(true);
    expect(getState().mode.kind).toBe('idle');
    expect(rooms()).toHaveLength(1);
    expect(history.undoDepth()).toBe(depth);
  });

  it('{ at } places at once; bad args are refused', () => {
    expect(run('edit.pasteAtCursor', { at: { x: 5, y: 5 } }).ran).toBe(true);
    expect(getState().mode.kind).toBe('idle');
    expect(rooms()[1]).toMatchObject({ x: 5, y: 5 });
    expect(run('edit.pasteAtCursor', { at: 'x' }).ran).toBe(false);
    expect(run('edit.pasteAtCursor', { side: 'right' }).ran).toBe(false);
  });

  it('is disabled with an empty clipboard', () => {
    initStore(createInitialState());
    expect(run('edit.pasteAtCursor')).toEqual({ ran: false, reason: 'disabled' });
    expect(run('edit.pasteAdjacent')).toEqual({ ran: false, reason: 'disabled' });
  });
});

describe('paste adjacent', () => {
  it('starts on the right and side commands move the ghost, not the store', () => {
    run('edit.pasteAdjacent');
    expect(ghostInfo()?.offset).toEqual({ x: 4, y: 0, z: 0 });
    run('paste.side.left');
    expect(ghostInfo()?.offset).toEqual({ x: -4, y: 0, z: 0 });
    run('paste.side.next');
    expect(ghostInfo()?.state).toEqual({ side: 'front' });
    run('paste.side.prev');
    run('paste.side.above');
    expect(ghostInfo()?.offset).toEqual({ x: 0, y: 0, z: 3 });
    expect(rooms()).toHaveLength(1);
    expect(history.undoDepth()).toBe(0);
    run('paste.confirm');
    expect(rooms()[1]).toMatchObject({ x: 2, y: 1, base: 3 });
  });

  it('{ side } places at once on that side', () => {
    run('edit.pasteAdjacent', { side: 'front' });
    expect(rooms()[1]).toMatchObject({ x: 2, y: -2, base: 0 });
    expect(run('edit.pasteAdjacent', { side: 'sideways' }).ran).toBe(false);
  });
});

describe('mode guard (D23)', () => {
  it('only view commands run in a preview; the rest say so', () => {
    run('edit.pasteAdjacent');
    for (const id of ['edit.delete', 'edit.paste', 'edit.undo', 'nudge.up', 'tool.select']) {
      const r = run(id);
      expect(r.ran, id).toBe(false);
    }
    expect(run('view.home').ran).toBe(true);
    expect(rooms()).toHaveLength(1);
  });

  it('preview commands do not run outside a preview', () => {
    expect(run('paste.confirm').ran).toBe(false);
    expect(run('paste.cancel').ran).toBe(false);
    expect(run('paste.side.next').ran).toBe(false);
  });

  it('preview commands live in the pastePreview context with reassignable keys', () => {
    for (const id of ['paste.confirm', 'paste.cancel', 'paste.side.left', 'paste.side.next']) {
      expect(registry.get(id)?.keyContext).toBe('pastePreview');
    }
    expect(registry.get('paste.cancel')?.defaultKeys).toEqual(['Escape']);
  });
});

describe('strategy edge cases', () => {
  it('the ghost state is plain data and previewState is reset outside a preview', () => {
    run('edit.pasteAdjacent');
    expect(previewState()).toEqual({ side: 'right' });
    run('paste.cancel');
    expect(previewState()).toBeUndefined();
    expect(ghostInfo()).toBeNull();
  });

  it('paste at cursor with the pointer off the canvas starts at the originals', () => {
    cursor = null;
    run('edit.pasteAtCursor');
    expect(ghostInfo()?.offset).toEqual({ x: 0, y: 0, z: 0 });
    expect(getStrategy('atCursor')?.confirmOnClick).toBe(true);
  });
});
