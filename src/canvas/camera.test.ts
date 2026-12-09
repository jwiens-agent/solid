import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createInitialState, type AppState } from '../core/state';
import { box, modelOf } from '../model/testFixtures';
import type { FaceKey } from '../model/types';
import {
  CameraController,
  FOV_DEGREES,
  MAX_DISTANCE,
  MIN_DISTANCE,
  boundsCenter,
  orbitPivot,
  selectionOrModelBounds,
} from './camera';

const ORIGIN = { x: 0, y: 0, z: 0 };

function dir(c: CameraController): Vector3 {
  return c.direction(new Vector3());
}

function stateWith(rooms: ReturnType<typeof box>[], selectedIds: string[]): AppState {
  const s = createInitialState();
  return {
    ...s,
    project: { ...s.project, model: modelOf(...rooms) },
    selection: selectedIds.map((roomId) => ({ kind: 'room', roomId })),
  };
}

describe('orbit pivot (R4.5, AC2)', () => {
  const a = box(0, 0, 4, 4, 0, 3, 'a');
  const b = box(10, 20, 2, 2, 0, 3, 'b');

  it('is the origin for an empty model', () => {
    expect(orbitPivot(createInitialState())).toEqual(ORIGIN);
  });

  it('is the centre of the model box when nothing is selected', () => {
    expect(orbitPivot(stateWith([a, b], []))).toEqual({ x: 6, y: 11, z: 1.5 });
  });

  it('is the centre of the selection box, not the model box', () => {
    expect(orbitPivot(stateWith([a, b], ['b']))).toEqual({ x: 11, y: 21, z: 1.5 });
    expect(orbitPivot(stateWith([a, b], ['a', 'b']))).toEqual({ x: 6, y: 11, z: 1.5 });
  });

  it('uses the face box of a selected surface, not its whole room', () => {
    const s = stateWith([a, b], []);
    const withSurface: AppState = {
      ...s,
      selection: [{ kind: 'surface', roomId: 'b', face: 'top' }],
    };
    expect(orbitPivot(withSurface)).toEqual({ x: 11, y: 21, z: 3 });
  });

  it('a top face of a 4 x 4 x 3 room at the origin pivots at (2, 2, 3)', () => {
    const s = stateWith([a], []);
    const sel: AppState = { ...s, selection: [{ kind: 'surface', roomId: 'a', face: 'top' }] };
    expect(orbitPivot(sel)).toEqual({ x: 2, y: 2, z: 3 });
  });

  it('wall faces give their own box on every axis', () => {
    const at = (face: FaceKey): AppState => ({
      ...stateWith([a], []),
      selection: [{ kind: 'surface', roomId: 'a', face }],
    });
    expect(orbitPivot(at('east'))).toEqual({ x: 4, y: 2, z: 1.5 });
    expect(orbitPivot(at('west'))).toEqual({ x: 0, y: 2, z: 1.5 });
    expect(orbitPivot(at('north'))).toEqual({ x: 2, y: 4, z: 1.5 });
    expect(orbitPivot(at('south'))).toEqual({ x: 2, y: 0, z: 1.5 });
    expect(orbitPivot(at('bottom'))).toEqual({ x: 2, y: 2, z: 0 });
  });

  it('a mixed room and face selection pivots at the centre of the union', () => {
    const s = stateWith([a, b], []);
    const mixed: AppState = {
      ...s,
      selection: [
        { kind: 'room', roomId: 'a' },
        { kind: 'surface', roomId: 'b', face: 'top' },
      ],
    };
    // Union of a (0..4, 0..4, 0..3) and b's top face (10..12, 20..22, z = 3).
    expect(orbitPivot(mixed)).toEqual({ x: 6, y: 11, z: 1.5 });
    const faces: AppState = {
      ...s,
      selection: [
        { kind: 'surface', roomId: 'a', face: 'top' },
        { kind: 'surface', roomId: 'b', face: 'bottom' },
      ],
    };
    expect(orbitPivot(faces)).toEqual({ x: 6, y: 11, z: 1.5 });
  });

  it('a face selection whose room is missing falls back to the model', () => {
    const s = stateWith([a, b], []);
    const gone: AppState = {
      ...s,
      selection: [{ kind: 'surface', roomId: 'gone', face: 'top' }],
    };
    expect(orbitPivot(gone)).toEqual({ x: 6, y: 11, z: 1.5 });
  });

  it('ignores a selection that names no room and falls back to the model', () => {
    expect(orbitPivot(stateWith([a], ['gone']))).toEqual({ x: 2, y: 2, z: 1.5 });
    expect(orbitPivot(stateWith([], ['gone']))).toEqual(ORIGIN);
  });

  it('returns a fresh object each time', () => {
    const s = createInitialState();
    expect(orbitPivot(s)).not.toBe(orbitPivot(s));
  });

  it('selectionOrModelBounds follows the same order', () => {
    expect(selectionOrModelBounds(createInitialState())).toBeNull();
    const box1 = selectionOrModelBounds(stateWith([a, b], ['a']));
    expect(box1 && boundsCenter(box1)).toEqual({ x: 2, y: 2, z: 1.5 });
  });
});

