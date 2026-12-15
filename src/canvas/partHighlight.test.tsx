// The part hover highlight (PLAN T36, D65): set and clear, cleared by a selection change, an edit
// and undo, never in the store or the history, and drawn by SceneSync (T36 AC1).
import { act, cleanup } from '@testing-library/react';
import { Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createContext } from '../core/context';
import * as history from '../core/history';
import { registerAll } from '../core/registerAll';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import { getState, initStore } from '../core/store';
import { addRoom } from '../model/ops';
import { box } from '../model/testFixtures';
import { callProbe } from '../testing/probes';
import {
  getPartHighlight,
  getPartHighlightState,
  onChange,
  setPartHighlight,
} from './partHighlight';
import { SceneSync } from './sceneSync';

registerAll();

const rect = [
  { x: 4, y: 1, z: 0 },
  { x: 4, y: 2, z: 0 },
  { x: 4, y: 2, z: 3 },
  { x: 4, y: 1, z: 3 },
];
const model = () => getState().project.model;

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  setPartHighlight(null);
});
afterEach(() => {
  setPartHighlight(null);
  cleanup();
});

describe('partHighlight', () => {
  it('sets, reads through the probe, and clears the rectangles', () => {
    expect(getPartHighlight()).toBeNull();
    expect(callProbe('partHighlight')).toBeNull();
    setPartHighlight([rect], { x: 1, y: 0, z: 0 });
    expect(getPartHighlight()).toEqual([rect]);
    expect(callProbe('partHighlight')).toEqual([rect]);
    expect(getPartHighlightState()!.normal).toEqual({ x: 1, y: 0, z: 0 });
    setPartHighlight(null);
    expect(callProbe('partHighlight')).toBeNull();
    setPartHighlight([rect]);
    setPartHighlight([]);
    expect(getPartHighlight()).toBeNull();
  });

  it('notifies on a change only, and stops notifying after unsubscribe', () => {
    const fn = vi.fn();
    const stop = onChange(fn);
    setPartHighlight(null); // already clear
    expect(fn).not.toHaveBeenCalled();
    setPartHighlight([rect]);
    setPartHighlight(null);
    expect(fn).toHaveBeenCalledTimes(2);
    stop();
    setPartHighlight([rect]);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('is cleared by a selection change', () => {
    act(() => createContext().setSelection([{ kind: 'room', roomId: 'A' }]));
    setPartHighlight([rect]);
    act(() => createContext().setSelection([{ kind: 'room', roomId: 'B' }]));
    expect(getPartHighlight()).toBeNull();
  });

  it('is cleared by a model change and by undo, and adds nothing to store or history', () => {
    act(() => createContext().transact('add', (m) => addRoom(m, box(0, 0, 4, 3, 0, 3, 'A'))));
    const depth = history.undoDepth();
    const stateBefore = getState();
    setPartHighlight([rect]);
    // Showing a highlight changes neither the store nor the history.
    expect(getState()).toBe(stateBefore);
    expect(history.undoDepth()).toBe(depth);
    expect(JSON.stringify(getState().project)).not.toContain('"rects"');

    act(() => createContext().transact('add', (m) => addRoom(m, box(8, 0, 4, 3, 0, 3, 'B'))));
    expect(getPartHighlight()).toBeNull();
    expect(history.undoDepth()).toBe(depth + 1);

    setPartHighlight([rect]);
    act(() => {
      registry.run('edit.undo');
    });
    expect(getPartHighlight()).toBeNull();
    expect(history.undoDepth()).toBe(depth);
    expect(model().rooms).toHaveLength(1);
  });

  it('survives a store change that touches neither selection nor rooms', () => {
    setPartHighlight([rect]);
    act(() => initStore({ ...getState() }));
    expect(getPartHighlight()).toEqual([rect]);
  });
});

describe('SceneSync part overlay', () => {
  let sync: SceneSync;
  let scene: Scene;
  const invalidate = vi.fn();
  beforeEach(() => {
    scene = new Scene();
    invalidate.mockClear();
    sync = new SceneSync(scene, invalidate);
  });
  afterEach(() => sync.dispose());

  it('draws one quad per rectangle, lifted along the normal, and removes it on clear', () => {
    expect(sync.partHighlightCount()).toBe(0);
    setPartHighlight([rect, rect], { x: 1, y: 0, z: 0 });
    expect(sync.partHighlightCount()).toBe(2);
    expect(invalidate).toHaveBeenCalled();
    let mesh: import('three').Mesh | undefined;
    scene.traverse((o) => {
      if (!mesh && o.renderOrder === 10 && 'isMesh' in o) mesh = o as import('three').Mesh;
    });
    const pos = mesh!.geometry.getAttribute('position');
    expect(pos.getX(0)).toBeCloseTo(4.005, 6); // in front of the plane x = 4
    expect(pos.getY(0)).toBeCloseTo(1, 6);
    setPartHighlight(null);
    expect(sync.partHighlightCount()).toBe(0);
  });

  it('is cleared with the model; the selection overlay is separate and under it', () => {
    act(() => createContext().transact('add', (m) => addRoom(m, box(0, 0, 4, 3, 0, 3, 'A'))));
    act(() => createContext().setSelection([{ kind: 'surface', roomId: 'A', face: 'east' }]));
    setPartHighlight([rect], { x: 1, y: 0, z: 0 });
    expect(sync.highlighted()).toEqual(['A:east']);
    expect(sync.partHighlightCount()).toBe(1);
    act(() => createContext().setSelection([]));
    expect(sync.partHighlightCount()).toBe(0);
  });
});
