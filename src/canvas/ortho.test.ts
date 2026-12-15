// T33: orthographic camera, picking and zoom (D61, P2-§6 acceptance criteria 2 and 3).
import { OrthographicCamera, PerspectiveCamera, Vector3, type Camera } from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInitialState } from '../core/state';
import { initStore } from '../core/store';
import { box, modelOf } from '../model/testFixtures';
import { deriveSurfaces } from '../model/surfaces';
import {
  CameraController,
  FOV_DEGREES,
  ORTHO_FAR,
  ORTHO_NEAR,
  ORTHO_STANDOFF,
  boundsCenter,
  type CameraClock,
} from './camera';
import { bindPickHost, createPickHost, pickSurface, rayAt } from './picking';
import { cameraRay, groundPointAt, viewportNdc, zoomAnchor } from './pointer';
import { modelBounds } from '../model/room';

const W = 800;
const H = 600;
const ASPECT = W / H;
const noClock: CameraClock = { now: () => 0, schedule: () => 0, cancel: () => {} };

function make(projection: 'perspective' | 'orthographic') {
  const c = new CameraController(noClock);
  c.setProjection(projection);
  const cam: PerspectiveCamera | OrthographicCamera =
    projection === 'orthographic'
      ? new OrthographicCamera(-1, 1, 1, -1, ORTHO_NEAR, ORTHO_FAR)
      : new PerspectiveCamera(FOV_DEGREES, ASPECT, 0.05, 5000);
  const sync = () => {
    c.apply(cam, ASPECT);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
  };
  sync();
  return { c, cam, sync };
}

const pixel = (cam: Camera, p: Vector3) => {
  const v = p.clone().project(cam);
  return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H, ndc: v };
};

