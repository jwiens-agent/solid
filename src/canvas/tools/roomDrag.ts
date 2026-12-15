// The room drag (PLAN P2 T34, P2-R2, D57, D59, D60). The select tool hands a press over to it when
// the nearest hit is a surface of a room at room level (the selection holds the room itself).
// Past the 4 px threshold in a straight-on view the drag plane goes through the pressed point,
// perpendicular to the view axis; each move intersects the pointer ray with it. The raw delta
// has no view-axis part. With snapping on, `snapGroupDelta` (D57) turns it into one grid delta
// for all moved rooms, so their layout and shared walls stay. The preview is a model that never
// enters the store; release runs one `room.move`. Esc abandons the drag with no undo step. In any
// other view nothing moves and the status bar explains once per drag.
import { registry } from '../../core/registry';
import { getState } from '../../core/store';
import { applyRoomMove } from '../../features/room/commands';
import { snapGroupDelta, type RoomAxis } from '../../model/gridSnap';
import type { Model, Room, Vec3 } from '../../model/types';
import { registerProbe } from '../../testing/probes';
import { rayAt, type PickHit } from '../picking';
import { DRAG_THRESHOLD_PX } from '../pointer';
import { currentStraightOnAxis, type ViewAxis } from '../straightOn';
import type { ToolPointerEvent } from './types';

interface RoomDrag {
  /** The room-level selected rooms that move together. */
  roomIds: string[];
  down: { x: number; y: number };
  /** Set once the pointer has moved past the threshold. */
  active: boolean;
  /** The view axis once active: null when the view is not straight-on (nothing moves). */
  axis: ViewAxis | null;
  /** The pressed point on the surface: the drag plane goes through it. */
  start: Vec3;
  /** The move now, metres. */
  delta: { dx: number; dy: number; dz: number };
  preview: Model | null;
}

let drag: RoomDrag | null = null;
/** How many times the not-straight-on message has been shown (read by the probe). */
let notices = 0;
const listeners = new Set<() => void>();

function notify(): void {
  for (const l of [...listeners]) l();
}

export function subscribeRoomDrag(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The live room drag preview (a model that is not in the store), or null. */
export function getRoomDragPreview(): {
  roomIds: string[];
  delta: { dx: number; dy: number; dz: number };
  model: Model;
} | null {
  if (!drag || !drag.active || !drag.axis || !drag.preview) return null;
  return { roomIds: drag.roomIds, delta: { ...drag.delta }, model: drag.preview };
}

/** True while a room drag is moving rooms: Esc then belongs to the drag. */
export function isRoomDragActive(): boolean {
  return drag?.active === true && drag.axis !== null;
}

/** The rooms a press on `roomId` would move: all room-level selected rooms, if it is one. */
export function roomLevelIds(roomId: string): string[] | null {
  const ids = getState()
    .selection.filter((i) => i.kind === 'room')
    .map((i) => i.roomId);
  return ids.includes(roomId) ? ids : null;
}

registerProbe('roomDrag', () =>
  drag
    ? {
        active: drag.active,
        moving: isRoomDragActive(),
        axis: drag.axis,
        roomIds: [...drag.roomIds],
        notices,
        ...drag.delta,
      }
    : { active: false, moving: false, axis: null, roomIds: [], notices },
);

let stopKeys: (() => void) | null = null;

function end(): void {
  const was = drag;
  drag = null;
  stopKeys?.();
  stopKeys = null;
  if (was?.active) notify();
}

/** Esc during a moving drag, in the capture phase: the rooms are restored and Esc goes no further. */
function listenForEsc(): void {
  if (stopKeys || typeof window === 'undefined') return;
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !isRoomDragActive()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    end();
  };
  window.addEventListener('keydown', onKey, true);
  stopKeys = () => window.removeEventListener('keydown', onKey, true);
}

/**
 * A press on a surface hit. Starts a possible room drag and returns true when the hit's room is
 * at room level; otherwise returns false and the select tool goes on as in Phase 1.
 */
export function pressRoomDrag(e: ToolPointerEvent, hit: PickHit): boolean {
  end();
  const roomIds = roomLevelIds(hit.roomId);
  if (!roomIds) return false;
  const ray = rayAt(e.x, e.y);
  if (!ray) return false;
  drag = {
    roomIds,
    down: { x: e.x, y: e.y },
    active: false,
    axis: null,
    start: {
      x: ray.origin.x + ray.dir.x * hit.t,
      y: ray.origin.y + ray.dir.y * hit.t,
      z: ray.origin.z + ray.dir.z * hit.t,
    },
    delta: { dx: 0, dy: 0, dz: 0 },
    preview: null,
  };
  return true;
}

const AXES = ['x', 'y', 'z'] as const;
const DELTA_KEY = { x: 'dx', y: 'dy', z: 'dz' } as const;

function update(d: RoomDrag, x: number, y: number): void {
  const axis = d.axis;
  if (!axis) return;
  const ray = rayAt(x, y);
  if (!ray || Math.abs(ray.dir[axis]) < 1e-9) return;
  const t = (d.start[axis] - ray.origin[axis]) / ray.dir[axis];
  if (!Number.isFinite(t)) return;
  const { model, settings } = getState().project;
  const moved: Room[] = model.rooms.filter((r) => d.roomIds.includes(r.id));
  if (moved.length === 0) return;
  const delta = { dx: 0, dy: 0, dz: 0 };
  try {
    for (const a of AXES) {
      if (a === axis) continue; // the view-axis part is zero
      const raw = ray.origin[a] + ray.dir[a] * t - d.start[a];
      delta[DELTA_KEY[a]] = snapGroupDelta(
        moved,
        a as RoomAxis,
        raw,
        settings.gridSize,
        settings.snap,
      );
    }
    d.preview = applyRoomMove(model, d.roomIds, delta);
  } catch {
    return;
  }
  d.delta = delta;
  notify();
}

export function moveRoomDrag(e: ToolPointerEvent): void {
  const d = drag;
  if (!d) return;
  if (!d.active) {
    if (Math.hypot(e.x - d.down.x, e.y - d.down.y) <= DRAG_THRESHOLD_PX) return;
    d.active = true;
    d.axis = currentStraightOnAxis();
    if (d.axis) listenForEsc();
    else {
      notices += 1;
      registry.run('room.dragNotice', undefined, 'mouse');
    }
  }
  update(d, e.x, e.y);
}

export function releaseRoomDrag(e: ToolPointerEvent): void {
  const d = drag;
  if (!d) return;
  if (d.active) update(d, e.x, e.y);
  const { roomIds, delta, active, axis } = d;
  end();
  if (active && axis && (delta.dx !== 0 || delta.dy !== 0 || delta.dz !== 0)) {
    registry.run('room.move', { roomIds, ...delta }, 'mouse');
  }
}

export function cancelRoomDrag(): void {
  end();
}

/** True while a press is held for a possible room drag (before or after the threshold). */
export function hasRoomPress(): boolean {
  return drag !== null;
}
