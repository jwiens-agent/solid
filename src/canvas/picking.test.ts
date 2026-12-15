import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createContext } from '../core/context';
import { registerAll } from '../core/registerAll';
import { createInitialState } from '../core/state';
import { initStore } from '../core/store';
import { addRoom } from '../model/ops';
import { deriveSurfaces } from '../model/surfaces';
import { selectTool } from './tools/select';
import { registry } from '../core/registry';
import { getState } from '../core/store';
import { bindPickHost, pickAt, pickSurface, rayAt, type PickRay } from './picking';
import { pickTopElevation } from './tools/drawBox';

registerAll();

const room = (id: string, x: number, y: number, base = 0, height = 3) => ({
  id,
  name: id,
  x,
  y,
  width: 4,
  depth: 3,
  base,
  height,
});

function load(...rooms: ReturnType<typeof room>[]) {
  initStore(createInitialState());
  createContext().transact('test', (m) => rooms.reduce((acc, r) => addRoom(acc, r), m));
}

const surfacesOf = () => deriveSurfaces(getState().project.model).all;
const ray = (origin: [number, number, number], dir: [number, number, number]): PickRay => ({
  origin: { x: origin[0], y: origin[1], z: origin[2] },
  dir: { x: dir[0], y: dir[1], z: dir[2] },
});

afterEach(() => bindPickHost(null));

describe('pickSurface', () => {
  beforeEach(() => load(room('A', 0, 0)));

  it('hits the roof from above and the floor from below', () => {
    expect(pickSurface(surfacesOf(), ray([2, 1.5, 10], [0, 0, -1]))).toMatchObject({
      roomId: 'A',
      face: 'top',
    });
    expect(pickSurface(surfacesOf(), ray([2, 1.5, -10], [0, 0, 1]))).toMatchObject({
      face: 'bottom',
    });
  });

  it('hits each wall from outside', () => {
    const s = surfacesOf();
    expect(pickSurface(s, ray([-5, 1.5, 1.5], [1, 0, 0]))?.face).toBe('west');
    expect(pickSurface(s, ray([9, 1.5, 1.5], [-1, 0, 0]))?.face).toBe('east');
    expect(pickSurface(s, ray([2, -5, 1.5], [0, 1, 0]))?.face).toBe('south');
    expect(pickSurface(s, ray([2, 8, 1.5], [0, -1, 0]))?.face).toBe('north');
  });

  it('misses outside the face and when the ray points away', () => {
    expect(pickSurface(surfacesOf(), ray([20, 20, 10], [0, 0, -1]))).toBeNull();
    expect(pickSurface(surfacesOf(), ray([2, 1.5, 10], [0, 0, 1]))).toBeNull();
    expect(pickSurface(surfacesOf(), ray([2, 1.5, 10], [1, 0, 0]))).toBeNull();
  });

  it('lets the nearest face decide: a taller room hides the roof behind it', () => {
    load(room('A', 0, 0, 0, 3), room('B', 10, 0, 0, 9));
    // Looking along +x from the west at roof height of A: B's west wall is behind A's, A's west
    // wall is nearer.
    expect(pickSurface(surfacesOf(), ray([-5, 1.5, 2], [1, 0, 0]))).toMatchObject({
      roomId: 'A',
      face: 'west',
    });
    // From the east at z = 6 only B is tall enough: its east wall, never A's roof.
    expect(pickSurface(surfacesOf(), ray([30, 1.5, 6], [-1, 0, 0]))).toMatchObject({
      roomId: 'B',
      face: 'east',
    });
  });

  it('picks the face that looks at the ray on a shared wall', () => {
    load(room('A', 0, 0), room('B', 4, 0));
    expect(pickSurface(surfacesOf(), ray([-5, 1.5, 1.5], [1, 0, 0]))).toMatchObject({
      roomId: 'A',
      face: 'west',
    });
    // Seen from inside A, the face on the far side that looks back at the viewer wins: B's west.
    expect(pickSurface(surfacesOf(), ray([2, 1.5, 1.5], [1, 0, 0]))).toMatchObject({
      roomId: 'B',
      face: 'west',
    });
    expect(pickSurface(surfacesOf(), ray([10, 1.5, 1.5], [-1, 0, 0]))).toMatchObject({
      roomId: 'B',
      face: 'east',
    });
  });

  it('is consistent with the camera: a ray through a face centre picks that face', () => {
    const cam = new PerspectiveCamera(45, 1, 0.1, 500);
    cam.position.set(12, -14, 10);
    cam.lookAt(2, 1.5, 1.5);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    for (const s of surfacesOf()) {
      const c = { x: 0, y: 0, z: 0 };
      for (const v of s.vertices) {
        c.x += v.x / 4;
        c.y += v.y / 4;
        c.z += v.z / 4;
      }
      const dir = new Vector3(c.x, c.y, c.z).sub(cam.position);
      const hit = pickSurface(
        [s],
        ray([cam.position.x, cam.position.y, cam.position.z], [dir.x, dir.y, dir.z]),
      );
      expect(hit?.face).toBe(s.face);
    }
  });
});

