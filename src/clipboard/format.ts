// The versioned clipboard format (PLAN §3.10). A version above 1 is refused; a later version
// of the format gets version 2 and this parser keeps reading version 1.
import { validateRoom } from '../model/project';
import type { Model, Room, Vec3 } from '../model/types';
import type { ClipboardPayload } from './types';

export const CLIPBOARD_FORMAT = 'solid-clipboard';
export const CLIPBOARD_VERSION = 1;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The payload for the given rooms, in model order. Ids that match no room are ignored. */
export function makePayload(model: Model, roomIds: readonly string[]): ClipboardPayload {
  const wanted = new Set(roomIds);
  const rooms: Room[] = model.rooms
    .filter((r) => wanted.has(r.id))
    .map((r) => ({ ...r, typeOverrides: { ...r.typeOverrides } }));
  if (rooms.length === 0) throw new RangeError('There are no rooms to copy');
  return {
    format: CLIPBOARD_FORMAT,
    version: CLIPBOARD_VERSION,
    rooms,
    bounds: boundsOf(rooms),
  };
}

/** The bounding box of rooms (an empty list gives an infinite, inverted box). */
function boundsOf(rooms: readonly Room[]): { min: Vec3; max: Vec3 } {
  const min: Vec3 = { x: Infinity, y: Infinity, z: Infinity };
  const max: Vec3 = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const r of rooms) {
    min.x = Math.min(min.x, r.x);
    min.y = Math.min(min.y, r.y);
    min.z = Math.min(min.z, r.base);
    max.x = Math.max(max.x, r.x + r.width);
    max.y = Math.max(max.y, r.y + r.depth);
    max.z = Math.max(max.z, r.base + r.height);
  }
  return { min, max };
}

export function serializePayload(p: ClipboardPayload): string {
  return JSON.stringify(p);
}

function parseVec(value: unknown, name: string): Vec3 | string {
  if (!isRecord(value)) return `${name} must be an object`;
  for (const k of ['x', 'y', 'z'] as const) {
    const v = value[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) return `${name}.${k} must be a finite number`;
  }
  return { x: value.x as number, y: value.y as number, z: value.z as number };
}

/** Validates a clipboard value (already JSON-parsed). Rooms go through `validateRoom`. */
export function parsePayload(value: unknown): ClipboardPayload | { error: string } {
  if (!isRecord(value) || value.format !== CLIPBOARD_FORMAT) {
    return { error: 'not solid clipboard data (wrong format)' };
  }
  const version = value.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { error: 'the clipboard version must be a whole number from 1' };
  }
  if (version > CLIPBOARD_VERSION) {
    return { error: `made by a newer version of solid (clipboard version ${version})` };
  }
  if (!Array.isArray(value.rooms) || value.rooms.length === 0) {
    return { error: 'the clipboard has no rooms' };
  }
  const rooms: Room[] = [];
  for (const [i, raw] of value.rooms.entries()) {
    const r = validateRoom(raw);
    if (!r.ok) return { error: `room ${i + 1}: ${r.error}` };
    rooms.push(r.room);
  }
  const min = parseVec((value.bounds as Record<string, unknown> | undefined)?.min, 'bounds.min');
  if (typeof min === 'string') return { error: min };
  const max = parseVec((value.bounds as Record<string, unknown> | undefined)?.max, 'bounds.max');
  if (typeof max === 'string') return { error: max };
  // The stored bounds must enclose the rooms and not be inverted. A payload that does not match
  // its rooms (a hand-made or foreign one) is refused, so paste placement can trust the bounds.
  const need = boundsOf(rooms);
  const inverted = min.x > max.x || min.y > max.y || min.z > max.z;
  const enclosed =
    min.x <= need.min.x &&
    min.y <= need.min.y &&
    min.z <= need.min.z &&
    max.x >= need.max.x &&
    max.y >= need.max.y &&
    max.z >= need.max.z;
  if (inverted || !enclosed) return { error: 'the bounds do not match the rooms' };
  return { format: CLIPBOARD_FORMAT, version: 1, rooms, bounds: { min, max } };
}
