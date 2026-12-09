// Camera controller (PLAN §3.6, D5): pan, orbit, drag zoom and wheel zoom.
// Z is up, the ground plane is z = 0, north is +y. The controller holds plain vectors, so it
// works without WebGL and the unit tests can drive it directly. It allocates nothing per call.
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { AppState } from '../core/state';
import { faceBounds, modelBounds, roomBounds, type RoomBounds } from '../model/room';
import type { FaceKey, Room, Vec3 } from '../model/types';

/** Vertical field of view, degrees. */
export const FOV_DEGREES = 45;
export const MIN_DISTANCE = 0.25;
export const MAX_DISTANCE = 2000;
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
const tmpQuat = new Quaternion();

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
}

export class CameraController {
  readonly position = new Vector3();
  readonly target = new Vector3();
  private readonly listeners = new Set<() => void>();

  constructor() {
    this.home();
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
    this.target.set(0, 0, 0);
    this.position.set(HOME_OFFSET.x, HOME_OFFSET.y, HOME_OFFSET.z);
    this.changed();
  }

  /**
   * Looks at the box from the current direction so that all of it is in view. `aspect` is the
   * viewport's width over height: the box's bounding sphere is fitted to the narrower of the
   * vertical and horizontal half field of view.
   */
  frameBounds(box: RoomBounds, aspect = 1): void {
    const c = boundsCenter(box);
    if (!finiteVec(c)) return;
    const dx = box.max.x - box.min.x;
    const dy = box.max.y - box.min.y;
    const dz = box.max.z - box.min.z;
    const radius = Math.max(0.5, Math.hypot(dx, dy, dz) / 2);
    const halfV = (FOV_DEGREES / 2) * (Math.PI / 180);
    const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
    const halfH = Math.atan(Math.tan(halfV) * a);
    const fit = (radius / Math.sin(Math.min(halfV, halfH))) * 1.15;
    // MAX_DISTANCE limits gesture zoom-out only; framing may retreat further.
    const dist = Math.max(fit, MIN_DISTANCE);
    if (!Number.isFinite(dist)) return;
    this.direction(tmpDir);
    this.target.set(c.x, c.y, c.z);
    this.position.copy(this.target).addScaledVector(tmpDir, -dist);
    this.changed();
  }

  /** Moves camera and target in the view plane. Pixel deltas are in CSS pixels. */
  pan(dxPixels: number, dyPixels: number, viewportHeight: number): void {
    if (!Number.isFinite(dxPixels) || !Number.isFinite(dyPixels) || !(viewportHeight > 0)) return;
    this.direction(tmpDir);
    tmpRight.crossVectors(tmpDir, UP).normalize();
    tmpUp.crossVectors(tmpRight, tmpDir).normalize();
    const perPixel =
      (2 * this.distance() * Math.tan((FOV_DEGREES * Math.PI) / 360)) / viewportHeight;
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
    tmpPivot.set(pivot.x, pivot.y, pivot.z);
    const yaw = -dxPixels * ORBIT_RADIANS_PER_PIXEL;
    if (yaw !== 0) this.rotateAbout(tmpPivot, UP, yaw);

    this.direction(tmpDir);
    const elevation = Math.asin(clamp(tmpDir.z, -1, 1));
    const wanted = -dyPixels * ORBIT_RADIANS_PER_PIXEL;
    const pitch = clamp(elevation + wanted, -MAX_ELEVATION, MAX_ELEVATION) - elevation;
    if (pitch !== 0) {
      tmpRight.crossVectors(tmpDir, UP);
      if (tmpRight.lengthSq() > 1e-12) {
        tmpRight.normalize();
        this.rotateAbout(tmpPivot, tmpRight, pitch);
      }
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
    const dist = this.distance();
    // A framed distance beyond MAX_DISTANCE can zoom in, but not further out.
    const scale = clamp(dist * factor, MIN_DISTANCE, Math.max(MAX_DISTANCE, dist)) / dist;
    if (scale === 1) return;
    tmpPivot.set(anchor.x, anchor.y, anchor.z);
    this.position.sub(tmpPivot).multiplyScalar(scale).add(tmpPivot);
    this.target.sub(tmpPivot).multiplyScalar(scale).add(tmpPivot);
    this.changed();
  }

  /** Writes the pose into a three.js camera. The caller updates the matrices. */
  apply(camera: PerspectiveCamera): void {
    camera.up.set(0, 0, 1);
    camera.position.copy(this.position);
    // lookAt reads the world matrix, so it must see the new position first.
    camera.updateMatrixWorld();
    camera.lookAt(this.target);
  }

  info(pivot: Vec3): CameraInfo {
    return {
      position: { x: this.position.x, y: this.position.y, z: this.position.z },
      target: { x: this.target.x, y: this.target.y, z: this.target.z },
      pivot: { x: pivot.x, y: pivot.y, z: pivot.z },
      animating: false,
    };
  }
}

/** The one camera of the app. It outlives the canvas, so remounting keeps the view. */
export const cameraController = new CameraController();
