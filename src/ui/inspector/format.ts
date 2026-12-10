// Inspector text: labels and unit-aware formatting for surface geometry (PLAN T14, R5.13, R6.1).
// Pure functions, so the formats are unit tested in IP and SI (AC 9).
import type { ProjectSettings } from '../../core/state';
import { EPS } from '../../model/geometry';
import type { BoundaryCondition, Partner, Surface } from '../../model/surfaces';
import { formatArea, formatLength, type UnitSystem } from '../../model/units';
import type { FaceKey, SurfaceType, Vec3 } from '../../model/types';

export const unitSystem = (units: ProjectSettings['units']): UnitSystem =>
  units === 'SI' ? 'si' : 'ip';

/** Plan directions: north is +y, east is +x (§3.5). */
export const FACE_LABEL: Record<FaceKey, string> = {
  bottom: 'Bottom',
  top: 'Top',
  north: 'North wall',
  south: 'South wall',
  east: 'East wall',
  west: 'West wall',
};

export const TYPE_LABEL: Record<SurfaceType, string> = {
  floor: 'Floor',
  externalWall: 'External wall',
  internalWall: 'Internal wall',
  ceiling: 'Ceiling',
  roof: 'Roof',
};

const BOUNDARY_LABEL: Record<BoundaryCondition, string> = {
  outdoors: 'Outdoors',
  ground: 'Ground',
  surface: 'Surface (faces another room)',
};

export const boundaryLabel = (b: BoundaryCondition): string => BOUNDARY_LABEL[b];

const NORMAL_LABEL: Record<FaceKey, string> = {
  bottom: '-z, down',
  top: '+z, up',
  north: '+y, north',
  south: '-y, south',
  east: '+x, east',
  west: '-x, west',
};

export const normalLabel = (face: FaceKey): string => NORMAL_LABEL[face];

/** "Room 2 · West wall". */
export const partnerName = (roomName: string, face: FaceKey): string =>
  `${roomName} · ${FACE_LABEL[face]}`;

/** The two non-zero extents of a vertex loop: across then up for walls, x then y for flats. */
export function extents(vertices: readonly Vec3[]): [number, number] {
  const span = (k: 'x' | 'y' | 'z') => {
    const v = vertices.map((p) => p[k]);
    return Math.max(...v) - Math.min(...v);
  };
  const [dx, dy, dz] = [span('x'), span('y'), span('z')];
  if (dz <= EPS) return [dx, dy]; // bottom, top
  return [dx > EPS ? dx : dy, dz]; // walls
}

/** "6' × 10' · 60.00 ft²". */
export function overlapText(p: Partner, system: UnitSystem): string {
  const [a, b] = extents(p.overlap);
  return `${formatLength(a, system)} × ${formatLength(b, system)} · ${formatArea(p.area, system)}`;
}

export const vertexText = (v: Vec3, system: UnitSystem): string =>
  `(${formatLength(v.x, system)}, ${formatLength(v.y, system)}, ${formatLength(v.z, system)})`;

/**
 * True when an overridden type disagrees with the boundary the geometry gives. Internal walls and
 * ceilings face another room; external walls and roofs face outdoors or the ground; a floor is
 * accepted anywhere.
 */
export function typeDisagrees(s: Pick<Surface, 'type' | 'boundary'>): boolean {
  if (!s.type.overridden) return false;
  switch (s.type.effective) {
    case 'internalWall':
    case 'ceiling':
      return s.boundary !== 'surface';
    case 'externalWall':
    case 'roof':
      return s.boundary === 'surface';
    default:
      return false;
  }
}

export const TYPE_NOTE = 'The boundary condition comes from the geometry, not from the type.';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "1 room, 2 surfaces selected" (D38). */
export function selectionCount(rooms: number, surfaces: number): string {
  if (rooms + surfaces === 0) return 'Nothing selected';
  const parts = [];
  if (rooms > 0) parts.push(plural(rooms, 'room'));
  if (surfaces > 0) parts.push(plural(surfaces, 'surface'));
  return `${parts.join(', ')} selected`;
}