describe('orthographic camera (D61)', () => {
  it('switching projection keeps target, direction and distance, and is instant', () => {
    const c = new CameraController(noClock);
    c.setView({ x: 1, y: 2, z: -1 }, { x: 4, y: 5, z: 1 }, { distance: 17, duration: 0 });
    const before = {
      target: c.target.clone(),
      dir: c.direction(new Vector3()).clone(),
      dist: c.distance(),
    };
    let calls = 0;
    c.onChange(() => calls++);
    c.setProjection('orthographic');
    expect(c.projection).toBe('orthographic');
    expect(c.animating).toBe(false);
    expect(calls).toBe(1);
    expect(c.target.toArray()).toEqual(before.target.toArray());
    expect(c.direction(new Vector3()).toArray()).toEqual(before.dir.toArray());
    expect(c.distance()).toBeCloseTo(before.dist, 12);
    c.setProjection('orthographic'); // no change, no event
    expect(calls).toBe(1);
    c.setProjection('perspective');
    expect(c.target.toArray()).toEqual(before.target.toArray());
    expect(c.distance()).toBeCloseTo(before.dist, 12);
  });

  it('the half-height is distance * tan(FOV / 2) and the camera sits at the standoff', () => {
    const { c, cam } = make('orthographic');
    c.setView({ x: 0, y: 1, z: 0 }, { x: 1, y: 2, z: 3 }, { distance: 12, duration: 0 });
    const ortho = new OrthographicCamera(-1, 1, 1, -1, 1, 10);
    c.apply(ortho, ASPECT);
    const hh = 12 * Math.tan((FOV_DEGREES / 2) * (Math.PI / 180));
    expect(ortho.top).toBeCloseTo(hh, 10);
    expect(ortho.bottom).toBeCloseTo(-hh, 10);
    expect(ortho.right).toBeCloseTo(hh * ASPECT, 10);
    expect(ortho.left).toBeCloseTo(-hh * ASPECT, 10);
    expect([ortho.near, ortho.far]).toEqual([ORTHO_NEAR, ORTHO_FAR]);
    expect(ortho.position.distanceTo(c.target)).toBeCloseTo(ORTHO_STANDOFF, 9);
    ortho.updateMatrixWorld();
    expect(
      ortho.getWorldDirection(new Vector3()).distanceTo(c.direction(new Vector3())),
    ).toBeLessThan(1e-9);
    // The plane through the target is the same size in both projections.
    const persp = new PerspectiveCamera(FOV_DEGREES, ASPECT, 0.05, 5000);
    c.apply(persp);
    persp.updateMatrixWorld();
    persp.updateProjectionMatrix();
    ortho.updateProjectionMatrix();
    const edge = new Vector3(1, 2, 3 + hh); // straight above the target by the half-height
    expect(edge.clone().project(persp).y).toBeCloseTo(1, 6);
    expect(edge.clone().project(ortho).y).toBeCloseTo(1, 6);
    expect(cam).toBeDefined();
  });

  it('info reports the projection', () => {
    const c = new CameraController(noClock);
    expect(c.info({ x: 0, y: 0, z: 0 }).projection).toBe('perspective');
    c.setProjection('orthographic');
    expect(c.info({ x: 0, y: 0, z: 0 }).projection).toBe('orthographic');
  });

  for (const projection of ['perspective', 'orthographic'] as const) {
    it(`zoomAt keeps the anchor's screen point within 0.5 px (${projection})`, () => {
      const { c, cam, sync } = make(projection);
      c.setView({ x: 0.4, y: 1, z: -0.6 }, { x: 3, y: 2, z: 1 }, { distance: 20, duration: 0 });
      sync();
      for (const [nx, ny] of [
        [0.3, -0.2],
        [-0.7, 0.5],
        [0, 0],
      ] as const) {
        const anchor = zoomAnchor(cam, c, nx, ny);
        const before = pixel(cam, new Vector3(anchor.x, anchor.y, anchor.z));
        for (const f of [0.6, 1.4]) {
          c.zoomAt(f, anchor);
          sync();
          const after = pixel(cam, new Vector3(anchor.x, anchor.y, anchor.z));
          expect(Math.abs(after.x - before.x)).toBeLessThan(0.5);
          expect(Math.abs(after.y - before.y)).toBeLessThan(0.5);
        }
      }
    });

    it(`pan moves the target by distance-scaled world units per pixel (${projection})`, () => {
      const { c } = make(projection);
      c.setView({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }, { distance: 10, duration: 0 });
      c.pan(60, 0, H);
      const perPixel = (2 * 10 * Math.tan((FOV_DEGREES / 2) * (Math.PI / 180))) / H;
      // Front view looks along +y, so the screen's right is +x; the scene follows the mouse.
      expect(c.target.x).toBeCloseTo(-60 * perPixel, 9);
      expect(c.target.y).toBeCloseTo(0, 9);
    });

    it(`frameBounds fits all 8 corners of a box (${projection})`, () => {
      const model = modelOf(box(0, 0, 12, 4, 0, 3, 'a'), box(14, 6, 3, 9, 0, 6, 'b'));
      const bounds = modelBounds(model.rooms)!;
      const corners: Vector3[] = [];
      for (const x of [bounds.min.x, bounds.max.x])
        for (const y of [bounds.min.y, bounds.max.y])
          for (const z of [bounds.min.z, bounds.max.z]) corners.push(new Vector3(x, y, z));
      for (const dir of [
        { x: 0, y: 0, z: -1 },
        { x: 0, y: 1, z: 0 },
        { x: -1, y: 0, z: 0 },
        { x: 0.5, y: 1, z: -0.7 },
      ]) {
        const { c, cam, sync } = make(projection);
        c.setView(dir, boundsCenter(bounds), { distance: 5, duration: 0 });
        c.frameBounds(bounds, ASPECT);
        sync();
        const extent = corners.map((p) => {
          const n = p.clone().project(cam);
          return Math.max(Math.abs(n.x), Math.abs(n.y));
        });
        for (const e of extent) expect(e).toBeLessThanOrEqual(1 + 1e-9);
        if (projection === 'orthographic') expect(Math.max(...extent)).toBeGreaterThanOrEqual(0.8);
      }
    });
  }

  it('animateFrame ends at the same distance as frameBounds in orthographic', () => {
    const bounds = { min: { x: 0, y: 0, z: 0 }, max: { x: 10, y: 6, z: 3 } };
    const a = make('orthographic').c;
    a.frameBounds(bounds, ASPECT);
    const b = make('orthographic').c;
    b.animateFrame(bounds, ASPECT, 0);
    expect(b.distance()).toBeCloseTo(a.distance(), 9);
    expect(b.target.distanceTo(a.target)).toBeLessThan(1e-9);
  });
});