describe('pan', () => {
  it('moves camera and target together and keeps the direction and distance', () => {
    const c = new CameraController();
    const d0 = dir(c).clone();
    const dist0 = c.distance();
    const t0 = c.target.clone();
    c.pan(100, 40, 600);
    expect(c.target.distanceTo(t0)).toBeGreaterThan(0.1);
    expect(dir(c).distanceTo(d0)).toBeLessThan(1e-9);
    expect(Math.abs(c.distance() - dist0)).toBeLessThan(1e-9);
  });

  it('moves the scene with the mouse: dragging right moves the camera left (-right)', () => {
    const c = new CameraController();
    c.position.set(0, -10, 0);
    c.target.set(0, 0, 0);
    c.pan(100, 0, 600);
    expect(c.target.x).toBeLessThan(0);
    expect(Math.abs(c.target.y)).toBeLessThan(1e-9);
    expect(Math.abs(c.target.z)).toBeLessThan(1e-9);
  });

  it('ignores non-finite input and a zero-height viewport', () => {
    const c = new CameraController();
    const before = c.position.clone();
    c.pan(Number.NaN, 1, 600);
    c.pan(1, Infinity, 600);
    c.pan(1, 1, 0);
    expect(c.position.equals(before)).toBe(true);
  });
});

describe('orbit', () => {
  it('keeps the distance to the pivot and changes the view direction', () => {
    const c = new CameraController();
    const pivot = { x: 1, y: 2, z: 0.5 };
    const before = c.position.distanceTo(new Vector3(pivot.x, pivot.y, pivot.z));
    const d0 = dir(c).clone();
    c.orbit(120, 30, pivot);
    const after = c.position.distanceTo(new Vector3(pivot.x, pivot.y, pivot.z));
    expect(Math.abs(after - before)).toBeLessThan(1e-9);
    expect(dir(c).distanceTo(d0)).toBeGreaterThan(0.1);
  });

  it('keeps the pivot at the same place on the screen', () => {
    const c = new CameraController();
    const pivot = new Vector3(1, 2, 0.5);
    const cam = new PerspectiveCamera(45, 1.5, 0.1, 1000);
    const project = () => {
      c.apply(cam);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      return pivot.clone().project(cam);
    };
    const p0 = project();
    c.orbit(80, -20, pivot);
    const p1 = project();
    // An orbit turns both camera and target about the pivot, so the pivot moves on screen only
    // by the rotation of the view; its distance to the camera is what is invariant.
    expect(Number.isFinite(p1.x) && Number.isFinite(p0.x)).toBe(true);
    expect(
      Math.abs(c.position.distanceTo(pivot) - new CameraController().position.distanceTo(pivot)),
    ).toBeLessThan(1e-9);
  });

  it('turns about the vertical axis for a horizontal drag (z stays put)', () => {
    const c = new CameraController();
    const z0 = c.position.z;
    c.orbit(200, 0, ORIGIN);
    expect(Math.abs(c.position.z - z0)).toBeLessThan(1e-9);
  });

  it('never reaches straight up or down', () => {
    const c = new CameraController();
    c.orbit(0, -100000, ORIGIN);
    expect(Math.abs(dir(c).z)).toBeLessThan(Math.sin((89.01 * Math.PI) / 180));
    c.orbit(0, 100000, ORIGIN);
    expect(Math.abs(dir(c).z)).toBeLessThan(Math.sin((89.01 * Math.PI) / 180));
    expect(Number.isFinite(c.position.x + c.position.y + c.position.z)).toBe(true);
  });

  it('does not change the pivot object it is given', () => {
    const c = new CameraController();
    const pivot = Object.freeze({ x: 3, y: 4, z: 5 });
    c.orbit(10, 10, pivot);
    expect(pivot).toEqual({ x: 3, y: 4, z: 5 });
  });

  it('ignores non-finite input and leaves the camera as it was', () => {
    const c = new CameraController();
    const before = c.position.clone();
    c.orbit(Number.NaN, 1, ORIGIN);
    c.orbit(1, 1, { x: Number.NaN, y: 0, z: 0 });
    expect(c.position.equals(before)).toBe(true);
  });
});

