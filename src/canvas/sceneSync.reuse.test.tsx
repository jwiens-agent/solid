import { act } from '@testing-library/react';
import { Mesh, Scene, type Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as history from '../core/history';
import { createContext } from '../core/context';
import { registerAll } from '../core/registerAll';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import { initStore } from '../core/store';
import { addRoom, clearTypeOverride, moveRooms, setTypeOverride } from '../model/ops';
import { SceneSync } from './sceneSync';

registerAll();

const box = (id: string, x: number, y = 0, base = 0) => ({
  id,
  name: id,
  x,
  y,
  width: 4,
  depth: 3,
  base,
  height: 3,
});

function setModel(fn: Parameters<ReturnType<typeof createContext>['transact']>[1]) {
  act(() => {
    createContext().transact('test', fn);
  });
}

/** roomId to the Mesh object that draws the room. */
function meshes(scene: Scene): Map<string, Mesh> {
  const out = new Map<string, Mesh>();
  scene.traverse((o: Object3D) => {
    const id = o.userData?.roomId;
    if (o instanceof Mesh && typeof id === 'string') out.set(id, o);
  });
  return out;
}

let scene: Scene;
let sync: SceneSync;

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  scene = new Scene();
  sync = new SceneSync(scene, vi.fn());
});
afterEach(() => sync.dispose());

const colorOf = (id: string) => sync.faces().find((f) => f.surfaceId === id)?.color;

describe('SceneSync draws one mesh per room and reuses rooms a change leaves alone (T18)', () => {
  it('draws a room as one mesh holding its six faces with their colours', () => {
    setModel((m) => addRoom(m, box('A', 0)));
    const mesh = meshes(scene).get('A')!;
    expect(mesh.userData.surfaceIds).toHaveLength(6);
    expect(mesh.geometry.getAttribute('position').count).toBe(24);
    expect(mesh.geometry.getAttribute('color').count).toBe(24);
    expect(sync.faces()).toHaveLength(6);
  });

  it('keeps the mesh of a room a move does not touch, and rebuilds the moved one', () => {
    setModel((m) => addRoom(addRoom(m, box('A', 0)), box('B', 20)));
    const before = meshes(scene);
    setModel((m) => moveRooms(m, ['B'], { x: 0, y: 6 }));
    const after = meshes(scene);
    expect(after.get('A')).toBe(before.get('A'));
    expect(after.get('B')).not.toBe(before.get('B'));
    expect(sync.faces()).toHaveLength(12);
  });

  it('rebuilds a neighbour whose face type changes, and the colour is right after undo', () => {
    setModel((m) => addRoom(m, box('A', 0)));
    const lone = meshes(scene).get('A')!;
    const colour = colorOf('A:east');
    setModel((m) => addRoom(m, box('B', 4)));
    expect(meshes(scene).get('A')).not.toBe(lone);
    expect(colorOf('A:east')).not.toBe(colour);
    act(() => {
      registry.run('edit.undo');
    });
    expect(colorOf('A:east')).toBe(colour);
    expect(sync.faces()).toHaveLength(6);
  });

  it('rebuilds a room when an override equals the auto type, and drops the marker when cleared', () => {
    setModel((m) => addRoom(m, box('A', 0)));
    const lone = meshes(scene).get('A')!;
    const auto = sync.faces().find((f) => f.surfaceId === 'A:north')!;
    expect(sync.markerCount()).toBe(0);
    // 'externalWall' is what a lone room's north face already is: geometry and colour stay the same.
    setModel((m) => setTypeOverride(m, 'A', 'north', 'externalWall'));
    expect(meshes(scene).get('A')).not.toBe(lone);
    expect(sync.markerCount()).toBe(1);
    expect(sync.faces().find((f) => f.surfaceId === 'A:north')!.color).toBe(auto.color);
    setModel((m) => clearTypeOverride(m, 'A', 'north'));
    expect(sync.markerCount()).toBe(0);
    act(() => {
      registry.run('edit.undo');
    });
    expect(sync.markerCount()).toBe(1);
  });

  it('draws the same faces as a full rebuild would', () => {
    setModel((m) => addRoom(addRoom(m, box('A', 0)), box('B', 4)));
    setModel((m) => moveRooms(m, ['B'], { x: 0, y: 3 }));
    const fresh = new SceneSync(new Scene(), vi.fn());
    try {
      expect(sync.faces()).toEqual(fresh.faces());
    } finally {
      fresh.dispose();
    }
  });
});
