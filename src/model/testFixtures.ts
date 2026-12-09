// Test-only helpers: box() and the §3.13 fixtures (SI, 1 m grid). Not used by the app.

import { createRoom } from './room';
import type { FaceKey, Model, Room, SurfaceType } from './types';

let counter = 0;

/** A room as in §3.13: box(x, y, width, depth, base = 0, height = 3). Deep-frozen. */
export function box(
  x: number,
  y: number,
  width: number,
  depth: number,
  base = 0,
  height = 3,
  id?: string,
  typeOverrides?: Partial<Record<FaceKey, SurfaceType>>,
): Room {
  counter += 1;
  const roomId = id ?? `box${counter}`;
  return deepFreeze(
    createRoom({ id: roomId, name: roomId, x, y, width, depth, base, height, typeOverrides }),
  );
}

/** A model with the given rooms, north angle 0 and an empty site. Deep-frozen. */
export function modelOf(...rooms: Room[]): Model {
  return deepFreeze({
    rooms,
    northAngle: 0,
    site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
  });
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

const A = (): Room => box(0, 0, 4, 3, 0, 3, 'A');

/** The §3.13 fixtures. Each is a function so a test gets a fresh model. */
export const fixtures = {
  S1: (): Model => modelOf(A()),
  F1: (): Model => modelOf(A(), box(4, 0, 4, 3, 0, 3, 'B')),
  P1: (): Model => modelOf(A(), box(4, 1, 4, 4, 0, 3, 'B')),
  P2: (): Model => modelOf(A(), box(4, 0, 4, 3, 1, 3, 'B')),
  C1: (): Model => modelOf(A(), box(4, 3, 4, 3, 0, 3, 'B')),
  C2a: (): Model => modelOf(A(), box(4, 2.9996, 4, 3, 0, 3, 'B')),
  C2b: (): Model => modelOf(A(), box(4, 2.999, 4, 3, 0, 3, 'B')),
  C3gap: (): Model => modelOf(A(), box(4.01, 0, 4, 3, 0, 3, 'B')),
  C3inside: (): Model => modelOf(A(), box(2, 0, 2, 3, 0, 3, 'B')),
  R3: (): Model =>
    modelOf(box(0, 0, 4, 3, 0, 3, 'A'), box(4, 0, 4, 3, 0, 3, 'B'), box(8, 0, 4, 3, 0, 3, 'C')),
  T2: (): Model =>
    modelOf(box(0, 0, 4, 6, 0, 3, 'L'), box(4, 0, 4, 3, 0, 3, 'R1'), box(4, 3, 4, 3, 0, 3, 'R2')),
  ST1: (): Model => modelOf(A(), box(0, 0, 4, 3, 3, 3, 'U')),
  ST2: (): Model => modelOf(A(), box(2, 1, 4, 4, 3, 3, 'U')),
  ST3: (): Model => modelOf(A(), box(4, 0, 4, 3, 0, 3, 'B'), box(0, 0, 8, 3, 3, 3, 'U')),
  ST4gap: (): Model => modelOf(A(), box(0, 0, 4, 3, 3.01, 3, 'U')),
  ST4raised: (): Model => modelOf(box(0, 0, 4, 3, 2, 3, 'A')),
  ST4below: (): Model => modelOf(box(0, 0, 4, 3, -3, 3, 'A')),
} as const;
