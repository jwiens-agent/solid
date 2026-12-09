// Rooms and their faces (PLAN §3.5). Pure functions.

import { round6 } from './geometry';
import type { FaceKey, Room, SurfaceType, Vec3 } from './types';

/** Surface order inside a room (§3.13). */
export const FACE_ORDER: readonly FaceKey[] = ['bottom', 'top', 'north', 'south', 'east', 'west'];

export const SURFACE_TYPES: readonly SurfaceType[] = [
  'floor',
  'externalWall',
  'internalWall',
  'ceiling',
  'roof',
];

export function isFaceKey(value: unknown): value is FaceKey {
  return typeof value === 'string' && (FACE_ORDER as readonly string[]).includes(value);
}

export function isSurfaceType(value: unknown): value is SurfaceType {
  return typeof value === 'string' && (SURFACE_TYPES as readonly string[]).includes(value);
}

/** The face that touches this one on a neighbouring room. */
export function oppositeFace(face: FaceKey): FaceKey {
  switch (face) {
    case 'top':
      return 'bottom';
    case 'bottom':
      return 'top';
    case 'north':
      return 'south';
    case 'south':
      return 'north';
    case 'east':
      return 'west';
    case 'west':
      return 'east';
    default:
      throw new RangeError(`Unknown face: ${String(face)}`);
  }
}

export interface RoomInit {
  /** Defaults to crypto.randomUUID(). */
  id?: string;
  name: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  base: number;
  height: number;
  typeOverrides?: Partial<Record<FaceKey, SurfaceType>>;
}

/** Create a room. Numbers are rounded to 1e-6 m. Sizes must be positive and finite. */
export function createRoom(init: RoomInit): Room {
  const num = (name: string, value: number): number => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new RangeError(`Room ${name} must be a finite number`);
    }
    return round6(value);
  };
  const size = (name: string, value: number): number => {
    const r = num(name, value);
    if (r <= 0) throw new RangeError(`Room ${name} must be greater than zero`);
    return r;
  };
  const typeOverrides: Partial<Record<FaceKey, SurfaceType>> = {};
  if (init.typeOverrides) {
    for (const face of FACE_ORDER) {
      if (!Object.hasOwn(init.typeOverrides, face)) continue;
      const t = init.typeOverrides[face];
      if (!isSurfaceType(t)) throw new RangeError(`Invalid type override for ${face}`);
      typeOverrides[face] = t;
    }
  }
  return {
    id: init.id ?? crypto.randomUUID(),
    name: init.name,
    x: num('x', init.x),
    y: num('y', init.y),
    width: size('width', init.width),
    depth: size('depth', init.depth),
    base: num('base', init.base),
    height: size('height', init.height),
    typeOverrides,
  };
}

/** Unit outward normal of a face (a fresh object each call). */
export function faceNormal(face: FaceKey): Vec3 {
  switch (face) {
    case 'east':
      return { x: 1, y: 0, z: 0 };
    case 'west':
      return { x: -1, y: 0, z: 0 };
    case 'north':
      return { x: 0, y: 1, z: 0 };
    case 'south':
      return { x: 0, y: -1, z: 0 };
    case 'top':
      return { x: 0, y: 0, z: 1 };
    case 'bottom':
      return { x: 0, y: 0, z: -1 };
    default:
      throw new RangeError(`Unknown face: ${String(face)}`);
  }
}

export interface FaceBounds {
  /** Plane coordinate: x for east/west, y for north/south, z for top/bottom. */
  plane: number;
  /** First in-plane range: y (east/west) or x (north/south, top/bottom). */
  u: [number, number];
  /** Second in-plane range: z (walls) or y (top/bottom). */
  v: [number, number];
}

/** Plane and in-plane ranges of one face, rounded to 1e-6 (§3.13). */
export function faceBounds(room: Room, face: FaceKey): FaceBounds {
  const x0 = round6(room.x);
  const x1 = round6(room.x + room.width);
  const y0 = round6(room.y);
  const y1 = round6(room.y + room.depth);
  const z0 = round6(room.base);
  const z1 = round6(room.base + room.height);
  switch (face) {
    case 'east':
      return { plane: x1, u: [y0, y1], v: [z0, z1] };
    case 'west':
      return { plane: x0, u: [y0, y1], v: [z0, z1] };
    case 'north':
      return { plane: y1, u: [x0, x1], v: [z0, z1] };
    case 'south':
      return { plane: y0, u: [x0, x1], v: [z0, z1] };
    case 'top':
      return { plane: z1, u: [x0, x1], v: [y0, y1] };
    case 'bottom':
      return { plane: z0, u: [x0, x1], v: [y0, y1] };
    default:
      throw new RangeError(`Unknown face: ${String(face)}`);
  }
}

export interface RoomBounds {
  min: Vec3;
  max: Vec3;
}

export function roomBounds(room: Room): RoomBounds {
  return {
    min: { x: round6(room.x), y: round6(room.y), z: round6(room.base) },
    max: {
      x: round6(room.x + room.width),
      y: round6(room.y + room.depth),
      z: round6(room.base + room.height),
    },
  };
}

/** Bounds of all rooms, or null when there are none. */
export function modelBounds(rooms: readonly Room[]): RoomBounds | null {
  if (rooms.length === 0) return null;
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const r of rooms) {
    const b = roomBounds(r);
    min.x = Math.min(min.x, b.min.x);
    min.y = Math.min(min.y, b.min.y);
    min.z = Math.min(min.z, b.min.z);
    max.x = Math.max(max.x, b.max.x);
    max.y = Math.max(max.y, b.max.y);
    max.z = Math.max(max.z, b.max.z);
  }
  return { min, max };
}

export function roomCenter(room: Room): Vec3 {
  const b = roomBounds(room);
  return {
    x: (b.min.x + b.max.x) / 2,
    y: (b.min.y + b.max.y) / 2,
    z: (b.min.z + b.max.z) / 2,
  };
}