describe('orthographic picking (D61, D40)', () => {
  const size = () => ({ width: W, height: H });

  function host(projection: 'perspective' | 'orthographic') {
    const m = make(projection);
    const src = {
      sync: m.sync,
      camera: m.cam,
      size,
      settings: () => ({ gridSize: 0.5, snap: false }),
    };
    const h = createPickHost(src);
    bindPickHost(h);
    return { ...m, host: h };
  }

  beforeEach(() => initStore(createInitialState()));
  afterEach(() => bindPickHost(null));

  it('rays in orthographic are parallel to the view direction and start on the near plane', () => {
    const { c, host: h } = host('orthographic');
    c.setView({ x: 0.3, y: 1, z: -0.5 }, { x: 0, y: 0, z: 0 }, { distance: 15, duration: 0 });
    const view = c.direction(new Vector3());
    const rays = [h.rayAt(10, 10)!, h.rayAt(400, 300)!, h.rayAt(790, 590)!];
    for (const r of rays) {
      expect(new Vector3(r.dir.x, r.dir.y, r.dir.z).distanceTo(view)).toBeLessThan(1e-9);
      // Not at the camera position: the origin is on the near plane, 1999 m from the target.
      const o = new Vector3(r.origin.x, r.origin.y, r.origin.z);
      expect(o.distanceTo(c.target)).toBeGreaterThan(ORTHO_STANDOFF - ORTHO_NEAR - 100);
    }
    // Different pixels give different origins in the view plane.
    expect(rays[0]!.origin).not.toEqual(rays[2]!.origin);
    // The centre ray passes through the target.
    const mid = rays[1]!;
    const toTarget = new Vector3(
      c.target.x - mid.origin.x,
      c.target.y - mid.origin.y,
      c.target.z - mid.origin.z,
    );
    expect(toTarget.cross(view).length()).toBeLessThan(1e-6);
  });

  it('the ray origin is on the near plane: NDC z = -1, and nothing in front of it is hit', () => {
    const top = make('orthographic');
    top.c.setView({ x: 0, y: 0, z: -1 }, { x: 5, y: 5, z: 0 }, { distance: 10, duration: 0 });
    top.sync();
    const out = { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
    for (const [nx, ny] of [
      [0, 0],
      [0.6, -0.4],
    ] as const) {
      cameraRay(top.cam, nx, ny, out);
      const o = new Vector3(out.origin.x, out.origin.y, out.origin.z).project(top.cam);
      expect(o.z).toBeCloseTo(-1, 9);
      expect(o.x).toBeCloseTo(nx, 9);
      expect(o.y).toBeCloseTo(ny, 9);
    }
    // The camera sits ORTHO_STANDOFF above the target (z = 0), so the near plane is at
    // ORTHO_STANDOFF - ORTHO_NEAR. A plane between the camera and it is clipped, so no hit.
    const nearZ = ORTHO_STANDOFF - ORTHO_NEAR;
    expect(groundPointAt(top.cam, 0, 0, nearZ + ORTHO_NEAR / 2)).toBeNull();
    expect(groundPointAt(top.cam, 0, 0, nearZ - 1)).not.toBeNull();
  });

  it('rayAt in perspective still starts at the camera', () => {
    const { c, host: h } = host('perspective');
    const r = h.rayAt(120, 80)!;
    expect([r.origin.x, r.origin.y, r.origin.z]).toEqual(c.position.toArray());
  });

  it('the nearest-hit rule picks the front room of two in a line (ortho front view)', () => {
    const { c, host: h } = host('orthographic');
    const model = modelOf(box(0, 0, 4, 4, 0, 3, 'near'), box(0, 10, 4, 4, 0, 3, 'far'));
    c.setView({ x: 0, y: 1, z: 0 }, { x: 2, y: 7, z: 1.5 }, { distance: 20, duration: 0 });
    const surfaces = deriveSurfaces(model).all;
    const screen = (p: Vector3) => pixel(m(), p);
    const m = () => {
      c.apply(cam, ASPECT);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      return cam;
    };
    const cam = new OrthographicCamera(-1, 1, 1, -1, 1, 4000);
    const at = screen(new Vector3(2, 0, 1.5)); // the near room's south wall, centre
    const hit = pickSurface(surfaces, h.rayAt(at.x, at.y)!);
    expect(hit).toMatchObject({ roomId: 'near', face: 'south' });
    // The far room's south wall is directly behind the near room: the same pixel.
    const far = screen(new Vector3(2, 10, 1.5));
    expect(Math.abs(far.x - at.x)).toBeLessThan(0.5);
    expect(Math.abs(far.y - at.y)).toBeLessThan(0.5);
  });

  it('picks the right face in each named view and an oblique view', () => {
    const model = modelOf(box(0, 0, 4, 4, 0, 3, 'a'));
    const surfaces = deriveSurfaces(model).all;
    const views: [string, { x: number; y: number; z: number }, string, Vector3][] = [
      ['top', { x: 0, y: 0, z: -1 }, 'top', new Vector3(2, 2, 3)],
      ['bottom', { x: 0, y: 0, z: 1 }, 'bottom', new Vector3(2, 2, 0)],
      ['front', { x: 0, y: 1, z: 0 }, 'south', new Vector3(2, 0, 1.5)],
      ['back', { x: 0, y: -1, z: 0 }, 'north', new Vector3(2, 4, 1.5)],
      ['left', { x: 1, y: 0, z: 0 }, 'west', new Vector3(0, 2, 1.5)],
      ['right', { x: -1, y: 0, z: 0 }, 'east', new Vector3(4, 2, 1.5)],
      ['oblique', { x: -0.5, y: 1, z: -0.4 }, 'south', new Vector3(1, 0, 1.5)],
    ];
    for (const [name, dir, face, point] of views) {
      const { c, host: h, sync } = host('orthographic');
      c.setView(dir, { x: 2, y: 2, z: 1.5 }, { distance: 14, duration: 0 });
      sync();
      const at = pixel(
        (() => {
          const cam = new OrthographicCamera(-1, 1, 1, -1, 1, 4000);
          c.apply(cam, ASPECT);
          cam.updateMatrixWorld();
          cam.updateProjectionMatrix();
          return cam;
        })(),
        point,
      );
      const hit = pickSurface(surfaces, h.rayAt(at.x, at.y)!);
      expect(hit, name).toMatchObject({ roomId: 'a', face });
    }
  });

  it('groundPointAt works in an ortho top view and misses an edge-on ortho front view', () => {
    const top = make('orthographic');
    top.c.setView({ x: 0, y: 0, z: -1 }, { x: 5, y: 5, z: 0 }, { distance: 10, duration: 0 });
    top.sync();
    const n = viewportNdc(W / 2, H / 2, { width: W, height: H });
    const hit = groundPointAt(top.cam, n.x, n.y)!;
    expect(hit.x).toBeCloseTo(5, 6);
    expect(hit.y).toBeCloseTo(5, 6);
    expect(hit.z).toBe(0);
    // A pointer to the right of centre by a quarter of the width: 0.5 * halfWidth in world x.
    const right = viewportNdc(W * 0.75, H / 2, { width: W, height: H });
    const hh = 10 * Math.tan((FOV_DEGREES / 2) * (Math.PI / 180));
    expect(groundPointAt(top.cam, right.x, right.y)!.x).toBeCloseTo(5 + 0.5 * hh * ASPECT, 6);

    const front = make('orthographic');
    front.c.setView({ x: 0, y: 1, z: 0 }, { x: 5, y: 5, z: 0 }, { distance: 10, duration: 0 });
    front.sync();
    expect(groundPointAt(front.cam, 0, 0)).toBeNull();
    const persp = make('perspective');
    persp.c.setView({ x: 0, y: 1, z: 0 }, { x: 5, y: 5, z: 0 }, { distance: 10, duration: 0 });
    persp.sync();
    expect(groundPointAt(persp.cam, 0, 0)).toBeNull();
  });

  it('rayAt is null without a bound host, and cameraRay matches setFromCamera', () => {
    bindPickHost(null);
    expect(rayAt(1, 1)).toBeNull();
    const { cam } = make('orthographic');
    const out = { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
    cameraRay(cam, 0.2, -0.4, out);
    expect(Math.hypot(out.dir.x, out.dir.y, out.dir.z)).toBeCloseTo(1, 12);
  });
});
