import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CameraController, VIEW_ANIMATION_MS, type CameraClock } from './camera';

function fakeClock() {
  let t = 0;
  let pending: (() => void) | null = null;
  const clock: CameraClock = {
    now: () => t,
    schedule: (cb) => {
      pending = cb;
      return 1;
    },
    cancel: () => {
      pending = null;
    },
  };
  return {
    clock,
    advance(ms: number) {
      t += ms;
      const cb = pending;
      pending = null;
      cb?.();
    },
    hasPending: () => pending !== null,
  };
}

const origin = { x: 0, y: 0, z: 0 };
const dirOf = (c: CameraController) => c.direction(new Vector3());

describe('CameraController.setView', () => {
  it('top looks straight down with north (+y) up on the screen', () => {
    const c = new CameraController(fakeClock().clock);
    c.setView({ x: 0, y: 0, z: -1 }, origin, { duration: 0 });
    expect(dirOf(c).toArray()).toEqual([0, 0, -1]);
    expect(c.info(origin).up).toEqual({ x: 0, y: 1, z: 0 });
    expect(c.distance()).toBeCloseTo(Math.hypot(5, 7, 5), 9);
  });

  it('bottom looks straight up, also with north up', () => {
    const c = new CameraController(fakeClock().clock);
    c.setView({ x: 0, y: 0, z: 1 }, origin, { duration: 0 });
    expect(dirOf(c).toArray()).toEqual([0, 0, 1]);
    expect(c.info(origin).up).toEqual({ x: 0, y: 1, z: 0 });
  });

  it('front looks from -y toward +y with z up', () => {
    const c = new CameraController(fakeClock().clock);
    c.setView({ x: 0, y: 1, z: 0 }, origin, { duration: 0 });
    const d = dirOf(c);
    expect(d.y).toBeCloseTo(1, 12);
    expect(c.position.y).toBeLessThan(c.target.y);
    expect(c.info(origin).up).toEqual({ x: 0, y: 0, z: 1 });
  });

  it('turns about the pivot: the pivot becomes the target and the distance is kept', () => {
    const c = new CameraController(fakeClock().clock);
    const before = c.distance();
    c.setView({ x: 0, y: 1, z: 0 }, { x: 10, y: 20, z: 3 }, { duration: 0 });
    expect(c.target.toArray()).toEqual([10, 20, 3]);
    expect(c.distance()).toBeCloseTo(before, 9);
  });

  it('ignores a zero or non-finite direction', () => {
    const c = new CameraController(fakeClock().clock);
    const before = c.position.toArray();
    c.setView({ x: 0, y: 0, z: 0 }, origin, { duration: 0 });
    c.setView({ x: NaN, y: 0, z: 1 }, origin, { duration: 0 });
    c.setView({ x: 0, y: 1, z: 0 }, { x: Infinity, y: 0, z: 0 }, { duration: 0 });
    expect(c.position.toArray()).toEqual(before);
  });

  it('animates for 200 ms, and ends exactly on the goal', () => {
    const f = fakeClock();
    const c = new CameraController(f.clock);
    let changes = 0;
    c.onChange(() => changes++);
    c.setView({ x: 0, y: 0, z: -1 }, origin);
    expect(VIEW_ANIMATION_MS).toBe(200);
    expect(c.animating).toBe(true);
    expect(c.info(origin).animating).toBe(true);
    // Not there yet: the first frames are partway.
    f.advance(50);
    expect(c.animating).toBe(true);
    const mid = dirOf(c);
    expect(mid.z).toBeLessThan(0);
    expect(mid.z).toBeGreaterThan(-1);
    f.advance(100);
    expect(c.animating).toBe(true);
    f.advance(60);
    expect(c.animating).toBe(false);
    expect(f.hasPending()).toBe(false);
    expect(dirOf(c).toArray()).toEqual([0, 0, -1]);
    expect(changes).toBeGreaterThanOrEqual(4);
  });

  it('keeps the distance to the pivot constant to the end of the animation', () => {
    const f = fakeClock();
    const c = new CameraController(f.clock);
    const d = c.distance();
    c.setView({ x: 1, y: 0, z: 0 }, origin);
    f.advance(100);
    expect(c.distance()).toBeCloseTo(d, 9);
    f.advance(200);
    expect(c.distance()).toBeCloseTo(d, 9);
  });

  it('takes the short way round in heading', () => {
    const f = fakeClock();
    const c = new CameraController(f.clock);
    // Start looking toward heading ~ -3 rad, end at +3 rad: 0.28 rad apart through pi.
    c.setView({ x: Math.cos(-3), y: Math.sin(-3), z: 0 }, origin, { duration: 0 });
    c.setView({ x: Math.cos(3), y: Math.sin(3), z: 0 }, origin);
    f.advance(100);
    const mid = dirOf(c);
    expect(mid.x).toBeLessThan(-0.9); // passes near heading pi, not near heading 0
  });

  it('a duration of 0 (reduced motion) changes the view at once with no frames', () => {
    const f = fakeClock();
    const c = new CameraController(f.clock);
    c.setView({ x: 0, y: 1, z: 0 }, origin, { duration: 0 });
    expect(c.animating).toBe(false);
    expect(f.hasPending()).toBe(false);
  });

  it('a user gesture during an animation stops it', () => {
    const f = fakeClock();
    const c = new CameraController(f.clock);
    c.setView({ x: 0, y: 0, z: -1 }, origin);
    c.pan(10, 10, 600);
    expect(c.animating).toBe(false);
    expect(f.hasPending()).toBe(false);
    c.setView({ x: 0, y: 0, z: -1 }, origin);
    c.orbit(10, 0, origin);
    expect(c.animating).toBe(false);
    c.setView({ x: 0, y: 0, z: -1 }, origin);
    c.zoomAt(0.5, origin);
    expect(c.animating).toBe(false);
    c.setView({ x: 0, y: 0, z: -1 }, origin);
    c.home();
    expect(c.animating).toBe(false);
  });

  it('a new view during an animation starts from where the camera is', () => {
    const f = fakeClock();
    const c = new CameraController(f.clock);
    c.setView({ x: 0, y: 0, z: -1 }, origin);
    f.advance(100);
    c.setView({ x: 0, y: 1, z: 0 }, origin);
    f.advance(300);
    expect(c.animating).toBe(false);
    expect(dirOf(c).y).toBeCloseTo(1, 12);
  });

  it('animateFrame keeps the direction and ends framing the box', () => {
    const f = fakeClock();
    const c = new CameraController(f.clock);
    const d = dirOf(c).clone();
    c.animateFrame({ min: { x: 10, y: 10, z: 0 }, max: { x: 14, y: 14, z: 3 } }, 1);
    f.advance(300);
    expect(c.animating).toBe(false);
    expect(c.target.toArray()).toEqual([12, 12, 1.5]);
    expect(dirOf(c).angleTo(d)).toBeLessThan(1e-9);
  });
});

