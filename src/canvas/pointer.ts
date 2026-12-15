// Pointer handling for the viewport (PLAN §3.6): the cursor's ground point, and the router that
// decides whether a press is a camera gesture (from the user's gesture bindings, R4.4) or goes
// to the active tool. Nothing here is bound to a button or modifier; the table decides.
import { OrthographicCamera, Raycaster, Vector2, Vector3, type Camera } from 'three';
import type { GroundPoint } from '../core/command';
import type { Vec3 } from '../model/types';
import type { CameraController } from './camera';
import { snapPoint, type SnapSettings } from './grid';
import type { Tool, ToolPointerEvent } from './tools/types';

/** A left press with a gesture bound to it starts the gesture only after this many pixels. */
export const DRAG_THRESHOLD_PX = 4;

const scratchDir = new Vector3();
const scratchView = new Vector3();
const raycaster = new Raycaster();
const scratchNdc = new Vector2();

/**
 * The ray through normalised device coordinates, for any three.js camera whose matrices are
 * current (D61). A perspective ray starts at the camera; an orthographic ray starts on the near
 * plane under the pointer and runs parallel to the view. `out.dir` has length 1.
 */
export function cameraRay(
  camera: Camera,
  ndcX: number,
  ndcY: number,
  out: { origin: Vec3; dir: Vec3 },
): void {
  raycaster.setFromCamera(scratchNdc.set(ndcX, ndcY), camera);
  const { origin, direction } = raycaster.ray;
  // three puts an orthographic origin in the camera plane. The renderer clips everything in
  // front of the near plane, so the ray starts there too: picking cannot hit what is not drawn.
  const lead = camera instanceof OrthographicCamera ? (camera as OrthographicCamera).near : 0;
  out.origin = {
    x: origin.x + direction.x * lead,
    y: origin.y + direction.y * lead,
    z: origin.z + direction.z * lead,
  };
  out.dir = { x: direction.x, y: direction.y, z: direction.z };
}