describe('pickAt', () => {
  it('is null without a viewport, and uses the bound ray', () => {
    load(room('A', 0, 0));
    expect(pickAt(1, 1)).toBeNull();
    bindPickHost({ rayAt: () => ray([2, 1.5, 10], [0, 0, -1]), groundAt: () => null });
    expect(pickAt(1, 1)?.face).toBe('top');
    bindPickHost({ rayAt: () => null, groundAt: () => null });
    expect(pickAt(1, 1)).toBeNull();
  });
});

describe('50 rooms (AC5)', () => {
  it('picks in under 2 ms per raycast', () => {
    const rooms = [];
    for (let i = 0; i < 50; i++) rooms.push(room(`R${i}`, (i % 10) * 5, Math.floor(i / 10) * 4));
    load(...rooms);
    const all = surfacesOf();
    expect(all).toHaveLength(300);
    const runs = 2000;
    const t0 = performance.now();
    let hits = 0;
    for (let i = 0; i < runs; i++) {
      const x = (i * 7.3) % 50;
      const y = (i * 3.1) % 20;
      if (pickSurface(all, ray([x, y, 40], [0.1, 0.05, -1]))) hits++;
    }
    const per = (performance.now() - t0) / runs;
    console.log(`pick: ${per.toFixed(4)} ms per raycast over 300 surfaces (${hits} hits)`);
    expect(hits).toBeGreaterThan(0);
    expect(per).toBeLessThan(2);
  });
});

describe('select tool', () => {
  const ev = (shiftKey: boolean, button = 0) => ({
    x: 5,
    y: 5,
    ground: null,
    button,
    ctrlKey: false,
    altKey: false,
    shiftKey,
    metaKey: false,
  });

  beforeEach(() => load(room('A', 0, 0)));

  // D68.2: R5.5 (a click picks a surface) is superseded by P2-R1 / D52 (room first).
  it('click selects the room, then a surface; shift-click toggles; empty space clears', () => {
    bindPickHost({ rayAt: () => ray([2, 1.5, 10], [0, 0, -1]), groundAt: () => null });
    selectTool.click?.(ev(false));
    expect(getState().selection).toEqual([{ kind: 'room', roomId: 'A' }]);
    selectTool.click?.(ev(false));
    expect(getState().selection).toEqual([{ kind: 'surface', roomId: 'A', face: 'top' }]);
    bindPickHost({ rayAt: () => ray([-5, 1.5, 1.5], [1, 0, 0]), groundAt: () => null });
    selectTool.click?.(ev(true));
    expect(getState().selection).toHaveLength(2);
    selectTool.click?.(ev(true));
    expect(getState().selection).toEqual([{ kind: 'surface', roomId: 'A', face: 'top' }]);
    bindPickHost({ rayAt: () => ray([50, 50, 10], [0, 0, -1]), groundAt: () => null });
    selectTool.click?.(ev(true));
    expect(getState().selection).toHaveLength(1);
    selectTool.click?.(ev(false));
    expect(getState().selection).toEqual([]);
  });

  it('ignores non-left clicks and adds no undo step', () => {
    bindPickHost({ rayAt: () => ray([2, 1.5, 10], [0, 0, -1]), groundAt: () => null });
    selectTool.click?.(ev(false, 2));
    expect(getState().selection).toEqual([]);
    selectTool.click?.(ev(false));
    expect(registry.run('edit.undo').ran).toBe(true); // undoes the addRoom, not the selection
    expect(getState().project.model.rooms).toHaveLength(0);
  });
});

describe('one ray host (D40, AC10)', () => {
  it('picking and draw box get the same ray for the same point from the one host', () => {
    load(room('A', 0, 0));
    let calls = 0;
    bindPickHost({
      rayAt: (x, y) => {
        calls++;
        return ray([x, y, 10], [0, 0, -1]);
      },
      groundAt: () => null,
    });
    expect(rayAt(2, 1.5)).toEqual(ray([2, 1.5, 10], [0, 0, -1]));
    expect(pickAt(2, 1.5)).toMatchObject({ roomId: 'A', face: 'top' });
    expect(pickTopElevation(getState().project.model.rooms, rayAt(2, 1.5)!)).toBe(3);
    expect(calls).toBe(3); // rayAt (twice) and pickAt all asked the one host
  });

  it('a ray exactly through a roof edge gives the top face in both', () => {
    load(room('A', 0, 0));
    // Down the x = 4 edge, above the roof's east edge: top and east wall tie on distance.
    const edge = ray([4, 1.5, 10], [0, 0, -1]);
    expect(pickSurface(surfacesOf(), edge)).toMatchObject({ roomId: 'A', face: 'top' });
    expect(pickTopElevation(getState().project.model.rooms, edge)).toBe(3);
    // From the side and above, through the same edge line: the roof still wins over the wall.
    const slant = ray([10, 1.5, 9], [-1, 0, -1]);
    const hit = pickSurface(surfacesOf(), slant);
    expect(hit?.face).toBe('top');
    expect(pickTopElevation(getState().project.model.rooms, slant)).toBe(3);
  });

  it('a tie between a top face and a wall goes to the top whatever the model order', () => {
    load(room('A', 0, 0));
    const s = surfacesOf();
    const reversed = [...s].reverse();
    const edge = ray([4, 1.5, 10], [0, 0, -1]);
    expect(pickSurface(reversed, edge)?.face).toBe('top');
  });
});
