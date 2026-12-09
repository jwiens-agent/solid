// Tester's independent tests for T9 fix round 1 (architect items 1-3). Black-box over the exported API.
import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createInitialState } from '../core/state';
import type { SelectionItem } from '../core/state';
import { box, modelOf } from '../model/testFixtures';
import type { FaceKey } from '../model/types';
import { CameraController, FOV_DEGREES, orbitPivot, selectionOrModelBounds } from './camera';
import { createGroundResolver, PointerTracker } from './pointer';

function stateWith(rooms: ReturnType<typeof box>[], selection: SelectionItem[]) {
  const s = createInitialState();
  return { selection, project: { ...s.project, model: modelOf(...rooms) } };
}

describe('round 1 item 1: orbit pivot is the union of selected item bounds (tester)', () => {
  const room = box(0, 0, 4, 4, 0, 3, 'A');
  const faces: [FaceKey, [number, number, number]][] = [
    ['top', [2, 2, 3]],
    ['bottom', [2, 2, 0]],
    ['east', [4, 2, 1.5]],
    ['west', [0, 2, 1.5]],
    ['north', [2, 4, 1.5]],
    ['south', [2, 0, 1.5]],
  ];
  it.each(faces)('a %s face pivots on its own centre', (face, [x, y, z]) => {
    const p = orbitPivot(stateWith([room], [{ kind: 'surface', roomId: 'A', face }]));
    expect([p.x, p.y, p.z]).toEqual([x, y, z]);
  });

  it('a room item still gives the room centre', () => {
    const p = orbitPivot(stateWith([room], [{ kind: 'room', roomId: 'A' }]));
    expect(p).toEqual({ x: 2, y: 2, z: 1.5 });
  });

  it('mixed room + face on different rooms gives the union centre', () => {
    const b = box(10, 0, 2, 2, 0, 2, 'B');
    const p = orbitPivot(
      stateWith(
        [room, b],
        [
          { kind: 'room', roomId: 'B' },
          { kind: 'surface', roomId: 'A', face: 'west' },
        ],
      ),
    );
    // union: x 0..12, y 0..4 (west face 0..4, room B 0..2), z 0..3 (west face) vs 0..2
    expect(p).toEqual({ x: 6, y: 2, z: 1.5 });
  });

  it('a missing room falls back to the model box, then the origin', () => {
    const b = box(10, 0, 2, 2, 0, 2, 'B');
    const missing: SelectionItem[] = [{ kind: 'surface', roomId: 'nope', face: 'top' }];
    expect(orbitPivot(stateWith([room, b], missing))).toEqual({ x: 6, y: 2, z: 1.5 });
    expect(orbitPivot(stateWith([], missing))).toEqual({ x: 0, y: 0, z: 0 });
    expect(selectionOrModelBounds(stateWith([], []))).toBeNull();
  });
});

describe('round 1 item 3: frameBounds keeps every corner in NDC at any aspect (tester)', () => {
  const b = { min: { x: -22, y: -2, z: 0 }, max: { x: 22, y: 2, z: 3 } };
  it.each([0.25, 0.5, 1, 2, 3])('aspect %s', (aspect) => {
    const c = new CameraController();
    c.frameBounds(b, aspect);
    const cam = new PerspectiveCamera(FOV_DEGREES, aspect, 0.1, 5000);
    c.apply(cam);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    for (const x of [b.min.x, b.max.x])
      for (const y of [b.min.y, b.max.y])
        for (const z of [b.min.z, b.max.z]) {
          const n = new Vector3(x, y, z).project(cam);
          expect(Math.abs(n.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(n.y)).toBeLessThanOrEqual(1);
        }
  });
  it('a narrow viewport sits further back than a wide one', () => {
    const narrow = new CameraController();
    const wide = new CameraController();
    narrow.frameBounds(b, 0.5);
    wide.frameBounds(b, 2);
    expect(narrow.distance()).toBeGreaterThan(wide.distance());
  });
});

describe('round 1 item 2: one snapped, live ground point (tester)', () => {
  function rig(settings = { gridSize: 1, snap: true }) {
    const controller = new CameraController();
    const camera = new PerspectiveCamera(FOV_DEGREES, 800 / 600, 0.1, 5000);
    const resolve = createGroundResolver({
      sync: () => {
        controller.apply(camera);
        camera.updateMatrixWorld();
        camera.updateProjectionMatrix();
      },
      camera,
      size: () => ({ width: 800, height: 600 }),
      settings: () => settings,
    });
    const tracker = new PointerTracker();
    tracker.bind(resolve);
    return { controller, resolve, tracker, settings };
  }
  const onGrid = (v: number, g: number) => Math.abs(v / g - Math.round(v / g)) < 1e-6;

  it('(a) snap on: resolver and tracker agree and lie on the grid', () => {
    const r = rig({ gridSize: 0.5, snap: true });
    r.tracker.move(430, 350);
    const tool = r.resolve(430, 350)!;
    const tracked = r.tracker.current()!;
    expect(tracked).toEqual(tool);
    expect(onGrid(tool.x, 0.5) && onGrid(tool.y, 0.5)).toBe(true);
  });

  it('(b) snap off: both give the same raw, off-grid point', () => {
    const r = rig({ gridSize: 1, snap: false });
    r.tracker.move(433, 351);
    const tool = r.resolve(433, 351)!;
    expect(r.tracker.current()).toEqual(tool);
    expect(onGrid(tool.x, 1) && onGrid(tool.y, 1)).toBe(false);
  });

  it('(c) a stationary cursor follows pan, zoom, grid change and snap toggle', () => {
    const r = rig({ gridSize: 1, snap: false });
    r.tracker.move(500, 400);
    const p0 = r.tracker.current()!;
    r.controller.pan(60, 30, 600);
    const p1 = r.tracker.current()!;
    expect(p1).not.toEqual(p0);
    expect(p1).toEqual(r.resolve(500, 400));
    r.controller.zoomAt(0.5, { x: 0, y: 0, z: 0 });
    const p2 = r.tracker.current()!;
    expect(p2).not.toEqual(p1);
    r.settings.snap = true;
    r.settings.gridSize = 2;
    const p3 = r.tracker.current()!;
    expect(onGrid(p3.x, 2) && onGrid(p3.y, 2)).toBe(true);
    r.settings.gridSize = 5;
    const p4 = r.tracker.current()!;
    expect(onGrid(p4.x, 5) && onGrid(p4.y, 5)).toBe(true);
    expect(p4).toEqual(r.resolve(500, 400));
  });

  it('no pointer position, or cleared, gives null; a sky miss gives null', () => {
    const r = rig();
    expect(r.tracker.current()).toBeNull();
    r.tracker.move(10, 10);
    r.tracker.clear();
    expect(r.tracker.current()).toBeNull();
    expect(r.resolve(400, -100000)).toBeNull();
  });
});
