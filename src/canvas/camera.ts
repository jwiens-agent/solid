// Camera controller (PLAN §3.6, D5): pan, orbit, drag zoom and wheel zoom.
// Z is up, the ground plane is z = 0, north is +y. The controller holds plain vectors, so it
// works without WebGL and the unit tests can drive it directly. It allocates nothing per call.
import { OrthographicCamera, Quaternion, Vector3, type Camera } from 'three';
import type { AppState, Projection } from '../core/state';
import { faceBounds, modelBounds, roomBounds, type RoomBounds } from '../model/room';
import type { FaceKey, Room, Vec3 } from '../model/types';

/** Vertical field of view, degrees. */
export const FOV_DEGREES = 45;
export const MIN_DISTANCE = 0.25;
export const MAX_DISTANCE = 2000;
/**
 * Orthographic view (D61): the three.js camera sits this far behind the target, so nothing in
 * the model is clipped in front of it. Near and far bracket that standoff.
 */
export const ORTHO_STANDOFF = 2000;
export const ORTHO_NEAR = 1;
export const ORTHO_FAR = 4000;
/** Zoom-extents margin: the box fills 1 / this much of the view. */
const FRAME_MARGIN = 1.15;
/** Radians of orbit per pixel of drag. */
export const ORBIT_RADIANS_PER_PIXEL = 0.005;
/** Drag zoom: the distance changes by this exponent per pixel (drag up zooms in). */
export const ZOOM_PER_PIXEL = 0.005;
/** Wheel zoom: the distance changes by this exponent per pixel of wheel delta. */
export const ZOOM_PER_WHEEL_PIXEL = 0.0015;
/** The view never gets closer than this to straight up or down, so "up" stays defined. */
const MAX_ELEVATION = (89 * Math.PI) / 180;

const HOME_OFFSET: Readonly<Vec3> = Object.freeze({ x: 5, y: -7, z: 5 });

const UP = new Vector3(0, 0, 1);
const tmpDir = new Vector3();
const tmpRight = new Vector3();
const tmpUp = new Vector3();
const tmpRel = new Vector3();
const tmpPivot = new Vector3();
const fitRight = new Vector3();
const fitUp = new Vector3();
const fitDir = new Vector3();
const fitCorner = new Vector3();
const tmpQuat = new Quaternion();

/** Length of a view change, ms (PLAN §3.6). */
export const VIEW_ANIMATION_MS = 200;
/** A view direction this close to straight up or down counts as vertical. */
const VERTICAL_EPSILON = 1e-6;