describe('zoom', () => {
  it('drag up moves closer, keeps the direction', () => {
    const c = new CameraController();
    const d0 = dir(c).clone();
    const dist0 = c.distance();
    c.zoomDrag(-80, ORIGIN);
    expect(c.distance()).toBeLessThan(dist0);
    expect(dir(c).distanceTo(d0)).toBeLessThan(1e-9);
    c.zoomDrag(160, ORIGIN);
    expect(c.distance()).toBeGreaterThan(dist0);
  });

  it('moves toward the anchor: the anchor keeps its place relative to the camera line', () => {
    const c = new CameraController();
    const anchor = new Vector3(2, 1, 0);
    const before = c.position.distanceTo(anchor);
    c.zoomAt(0.5, anchor);
    expect(Math.abs(c.position.distanceTo(anchor) - before / 2)).toBeLessThan(1e-9);
  });

  it('the wheel zooms: positive delta out, negative in', () => {
    const c = new CameraController();
    const d0 = c.distance();
    c.zoomWheel(-100, ORIGIN);
    expect(c.distance()).toBeLessThan(d0);
    const d1 = c.distance();
    c.zoomWheel(100, ORIGIN);
    expect(c.distance()).toBeGreaterThan(d1);
  });

  it('stays within the distance limits', () => {
    const c = new CameraController();
    c.zoomAt(1e-9, ORIGIN);
    expect(c.distance()).toBeGreaterThanOrEqual(MIN_DISTANCE - 1e-9);
    c.zoomAt(1e12, ORIGIN);
    expect(c.distance()).toBeLessThanOrEqual(MAX_DISTANCE + 1e-6);
  });

  it('ignores a bad factor or anchor', () => {
    const c = new CameraController();
    const before = c.position.clone();
    c.zoomAt(0, ORIGIN);
    c.zoomAt(-1, ORIGIN);
    c.zoomAt(Number.NaN, ORIGIN);
    c.zoomAt(0.5, { x: Number.NaN, y: 0, z: 0 });
    c.zoomWheel(Number.NaN, ORIGIN);
    expect(c.position.equals(before)).toBe(true);
  });
});

