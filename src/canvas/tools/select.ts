// The select tool (PLAN §3.6, R5.6, P2-R1). A click runs `selection.pick`: an unselected room is
// selected as a whole, a surface of a selected room alone (D52). A click on empty space clears (Shift-click on empty space keeps the selection,
// P1). Dragging a surface that is itself selected pushes it along its normal: the pointer ray is
// projected onto the face's normal line, the live preview is a model computed with `pushFace`
// that never enters the store, and release runs one `surface.push`. Esc abandons the drag and
// adds no step. The PointerRouter hands this tool the whole press (D36), so a tool change in
// mid-press cannot split it.
import { registry } from '../../core/registry';
import { getState } from '../../core/store';
import { pushFace, snapPushDistance } from '../../model/ops';
import { deriveSurfaces, surfaceId } from '../../model/surfaces';
import type { FaceKey, Model, Vec3 } from '../../model/types';
import { pickAt, rayAt, type PickRay } from '../picking';
import { DRAG_THRESHOLD_PX } from '../pointer';
import {
  cancelRoomDrag,
  getRoomDragPreview,
  hasRoomPress,
  isRoomDragActive,
  moveRoomDrag,
  pressRoomDrag,
  releaseRoomDrag,
  subscribeRoomDrag,
} from './roomDrag';
import { registerTool, type Tool, type ToolPointerEvent } from './types';

interface Drag {
  roomId: string;
  face: FaceKey;
  down: { x: number; y: number };
  /** Set when the pointer has moved past the threshold. */
  active: boolean;
  /** A point on the face and its outward normal: the line the pointer ray is projected onto. */
  centre: Vec3;
  normal: Vec3;
  /** Parameter on the normal line under the press, so the face does not jump when the drag starts. */
  s0: number;
  /** The snapped (or raw) distance now, metres along the outward normal. */
  distance: number;
  preview: Model | null;
}

let drag: Drag | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const l of [...listeners]) l();
}

export function subscribeDrag(listener: () => void): () => void {
  listeners.add(listener);
  // The room drag (T34) shows its preview through the same path as the surface drag.
  const stopRoom = subscribeRoomDrag(listener);
  return () => {
    listeners.delete(listener);
    stopRoom();
  };
}

/** The live drag, or null. `model` is the preview model (not in the store). */
export function getDragPreview(): {
  roomId: string;
  face: FaceKey;
  distance: number;
  model: Model;
} | null {
  const room = getRoomDragPreview();
  if (room) return { roomId: room.roomIds[0]!, face: 'top', distance: 0, model: room.model };
  if (!drag || !drag.active || !drag.preview) return null;
  return { roomId: drag.roomId, face: drag.face, distance: drag.distance, model: drag.preview };
}

/** True while a surface drag is past the click threshold: Esc then belongs to the drag. */
export function isSelectDragActive(): boolean {
  return drag?.active === true || isRoomDragActive();
}

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;

/**
 * The parameter s of the point on the line `centre + s * normal` that is closest to the ray
 * (closest point between two lines). Null when the ray is parallel to the line.
 */
export function projectOnNormalLine(centre: Vec3, normal: Vec3, ray: PickRay): number | null {
  const w = {
    x: centre.x - ray.origin.x,
    y: centre.y - ray.origin.y,
    z: centre.z - ray.origin.z,
  };
  const a = dot(normal, normal);
  const b = dot(normal, ray.dir);
  const c = dot(ray.dir, ray.dir);
  const d = dot(normal, w);
  const e = dot(ray.dir, w);
  const denom = a * c - b * b;
  if (!(Math.abs(denom) > 1e-12 * a * c)) return null;
  const s = (b * e - c * d) / denom;
  return Number.isFinite(s) ? s : null;
}

function isSelectedSurface(roomId: string, face: FaceKey): boolean {
  return getState().selection.some(
    (i) => i.kind === 'surface' && i.roomId === roomId && i.face === face,
  );
}