describe('navigation from a plan view', () => {
  it('pan moves camera and target east when dragging left, in the top view', () => {
    const c = new CameraController(fakeClock().clock);
    c.setView({ x: 0, y: 0, z: -1 }, origin, { duration: 0 });
    c.pan(-100, 0, 600);
    expect(c.target.x).toBeGreaterThan(0.1);
    expect(c.target.y).toBeCloseTo(0, 9);
    c.pan(0, 100, 600);
    expect(c.target.y).toBeGreaterThan(0.1); // drag down: the scene follows, camera moves north
  });

  it('orbit leaves the plan view when dragged vertically, and yaw keeps it vertical', () => {
    const c = new CameraController(fakeClock().clock);
    c.setView({ x: 0, y: 0, z: -1 }, origin, { duration: 0 });
    c.orbit(50, 0, origin);
    expect(dirOf(c).z).toBeCloseTo(-1, 9);
    // The screen-up turned with the yaw.
    const up = c.info(origin).up;
    expect(Math.hypot(up.x, up.y)).toBeCloseTo(1, 9);
    expect(up.x).not.toBeCloseTo(0, 3);
    c.orbit(0, 60, origin); // dragging further past the straight-down limit changes nothing
    expect(dirOf(c).z).toBeCloseTo(-1, 9);
    c.orbit(0, -60, origin); // dragging back up leaves the plan view
    expect(dirOf(c).z).toBeGreaterThan(-1);
    expect(dirOf(c).z).toBeLessThan(-0.9);
  });

  it('orbit keeps the distance to the pivot from a plan view', () => {
    const c = new CameraController(fakeClock().clock);
    c.setView({ x: 0, y: 0, z: 1 }, origin, { duration: 0 });
    const d = c.position.distanceTo(new Vector3(0, 0, 0));
    c.orbit(30, 40, origin);
    expect(c.position.distanceTo(new Vector3(0, 0, 0))).toBeCloseTo(d, 9);
  });
});