function finiteVec(v: Vec3): boolean {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

/** The box of one face, from the model's own face geometry (`faceBounds`). */
function faceBox(room: Room, face: FaceKey): RoomBounds {
  const f = faceBounds(room, face);
  // u and v are the two in-plane axes: (y, z) for east/west, (x, z) for north/south, (x, y) otherwise.
  const [normal, ua, va] =
    face === 'east' || face === 'west'
      ? (['x', 'y', 'z'] as const)
      : face === 'north' || face === 'south'
        ? (['y', 'x', 'z'] as const)
        : (['z', 'x', 'y'] as const);
  const min = { x: 0, y: 0, z: 0 };
  const max = { x: 0, y: 0, z: 0 };
  min[normal] = max[normal] = f.plane;
  [min[ua], max[ua]] = f.u;
  [min[va], max[va]] = f.v;
  return { min, max };
}

function unionBounds(boxes: readonly RoomBounds[]): RoomBounds | null {
  const first = boxes[0];
  if (!first) return null;
  const min = { ...first.min };
  const max = { ...first.max };
  for (const b of boxes) {
    min.x = Math.min(min.x, b.min.x);
    min.y = Math.min(min.y, b.min.y);
    min.z = Math.min(min.z, b.min.z);
    max.x = Math.max(max.x, b.max.x);
    max.y = Math.max(max.y, b.max.y);
    max.z = Math.max(max.z, b.max.z);
  }
  return { min, max };
}

/**
 * Bounds of the selected items, else the model's, else null. A room item contributes its room's
 * box, a surface item the box of that face. Items naming a missing room are ignored.
 */
export function selectionOrModelBounds(
  state: Pick<AppState, 'selection' | 'project'>,
): RoomBounds | null {
  const rooms = state.project.model.rooms;
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const boxes: RoomBounds[] = [];
  for (const item of state.selection) {
    const room = byId.get(item.roomId);
    if (!room) continue;
    boxes.push(item.kind === 'surface' ? faceBox(room, item.face) : roomBounds(room));
  }
  return unionBounds(boxes) ?? modelBounds(rooms);
}

/**
 * The point an orbit turns about (R4.5): the centre of the selected items' box (a face counts
 * as its own box), else of the model's box, else the grid origin. Always a fresh object.
 */
export function orbitPivot(state: Pick<AppState, 'selection' | 'project'>): Vec3 {
  const box = selectionOrModelBounds(state);
  return box ? boundsCenter(box) : { x: 0, y: 0, z: 0 };
}

export function boundsCenter(box: RoomBounds): Vec3 {
  return {
    x: (box.min.x + box.max.x) / 2,
    y: (box.min.y + box.max.y) / 2,
    z: (box.min.z + box.max.z) / 2,
  };
}

export interface CameraInfo {
  position: Vec3;
  target: Vec3;
  pivot: Vec3;
  animating: boolean;
  /** Screen-up direction in the world: +z unless the view is straight up or down. */
  up: Vec3;
  /** The projection the view is drawn with (D61). */
  projection: Projection;
}

/** Where a view change ends: the point looked at, the unit view direction and the distance. */
export interface ViewGoal {
  target: Vec3;
  direction: Vec3;
  distance: number;
}

export interface CameraClock {
  now(): number;
  schedule(cb: () => void): number;
  cancel(id: number): void;
}

const browserClock: CameraClock = {
  now: () => performance.now(),
  schedule: (cb) => requestAnimationFrame(cb),
  cancel: (id) => cancelAnimationFrame(id),
};

/** True when the user asked the system for less motion. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function shortestAngle(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  let d = (to - from) % twoPi;
  if (d > Math.PI) d -= twoPi;
  else if (d < -Math.PI) d += twoPi;
  return d;
}

interface Angles {
  heading: number;
  elevation: number;
  distance: number;
  target: Vector3;
}

export class CameraController {
  readonly position = new Vector3();
  readonly target = new Vector3();
  /**
   * How `apply` builds the three.js camera. Target, direction and distance mean the same in
   * both, so switching changes nothing else (D61, Q27). `position` stays the perspective eye
   * (target - direction * distance); the orthographic camera is placed back at the standoff.
   */
  private mode: Projection = 'perspective';
  private readonly listeners = new Set<() => void>();
  /**
   * Screen-up for a straight-down or straight-up view, where z-up is undefined. +y (north) is
   * up in both, so a plan view reads like a map (R4.2).
   */
  private readonly flatUp = new Vector3(0, 1, 0);
  private anim: {
    id: number;
    start: number;
    duration: number;
    from: Angles;
    to: Angles;
    goal: ViewGoal;
  } | null = null;

  constructor(private readonly clock: CameraClock = browserClock) {
    this.home();
  }

  get projection(): Projection {
    return this.mode;
  }

  /** Switches the projection at once. Target, direction and distance do not change. */
  setProjection(projection: Projection): void {
    if (this.mode === projection) return;
    this.mode = projection;
    this.changed();
  }

  /** Half the visible height at the target, metres: `distance * tan(FOV / 2)` (D61). */
  halfHeight(): number {
    return this.distance() * Math.tan((FOV_DEGREES * Math.PI) / 360);
  }

  /** True while a view change is animating. */
  get animating(): boolean {
    return this.anim !== null;
  }

  /** Stops a running view animation where it is. */
  cancelAnimation(): void {
    if (!this.anim) return;
    this.clock.cancel(this.anim.id);
    this.anim = null;
  }

  private isVertical(dir: Vector3): boolean {
    return Math.hypot(dir.x, dir.y) < VERTICAL_EPSILON;
  }

  /** Screen-up for the current view, written into `out`. */
  viewUp(out: Vector3): Vector3 {
    this.direction(tmpDir);
    return out.copy(this.isVertical(tmpDir) ? this.flatUp : UP);
  }

  /** Right-hand screen axis for the current view, written into `out`. */
  private right(out: Vector3): Vector3 {
    this.direction(tmpDir);
    return out.crossVectors(tmpDir, this.isVertical(tmpDir) ? this.flatUp : UP).normalize();
  }

  private currentAngles(): Angles {
    this.direction(tmpDir);
    const elevation = Math.asin(clamp(tmpDir.z, -1, 1));
    const distance = this.distance();
    const target = this.target.clone();
    if (this.isVertical(tmpDir)) {
      // Looking down, up on screen is the heading; looking up, it is the opposite.
      const s = tmpDir.z < 0 ? 1 : -1;
      return {
        heading: Math.atan2(s * this.flatUp.y, s * this.flatUp.x),
        elevation,
        distance,
        target,
      };
    }
    return { heading: Math.atan2(tmpDir.y, tmpDir.x), elevation, distance, target };
  }

  /**
   * Turns to look along `direction` (from the camera toward the target) about `pivot`: the
   * pivot becomes the target and the camera ends `distance` from it (default: the current
   * distance). A straight-down or straight-up view has north (+y) up on screen. Animates for
   * `duration` ms (default 200); 0 changes the view at once.
   */
  setView(direction: Vec3, pivot: Vec3, opts: { distance?: number; duration?: number } = {}): void {
    const len = Math.hypot(direction.x, direction.y, direction.z);
    if (!(len > 0) || !Number.isFinite(len) || !finiteVec(pivot)) return;
    this.goTo(
      {
        target: { x: pivot.x, y: pivot.y, z: pivot.z },
        direction: { x: direction.x / len, y: direction.y / len, z: direction.z / len },
        distance: opts.distance ?? this.distance(),
      },
      opts.duration ?? VIEW_ANIMATION_MS,
    );
  }

  /** Like `frameBounds`, but animated (the view direction is kept). */
  animateFrame(box: RoomBounds, aspect = 1, duration = VIEW_ANIMATION_MS): void {
    const distance = this.fitDistance(box, aspect);
    if (distance === null) return;
    this.direction(tmpDir);
    this.goTo(
      {
        target: boundsCenter(box),
        direction: { x: tmpDir.x, y: tmpDir.y, z: tmpDir.z },
        distance,
      },
      duration,
    );
  }

  /** Ends at `goal` after `duration` ms (at once for 0 or less). */
  goTo(goal: ViewGoal, duration: number): void {
    this.cancelAnimation();
    const from = this.currentAngles();
    if (!(duration > 0)) {
      this.place(goal);
      this.changed();
      return;
    }
    const vertical = Math.hypot(goal.direction.x, goal.direction.y) < VERTICAL_EPSILON;
    // A vertical goal has north up: heading +y looking down, -y looking up.
    const heading = vertical
      ? goal.direction.z < 0
        ? Math.PI / 2
        : -Math.PI / 2
      : Math.atan2(goal.direction.y, goal.direction.x);
    this.anim = {
      id: 0,
      start: this.clock.now(),
      duration,
      from,
      to: {
        heading: from.heading + shortestAngle(from.heading, heading),
        elevation: Math.asin(clamp(goal.direction.z, -1, 1)),
        distance: goal.distance,
        target: new Vector3(goal.target.x, goal.target.y, goal.target.z),
      },
      goal,
    };
    this.anim.id = this.clock.schedule(this.tick);
    this.changed(); // `animating` just became true
  }

  private readonly tick = (): void => {
    const a = this.anim;
    if (!a) return;
    const t = (this.clock.now() - a.start) / a.duration;
    if (t >= 1) {
      this.anim = null;
      this.place(a.goal);
      this.changed();
      return;
    }
    const e = 1 - Math.pow(1 - Math.max(0, t), 3); // ease out
    const heading = a.from.heading + (a.to.heading - a.from.heading) * e;
    const elevation = a.from.elevation + (a.to.elevation - a.from.elevation) * e;
    const distance = a.from.distance + (a.to.distance - a.from.distance) * e;
    tmpRel.set(
      Math.cos(elevation) * Math.cos(heading),
      Math.cos(elevation) * Math.sin(heading),
      Math.sin(elevation),
    );
    this.target.lerpVectors(a.from.target, a.to.target, e);
    this.position.copy(this.target).addScaledVector(tmpRel, -distance);
    a.id = this.clock.schedule(this.tick);
    this.changed();
  };

  /** Writes the end pose of a view change. */
  private place(goal: ViewGoal): void {
    this.target.set(goal.target.x, goal.target.y, goal.target.z);
    tmpRel.set(goal.direction.x, goal.direction.y, goal.direction.z);
    if (this.isVertical(tmpRel)) {
      tmpRel.set(0, 0, tmpRel.z < 0 ? -1 : 1);
      this.flatUp.set(0, 1, 0);
    }
    this.position.copy(this.target).addScaledVector(tmpRel, -goal.distance);
  }

  /** Calls `listener` after every change. Returns the function that removes it. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private changed(): void {
    for (const l of this.listeners) l();
  }

  distance(): number {
    return this.position.distanceTo(this.target);
  }

  /** Unit view direction (from the camera to the target), written into `out`. */
  direction(out: Vector3): Vector3 {
    return out.subVectors(this.target, this.position).normalize();
  }

  /** The initial view: a three-quarter view of the origin. */
  home(): void {
    this.cancelAnimation();
    this.target.set(0, 0, 0);
    this.position.set(HOME_OFFSET.x, HOME_OFFSET.y, HOME_OFFSET.z);
    this.changed();
  }

  /**
   * Looks at the box from the current direction so that all of it is in view. `aspect` is the
   * viewport's width over height: the box's bounding sphere is fitted to the narrower of the
   * vertical and horizontal half field of view.
   */
  /** Distance at which the box fits the view, or null for a box that cannot be framed. */
  private fitDistance(box: RoomBounds, aspect: number): number | null {
    const c = boundsCenter(box);
    if (!finiteVec(c)) return null;
    const dx = box.max.x - box.min.x;
    const dy = box.max.y - box.min.y;
    const dz = box.max.z - box.min.z;
    if (this.mode === 'orthographic') return this.fitOrthoDistance(box, c, aspect);
    const radius = Math.max(0.5, Math.hypot(dx, dy, dz) / 2);
    const halfV = (FOV_DEGREES / 2) * (Math.PI / 180);
    const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
    const halfH = Math.atan(Math.tan(halfV) * a);
    const fit = (radius / Math.sin(Math.min(halfV, halfH))) * FRAME_MARGIN;
    // MAX_DISTANCE limits gesture zoom-out only; framing may retreat further.
    const dist = Math.max(fit, MIN_DISTANCE);
    return Number.isFinite(dist) ? dist : null;
  }

  /**
   * Orthographic framing (D61): the 8 corners, projected onto the view plane, must fit the
   * frustum in both width and height with the usual margin. Uses the current direction.
   */
  private fitOrthoDistance(box: RoomBounds, c: Vec3, aspect: number): number | null {
    this.direction(fitDir);
    const flat = Math.hypot(fitDir.x, fitDir.y) < VERTICAL_EPSILON;
    fitRight.crossVectors(fitDir, flat ? this.flatUp : UP).normalize();
    fitUp.crossVectors(fitRight, fitDir).normalize();
    let maxU = 0;
    let maxV = 0;
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          fitCorner.set(x - c.x, y - c.y, z - c.z);
          maxU = Math.max(maxU, Math.abs(fitCorner.dot(fitRight)));
          maxV = Math.max(maxV, Math.abs(fitCorner.dot(fitUp)));
        }
      }
    }
    const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
    const half = Math.max(0.5, maxV, maxU / a) * FRAME_MARGIN;
    const dist = Math.max(half / Math.tan((FOV_DEGREES * Math.PI) / 360), MIN_DISTANCE);
    return Number.isFinite(dist) ? dist : null;
  }

  frameBounds(box: RoomBounds, aspect = 1): void {
    const dist = this.fitDistance(box, aspect);
    if (dist === null) return;
    this.cancelAnimation();
    const c = boundsCenter(box);
    this.direction(tmpDir);
    this.target.set(c.x, c.y, c.z);
    this.position.copy(this.target).addScaledVector(tmpDir, -dist);
    this.changed();
  }

  /** Moves camera and target in the view plane. Pixel deltas are in CSS pixels. */
  pan(dxPixels: number, dyPixels: number, viewportHeight: number): void {
    if (!Number.isFinite(dxPixels) || !Number.isFinite(dyPixels) || !(viewportHeight > 0)) return;
    this.cancelAnimation();
    this.right(tmpRight);
    tmpUp.crossVectors(tmpRight, tmpDir).normalize();
    // World units per pixel at the target: the same number in both projections (D61).
    const perPixel = (2 * this.halfHeight()) / viewportHeight;
    // The scene follows the mouse, so the camera moves the other way.
    tmpRel
      .copy(tmpRight)
      .multiplyScalar(-dxPixels * perPixel)
      .addScaledVector(tmpUp, dyPixels * perPixel);
    this.position.add(tmpRel);
    this.target.add(tmpRel);
    this.changed();
  }

  /**
   * Turns camera and target about `pivot`: horizontal drag about the vertical axis, vertical
   * drag about the camera's right axis. The distance to the pivot does not change.
   */
  orbit(dxPixels: number, dyPixels: number, pivot: Vec3): void {
    if (!Number.isFinite(dxPixels) || !Number.isFinite(dyPixels) || !finiteVec(pivot)) return;
    this.cancelAnimation();
    tmpPivot.set(pivot.x, pivot.y, pivot.z);
    const yaw = -dxPixels * ORBIT_RADIANS_PER_PIXEL;
    if (yaw !== 0) {
      this.rotateAbout(tmpPivot, UP, yaw);
      this.flatUp.applyAxisAngle(UP, yaw);
    }

    this.direction(tmpDir);
    const elevation = Math.asin(clamp(tmpDir.z, -1, 1));
    const wanted = -dyPixels * ORBIT_RADIANS_PER_PIXEL;
    const next = elevation + wanted;
    // A plan view is past the limit already: dragging further out leaves it as it is.
    const limited =
      Math.abs(elevation) > MAX_ELEVATION && Math.abs(next) >= Math.abs(elevation)
        ? elevation
        : clamp(next, -MAX_ELEVATION, MAX_ELEVATION);
    const pitch = limited - elevation;
    if (pitch !== 0) {
      this.right(tmpRight);
      if (tmpRight.lengthSq() > 1e-12) this.rotateAbout(tmpPivot, tmpRight, pitch);
    }
    this.changed();
  }

  private rotateAbout(pivot: Vector3, axis: Vector3, angle: number): void {
    tmpQuat.setFromAxisAngle(axis, angle);
    tmpRel.subVectors(this.position, pivot).applyQuaternion(tmpQuat);
    this.position.copy(pivot).add(tmpRel);
    tmpRel.subVectors(this.target, pivot).applyQuaternion(tmpQuat);
    this.target.copy(pivot).add(tmpRel);
  }

  /** Zoom by drag: dragging up (negative dy) moves toward `anchor`. */
  zoomDrag(dyPixels: number, anchor: Vec3): void {
    if (!Number.isFinite(dyPixels)) return;
    this.zoomAt(Math.exp(dyPixels * ZOOM_PER_PIXEL), anchor);
  }

  /** Wheel zoom: a positive delta (scroll down) moves away from `anchor`. */
  zoomWheel(deltaPixels: number, anchor: Vec3): void {
    if (!Number.isFinite(deltaPixels)) return;
    this.zoomAt(Math.exp(deltaPixels * ZOOM_PER_WHEEL_PIXEL), anchor);
  }

  /**
   * Scales the distances of camera and target from `anchor` by `factor` (below 1 zooms in).
   * The view direction does not change. The distance stays within its limits.
   */
  zoomAt(factor: number, anchor: Vec3): void {
    if (!(factor > 0) || !Number.isFinite(factor) || !finiteVec(anchor)) return;
    this.cancelAnimation();
    const dist = this.distance();
    // A framed distance beyond MAX_DISTANCE can zoom in, but not further out.
    const scale = clamp(dist * factor, MIN_DISTANCE, Math.max(MAX_DISTANCE, dist)) / dist;
    if (scale === 1) return;
    tmpPivot.set(anchor.x, anchor.y, anchor.z);
    this.position.sub(tmpPivot).multiplyScalar(scale).add(tmpPivot);
    this.target.sub(tmpPivot).multiplyScalar(scale).add(tmpPivot);
    this.changed();
  }

  /**
   * Writes the pose into a three.js camera. The caller updates the matrices. An orthographic
   * camera gets its position at the standoff, its frustum from the half-height at the target
   * and `aspect` (width over height), and the fixed near and far (D61).
   */
  apply(camera: Camera, aspect = 1): void {
    camera.up.copy(this.viewUp(tmpUp));
    if (camera instanceof OrthographicCamera) {
      this.direction(tmpDir);
      camera.position.copy(this.target).addScaledVector(tmpDir, -ORTHO_STANDOFF);
      const hh = this.halfHeight();
      const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
      camera.left = -hh * a;
      camera.right = hh * a;
      camera.top = hh;
      camera.bottom = -hh;
      camera.near = ORTHO_NEAR;
      camera.far = ORTHO_FAR;
    } else {
      camera.position.copy(this.position);
    }
    // lookAt reads the world matrix, so it must see the new position first.
    camera.updateMatrixWorld();
    camera.lookAt(this.target);
  }

  info(pivot: Vec3): CameraInfo {
    const up = this.viewUp(tmpUp);
    return {
      position: { x: this.position.x, y: this.position.y, z: this.position.z },
      target: { x: this.target.x, y: this.target.y, z: this.target.z },
      pivot: { x: pivot.x, y: pivot.y, z: pivot.z },
      animating: this.animating,
      up: { x: up.x, y: up.y, z: up.z },
      projection: this.mode,
    };
  }
}

/** The one camera of the app. It outlives the canvas, so remounting keeps the view. */
export const cameraController = new CameraController();