let stopKeys: (() => void) | null = null;

function endDrag(): void {
  const was = drag;
  drag = null;
  stopKeys?.();
  stopKeys = null;
  if (was?.active) notify();
}

/** Esc during a drag, in the capture phase: the drag is cancelled and Esc goes no further. */
function listenForEsc(): void {
  if (stopKeys || typeof window === 'undefined') return;
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !drag?.active) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    endDrag();
  };
  window.addEventListener('keydown', onKey, true);
  stopKeys = () => window.removeEventListener('keydown', onKey, true);
}

function update(d: Drag, x: number, y: number): void {
  const ray = rayAt(x, y);
  if (!ray) return;
  const s = projectOnNormalLine(d.centre, d.normal, ray);
  if (s === null) return;
  const { model, settings } = getState().project;
  let distance: number;
  let preview: Model;
  try {
    distance = snapPushDistance(
      model,
      d.roomId,
      d.face,
      s - d.s0,
      settings.gridSize,
      settings.snap,
    );
    preview = pushFace(model, d.roomId, d.face, distance, settings.gridSize);
  } catch {
    return;
  }
  d.distance = distance;
  d.preview = preview;
  notify();
}

export const selectTool: Tool = {
  id: 'select',
  pointerDown(e: ToolPointerEvent) {
    endDrag();
    cancelRoomDrag();
    if (e.button !== 0) return;
    // A press on a surface of a room at room level may become a room drag (D60, T34).
    const roomHit = pickAt(e.x, e.y);
    if (roomHit && pressRoomDrag(e, roomHit)) return;
    // A drag starts only on a surface that is itself in the selection (D38). A face of a
    // selected room does not count; the press is then a plain click.
    const hit = pickAt(e.x, e.y);
    if (!hit || !isSelectedSurface(hit.roomId, hit.face)) return;
    const surface = deriveSurfaces(getState().project.model).get(surfaceId(hit.roomId, hit.face));
    const ray = rayAt(e.x, e.y);
    if (!surface || !ray) return;
    const n = surface.vertices.length;
    const centre = { x: 0, y: 0, z: 0 };
    for (const v of surface.vertices) {
      centre.x += v.x / n;
      centre.y += v.y / n;
      centre.z += v.z / n;
    }
    const s0 = projectOnNormalLine(centre, surface.normal, ray);
    if (s0 === null) return;
    drag = {
      roomId: hit.roomId,
      face: hit.face,
      down: { x: e.x, y: e.y },
      active: false,
      centre,
      normal: surface.normal,
      s0,
      distance: 0,
      preview: null,
    };
  },
  pointerMove(e: ToolPointerEvent) {
    if (hasRoomPress()) {
      moveRoomDrag(e);
      return;
    }
    const d = drag;
    if (!d) return;
    if (!d.active) {
      if (Math.hypot(e.x - d.down.x, e.y - d.down.y) <= DRAG_THRESHOLD_PX) return;
      d.active = true;
      listenForEsc();
    }
    update(d, e.x, e.y);
  },
  pointerUp(e: ToolPointerEvent) {
    if (hasRoomPress()) {
      releaseRoomDrag(e);
      return;
    }
    const d = drag;
    if (!d) return;
    if (d.active) update(d, e.x, e.y);
    const { roomId, face, distance, active } = d;
    endDrag();
    if (active && distance !== 0) {
      registry.run('surface.push', { roomId, face, distance }, 'mouse');
    }
  },
  click(e: ToolPointerEvent) {
    if (e.button !== 0) return;
    const hit = pickAt(e.x, e.y);
    if (hit) {
      registry.run(
        'selection.pick',
        { roomId: hit.roomId, face: hit.face, shift: e.shiftKey },
        'mouse',
      );
    } else if (!e.shiftKey) {
      registry.run('selection.clear', undefined, 'mouse');
    }
  },
  cancel() {
    endDrag();
    cancelRoomDrag();
  },
};

registerTool(selectTool);