/** The ground plane (z = 0) point under normalised device coordinates, or null on a miss. */
export function groundPointAt(camera: Camera, ndcX: number, ndcY: number, z = 0): Vec3 | null {
  // The caller keeps the camera's matrices current.
  const ray = { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
  cameraRay(camera, ndcX, ndcY, ray);
  if (Math.abs(ray.dir.z) < 1e-9) return null;
  const t = (z - ray.origin.z) / ray.dir.z;
  if (!(t > 0) || !Number.isFinite(t)) return null;
  return {
    x: ray.origin.x + ray.dir.x * t,
    y: ray.origin.y + ray.dir.y * t,
    z,
  };
}

/**
 * The point a zoom moves toward: the ground under the cursor if it is in front of the camera
 * and not absurdly far, else the point under the cursor on the plane through the target.
 */
export function zoomAnchor(
  camera: Camera,
  controller: CameraController,
  ndcX: number,
  ndcY: number,
): Vec3 {
  const dist = controller.distance();
  const hit = groundPointAt(camera, ndcX, ndcY);
  if (hit) {
    // Measured from the controller's eye, which is the camera itself in perspective and the
    // point `distance` before the target in orthographic.
    const away = Math.hypot(
      hit.x - controller.position.x,
      hit.y - controller.position.y,
      hit.z - controller.position.z,
    );
    if (away < dist * 50) return hit;
  }
  // Plane through the target, facing the camera.
  const ray = { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
  cameraRay(camera, ndcX, ndcY, ray);
  scratchDir.set(ray.dir.x, ray.dir.y, ray.dir.z);
  controller.direction(scratchView);
  // Distance along the ray from its origin to the plane through the target.
  const denom = scratchDir.dot(scratchView);
  const toTarget =
    (controller.target.x - ray.origin.x) * scratchView.x +
    (controller.target.y - ray.origin.y) * scratchView.y +
    (controller.target.z - ray.origin.z) * scratchView.z;
  const t = denom > 1e-9 ? toTarget / denom : dist;
  return {
    x: ray.origin.x + scratchDir.x * t,
    y: ray.origin.y + scratchDir.y * t,
    z: ray.origin.z + scratchDir.z * t,
  };
}

/** Normalised device coordinates of a viewport position (CSS pixels from the top-left). */
export function viewportNdc(
  x: number,
  y: number,
  size: { width: number; height: number },
): { x: number; y: number } {
  const w = Math.max(1, size.width);
  const h = Math.max(1, size.height);
  return { x: (x / w) * 2 - 1, y: -((y / h) * 2 - 1) };
}

/** What the ground projection reads. Everything is read at call time, so it is never stale. */
export interface GroundSource {
  /** Brings `camera` up to date with the camera controller and viewport size. */
  sync(): void;
  camera: Camera;
  /** Viewport size in CSS pixels. */
  size(): { width: number; height: number };
  settings(): SnapSettings;
}

export type GroundResolver = (x: number, y: number) => GroundPoint | null;

/**
 * The one projection of a viewport position to the snapped ground point. Tool events and the
 * cursor tracker both use it, so they always agree. A miss gives null.
 */
export function createGroundResolver(src: GroundSource): GroundResolver {
  return (x, y) => {
    src.sync();
    const p = viewportNdc(x, y, src.size());
    const hit = groundPointAt(src.camera, p.x, p.y);
    return hit ? snapPoint(hit, src.settings()) : null;
  };
}

/**
 * Tracks the cursor's snapped ground point, for paste at cursor and draw box. It keeps the last
 * in-canvas pointer position and projects it when read, against the camera, viewport size and
 * grid settings of that moment. A pan, zoom or grid change therefore needs no pointer move.
 */
export class PointerTracker {
  private pos: { x: number; y: number } | null = null;
  private resolve: GroundResolver | null = null;

  /** Sets how a viewport position becomes a ground point. Null unbinds. */
  bind(resolve: GroundResolver | null): void {
    this.resolve = resolve;
  }

  /** Records the pointer position, in CSS pixels relative to the canvas. */
  move(x: number, y: number): void {
    this.pos = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  }

  clear(): void {
    this.pos = null;
  }

  /** The last in-canvas pointer position, CSS pixels from the canvas corner, or null. */
  position(): { x: number; y: number } | null {
    return this.pos ? { ...this.pos } : null;
  }

  /** The snapped ground point under the last pointer position now, or null (off canvas, or a miss). */
  current(): GroundPoint | null {
    if (!this.pos || !this.resolve) return null;
    const p = this.resolve(this.pos.x, this.pos.y);
    return p ? { x: p.x, y: p.y } : null;
  }
}

/** The fields of a pointer event the router reads. */
export interface PointerInput {
  pointerId: number;
  button: number;
  /** CSS pixels, relative to the viewport's top-left corner. */
  x: number;
  y: number;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

export interface WheelInput {
  deltaY: number;
  /** 0 pixels, 1 lines, 2 pages. */
  deltaMode: number;
  x: number;
  y: number;
}

export interface ToolEventCounts {
  down: number;
  move: number;
  up: number;
  click: number;
}

export interface RouterDeps {
  controller: CameraController;
  /** The gesture bound to this press ('pan', 'orbit', 'zoom'), or null. Read from the user's prefs. */
  gestureFor(input: PointerInput): string | null;
  /** The orbit pivot, read when an orbit starts (R4.5). */
  pivot(): Vec3;
  /** The point a zoom moves toward, for a press at this viewport position. */
  zoomAnchor(x: number, y: number): Vec3;
  viewportHeight(): number;
  /** The active tool, or undefined. */
  tool(): Tool | undefined;
  /** False while a paste preview shows: tools get no pointer events (§3.10). */
  toolsEnabled(): boolean;
  /** The snapped ground point under a viewport position. */
  ground(x: number, y: number): GroundPoint | null;
  /**
   * While a paste preview shows (tools off): the pointer moved over the canvas, or a plain left
   * press and release without a drag happened (T15b). Both are optional.
   */
  preview?: {
    move(input: PointerInput): void;
    click(input: PointerInput): void;
  };
}

type Active =
  | {
      kind: 'pending';
      id: number;
      gesture: string;
      down: PointerInput;
    }
  | {
      kind: 'gesture';
      id: number;
      button: number;
      gesture: string;
      lastX: number;
      lastY: number;
      pivot: Vec3;
      anchor: Vec3;
    }
  | { kind: 'tool'; id: number; down: PointerInput; moved: boolean; tool: Tool | undefined }
  // A press that began while a paste preview showed: the release is a click if it did not move.
  | { kind: 'preview'; id: number; down: PointerInput; moved: boolean }
  // A tool-owned press cancelled because a preview started (D36 n2): it goes nowhere, until up.
  | { kind: 'dead'; id: number; button: number };

function toolEvent(input: PointerInput, ground: GroundPoint | null): ToolPointerEvent {
  return {
    x: input.x,
    y: input.y,
    ground,
    button: input.button,
    ctrlKey: input.ctrlKey,
    altKey: input.altKey,
    shiftKey: input.shiftKey,
    metaKey: input.metaKey,
  };
}

export class PointerRouter {
  private active: Active | null = null;
  private readonly counts: ToolEventCounts = { down: 0, move: 0, up: 0, click: 0 };

  constructor(private readonly deps: RouterDeps) {}

  /** A copy of the number of events given to the tool so far. */
  toolEventCounts(): ToolEventCounts {
    return { ...this.counts };
  }

  /** True while a press is being tracked. */
  isBusy(): boolean {
    return this.active !== null;
  }

  /** Returns true when the press was claimed (a gesture is pending or running, or a tool has it). */
  pointerDown(input: PointerInput): boolean {
    if (this.active) return false;
    const gesture = this.deps.gestureFor(input);
    if (gesture) {
      if (input.button === 0) {
        // A left gesture waits for movement, so a plain click still reaches the tool (K12).
        this.active = { kind: 'pending', id: input.pointerId, gesture, down: { ...input } };
      } else {
        this.startGesture(input.pointerId, input.button, gesture, input.x, input.y);
      }
      return true;
    }
    const press: Extract<Active, { kind: 'tool' }> = {
      kind: 'tool',
      id: input.pointerId,
      down: { ...input },
      moved: false,
      tool: undefined,
    };
    if (!this.deps.toolsEnabled()) {
      // A paste preview shows: the press goes to the preview, not to a tool (§3.10).
      this.active = { kind: 'preview', id: input.pointerId, down: { ...input }, moved: false };
      return true;
    }
    this.active = press;
    // The tool that gets the down keeps the press: up, click and cancel go to it even if the
    // active tool changes meanwhile (D2).
    press.tool = this.sendDown(input);
    return true;
  }

  pointerMove(input: PointerInput): void {
    const a = this.active;
    if (!a || a.id !== input.pointerId) {
      if (!a) this.sendMove(input);
      return;
    }
    if (a.kind === 'tool' && !this.deps.toolsEnabled()) this.dropOwnedPress();
    const now = this.active as Active;
    if (now.kind === 'pending') {
      if (Math.hypot(input.x - now.down.x, input.y - now.down.y) <= DRAG_THRESHOLD_PX) return;
      this.startGesture(now.id, now.down.button, now.gesture, now.down.x, now.down.y);
      this.pointerMove(input);
    } else if (now.kind === 'gesture') {
      const dx = input.x - now.lastX;
      const dy = input.y - now.lastY;
      now.lastX = input.x;
      now.lastY = input.y;
      this.drive(now, dx, dy);
    } else if (now.kind === 'preview') {
      if (Math.hypot(input.x - now.down.x, input.y - now.down.y) > DRAG_THRESHOLD_PX) {
        now.moved = true;
      }
      this.deps.preview?.move(input);
    } else if (now.kind === 'tool') {
      if (Math.hypot(input.x - now.down.x, input.y - now.down.y) > DRAG_THRESHOLD_PX) {
        now.moved = true;
      }
      // The owner of the press gets its moves, whatever tool is active now (D36 n1).
      this.sendMoveTo(input, now.tool);
    }
    // 'dead': the rest of a cancelled press goes nowhere (D36 n2).
  }

  pointerUp(input: PointerInput): void {
    const a = this.active;
    if (!a || a.id !== input.pointerId || input.button !== this.buttonOf(a)) return;
    if (a.kind === 'tool' && !this.deps.toolsEnabled()) this.dropOwnedPress();
    const now = this.active as Active;
    this.active = null;
    if (now.kind === 'pending') {
      // No drag happened: the whole press goes to the tool as a click. The tool never saw the
      // down while the press was pending, so it is replayed here (down, up, click in order); a
      // plain click on a left-bound gesture therefore still selects (K12).
      const owner = this.sendDown(now.down);
      this.sendUp(input, owner);
      this.sendClick(input, owner);
    } else if (now.kind === 'tool') {
      this.sendUp(input, now.tool);
      if (!now.moved) this.sendClick(input, now.tool);
    } else if (now.kind === 'preview') {
      const plain = !input.ctrlKey && !input.altKey && !input.shiftKey && !input.metaKey;
      if (!now.moved && input.button === 0 && plain) this.deps.preview?.click(input);
    }
  }

  /** The pointer was lost or the window blurred. A running tool press is cancelled, not clicked. */
  cancel(): void {
    const a = this.active;
    this.active = null;
    if (a?.kind === 'tool') a.tool?.cancel?.();
  }

  /**
   * Tools just turned off because a paste preview started (D36 n2). The owner of a running tool
   * press gets exactly one `cancel()` and nothing else from that press (no moves, up or click);
   * the press stays tracked until its release so that it cannot place the paste. Any other
   * active tool is cancelled too, so a half-made draw box does not survive the preview. A
   * camera gesture is not a tool press and keeps running.
   */
  toolsTurnedOff(): void {
    const owner = this.dropOwnedPress();
    const active = this.deps.tool();
    if (active && active !== owner) active.cancel?.();
  }

  /** Cancels the owner of a running tool press and ends its part in the press. */
  private dropOwnedPress(): Tool | undefined {
    const a = this.active;
    if (a?.kind !== 'tool') return undefined;
    this.active = { kind: 'dead', id: a.id, button: a.down.button };
    a.tool?.cancel?.();
    return a.tool;
  }

  /** The wheel always zooms toward the cursor (R4.3). */
  wheel(input: WheelInput): void {
    const unit = input.deltaMode === 1 ? 16 : input.deltaMode === 2 ? 400 : 1;
    const delta = input.deltaY * unit;
    if (!Number.isFinite(delta) || delta === 0) return;
    const capped = Math.max(-300, Math.min(300, delta));
    this.deps.controller.zoomWheel(capped, this.deps.zoomAnchor(input.x, input.y));
  }

  private buttonOf(a: Active): number {
    if (a.kind === 'gesture' || a.kind === 'dead') return a.button;
    return a.down.button;
  }

  private startGesture(id: number, button: number, gesture: string, x: number, y: number): void {
    this.active = {
      kind: 'gesture',
      id,
      button,
      gesture,
      lastX: x,
      lastY: y,
      pivot: gesture === 'orbit' ? this.deps.pivot() : { x: 0, y: 0, z: 0 },
      anchor: gesture === 'zoom' ? this.deps.zoomAnchor(x, y) : { x: 0, y: 0, z: 0 },
    };
  }

  private drive(a: Extract<Active, { kind: 'gesture' }>, dx: number, dy: number): void {
    const c = this.deps.controller;
    if (a.gesture === 'pan') c.pan(dx, dy, this.deps.viewportHeight());
    else if (a.gesture === 'orbit') c.orbit(dx, dy, a.pivot);
    else if (a.gesture === 'zoom') c.zoomDrag(dy, a.anchor);
  }

  private tool(): Tool | undefined {
    return this.deps.toolsEnabled() ? this.deps.tool() : undefined;
  }

  /** Gives the down to the active tool and returns it, the owner of the press. */
  private sendDown(input: PointerInput): Tool | undefined {
    const tool = this.tool();
    if (!tool) return undefined;
    this.counts.down++;
    tool.pointerDown?.(toolEvent(input, this.deps.ground(input.x, input.y)));
    return tool;
  }

  /** A move with no button down goes to the active tool, or to the paste preview. */
  private sendMove(input: PointerInput): void {
    if (!this.deps.toolsEnabled()) {
      this.deps.preview?.move(input);
      return;
    }
    this.sendMoveTo(input, this.tool());
  }

  private sendMoveTo(input: PointerInput, tool: Tool | undefined): void {
    if (!tool) return;
    this.counts.move++;
    tool.pointerMove?.(toolEvent(input, this.deps.ground(input.x, input.y)));
  }

  private sendUp(input: PointerInput, tool: Tool | undefined): void {
    if (!tool) return;
    this.counts.up++;
    tool.pointerUp?.(toolEvent(input, this.deps.ground(input.x, input.y)));
  }

  private sendClick(input: PointerInput, tool: Tool | undefined): void {
    if (!tool) return;
    this.counts.click++;
    tool.click?.(toolEvent(input, this.deps.ground(input.x, input.y)));
  }
}

/** The viewport's cursor tracker. Paste at cursor (T15b) and draw box (T11) read it. */
export const pointerTracker = new PointerTracker();
