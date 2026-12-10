import { beforeEach, describe, expect, it } from 'vitest';
import { createContext } from '../core/context';
import * as history from '../core/history';
import { createInitialState } from '../core/state';
import { getState, initStore } from '../core/store';
import { box, modelOf } from '../model/testFixtures';
import { makePayload } from './format';
import {
  beginPaste,
  commitPaste,
  getStrategy,
  registerStrategy,
  type PlacementStrategy,
} from './pipeline';
import { inPlace } from './strategies/inPlace';

const shift: PlacementStrategy<never, { dx: number }> = {
  id: 'test.shift',
  parseOptions: (raw) => {
    const dx = (raw as { dx?: unknown } | null)?.dx;
    if (typeof dx !== 'number') throw new Error('dx must be a number');
    return { dx };
  },
  start: (_i, o) => ({ placement: { offset: { x: o?.dx ?? 1, y: 0, z: 0 } } }),
  place: () => ({ offset: { x: 0, y: 0, z: 0 } }),
  confirmOnClick: false,
};
const interactive: PlacementStrategy<{ n: number }> = {
  id: 'test.interactive',
  start: () => ({ preview: { n: 0 } }),
  place: () => ({ offset: { x: 0, y: 0, z: 0 } }),
  confirmOnClick: true,
};
if (!getStrategy('inPlace')) registerStrategy(inPlace);
registerStrategy(shift);
registerStrategy(interactive);

const A = () => box(0, 0, 4, 3, 0, 3, 'A', { north: 'internalWall' });

beforeEach(() => {
  const s = createInitialState();
  s.project.model = modelOf(A());
  s.clipboard = makePayload(s.project.model, ['A']);
  initStore(s);
  history.clear();
});

describe('paste pipeline (AC2)', () => {
  it('a test-only strategy places rooms through beginPaste', () => {
    beginPaste(createContext(), 'test.shift', { dx: 5 });
    const rooms = getState().project.model.rooms;
    expect(rooms).toHaveLength(2);
    expect(rooms[1]).toMatchObject({
      x: 5,
      y: 0,
      name: 'A copy',
      typeOverrides: { north: 'internalWall' },
    });
    expect(history.undoDepth()).toBe(1);
  });

  it('an interactive strategy enters pastePreview with no undo step and no new room', () => {
    beginPaste(createContext(), 'test.interactive');
    const mode = getState().mode;
    expect(mode.kind).toBe('pastePreview');
    if (mode.kind === 'pastePreview') {
      expect(mode.session.strategy).toBe('test.interactive');
      expect(mode.session.state).toEqual({ n: 0 });
      expect(mode.session.payload).toBe(getState().clipboard);
    }
    expect(history.undoDepth()).toBe(0);
    expect(getState().project.model.rooms).toHaveLength(1);
  });

  it('commitPaste is one transact: new ids, copy names, overrides, offset, selection', () => {
    const payload = makePayload(modelOf(A(), box(10, 0, 2, 2, 0, 3, 'B')), ['A', 'B']);
    commitPaste(createContext(), payload, { offset: { x: 1, y: 2, z: 3 } });
    const rooms = getState().project.model.rooms;
    expect(rooms).toHaveLength(3);
    const [, a, b] = rooms;
    expect([a!.name, b!.name]).toEqual(['A copy', 'B copy']);
    expect(a!.id).not.toBe('A');
    expect(a!.id).not.toBe(b!.id);
    expect(a).toMatchObject({ x: 1, y: 2, base: 3, typeOverrides: { north: 'internalWall' } });
    expect(b).toMatchObject({ x: 11, y: 2, base: 3 });
    expect(getState().selection).toEqual([
      { kind: 'room', roomId: a!.id },
      { kind: 'room', roomId: b!.id },
    ]);
    expect(history.undoDepth()).toBe(1);
  });

  it('refuses an empty clipboard, an unknown strategy and bad options', () => {
    expect(() => beginPaste(createContext(), 'nope')).toThrow('Unknown paste strategy');
    expect(() => beginPaste(createContext(), 'test.shift', {})).toThrow('dx must be a number');
    expect(() => beginPaste(createContext(), 'inPlace', { x: 1 })).toThrow('takes no options');
    initStore({ ...getState(), clipboard: null });
    expect(() => beginPaste(createContext(), 'inPlace')).toThrow('clipboard is empty');
    expect(() => registerStrategy(shift)).toThrow('already registered');
    expect(history.undoDepth()).toBe(0);
  });
});