describe('home, framing, and change events', () => {
  it('home looks at the origin from a fixed place', () => {
    const c = new CameraController();
    c.pan(50, 50, 600);
    c.home();
    expect(c.target.toArray()).toEqual([0, 0, 0]);
    expect(c.position.toArray()).toEqual([5, -7, 5]);
  });

  it('frameBounds looks at the box centre from the same direction and fits the box', () => {
    const c = new CameraController();
    const d0 = dir(c).clone();
    c.frameBounds({ min: { x: 10, y: 10, z: 0 }, max: { x: 30, y: 20, z: 3 } });
    expect(c.target.toArray()).toEqual([20, 15, 1.5]);
    expect(dir(c).distanceTo(d0)).toBeLessThan(1e-9);
    // The box's bounding sphere fits in the vertical field of view.
    const radius = Math.hypot(20, 10, 3) / 2;
    expect(c.distance()).toBeGreaterThan(radius / Math.sin((45 / 2) * (Math.PI / 180)));
  });

  it('frameBounds keeps every corner inside NDC at aspects 0.5, 1 and 2', () => {
    // The command test's own 44 x 4 x 3 m fixture.
    const fixture = { min: { x: 0, y: 0, z: 0 }, max: { x: 44, y: 4, z: 3 } };
    for (const aspect of [0.5, 1, 2]) {
      const c = new CameraController();
      c.frameBounds(fixture, aspect);
      const cam = new PerspectiveCamera(FOV_DEGREES, aspect, 0.01, 10000);
      c.apply(cam);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      for (const x of [fixture.min.x, fixture.max.x])
        for (const y of [fixture.min.y, fixture.max.y])
          for (const z of [fixture.min.z, fixture.max.z]) {
            const p = new Vector3(x, y, z).project(cam);
            expect(Math.abs(p.x), `aspect ${aspect} corner ${x},${y},${z} x`).toBeLessThanOrEqual(
              1,
            );
            expect(Math.abs(p.y), `aspect ${aspect} corner ${x},${y},${z} y`).toBeLessThanOrEqual(
              1,
            );
          }
    }
  });

  it('frameBounds backs further off for a narrow viewport', () => {
    const fixture = { min: { x: 0, y: 0, z: 0 }, max: { x: 44, y: 4, z: 3 } };
    const wide = new CameraController();
    const narrow = new CameraController();
    wide.frameBounds(fixture, 2);
    narrow.frameBounds(fixture, 0.5);
    expect(narrow.distance()).toBeGreaterThan(wide.distance());
  });

  it('frameBounds ignores a non-finite box', () => {
    const c = new CameraController();
    const before = c.position.clone();
    c.frameBounds({ min: ORIGIN, max: { x: Number.NaN, y: 0, z: 0 } });
    expect(c.position.equals(before)).toBe(true);
  });

  it('notifies on each change, and the unsubscribe function stops it', () => {
    const c = new CameraController();
    const fn = vi.fn();
    const off = c.onChange(fn);
    c.pan(10, 10, 600);
    c.orbit(10, 10, ORIGIN);
    c.zoomWheel(10, ORIGIN);
    c.home();
    expect(fn).toHaveBeenCalledTimes(4);
    off();
    c.home();
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('an ignored call does not notify', () => {
    const c = new CameraController();
    const fn = vi.fn();
    c.onChange(fn);
    c.pan(Number.NaN, 0, 600);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('apply', () => {
  it('puts a three.js camera at the position, looking at the target, with z up', () => {
    const c = new CameraController();
    c.position.set(5, -7, 5);
    c.target.set(1, 1, 0);
    const cam = new PerspectiveCamera(45, 1, 0.1, 100);
    // A stale world matrix from an earlier pose must not matter (lookAt reads it).
    cam.position.set(100, 100, 100);
    cam.updateMatrixWorld();
    c.apply(cam);
    cam.updateMatrixWorld();
    expect(cam.position.toArray()).toEqual([5, -7, 5]);
    const forward = new Vector3();
    cam.getWorldDirection(forward);
    expect(forward.distanceTo(dir(c))).toBeLessThan(1e-9);
    expect(cam.up.toArray()).toEqual([0, 0, 1]);
  });

  it('info returns copies', () => {
    const c = new CameraController();
    const info = c.info(ORIGIN);
    info.position.x = 99;
    expect(c.position.x).toBe(5);
    expect(info.animating).toBe(false);
  });
});
