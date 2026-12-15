// Parts of a partly shared surface (PLAN D64, P2-R4). Display only: derived from the stored
// overlaps (Surface.partners), never stored, never in history or the project file.
//
// API for the hover highlight (T36): each SurfaceParts.parts[i] has `rects`, its rectangles in
// WORLD coordinates (each a 4-vertex loop in the surface's plane, like Surface.vertices). The
// PartsList row for part i carries data-part-index={i}.

import { rectPolygon, round6 } from './geometry';
import { surfaceName } from './names';
import { exposedBoundary } from './surfaces';
import type { BoundaryCondition, Surface, SurfaceSet } from './surfaces';
import type { FaceKey, Room, Vec3 } from './types';

/** An exposed area below this (m²) is not shown (D64). */
export const MIN_EXPOSED_AREA = 1e-6;

export interface PartPartner {
  surfaceId: string;
  roomId: string;
  /** The partner room's name; its id when no rooms list was given. */
  roomName: string;
  face: FaceKey;
  /** The partner surface's generic name (D55), e.g. "Wall 2". */
  surfaceName: string;
}

export interface SurfacePart {
  boundary: BoundaryCondition;
  /** Set on a *Surface* part, absent on the exposed part. */
  partner?: PartPartner;
  /** m². A partner part: Partner.area. The exposed part: surface area − union of the overlaps. */
  area: number;
  /** The part's rectangles in world coordinates (4 vertices each). */
  rects: readonly (readonly Vec3[])[];
}

export interface SurfaceParts {
  /** One per partner (in partner order), then the exposed part when it is shown. */
  parts: readonly SurfacePart[];
  /** Two partner overlaps overlap each other, so the part areas can sum to more than the surface. */
  overlapping: boolean;
}

type Rect = readonly [number, number, number, number]; // u0, u1, v0, v1

/** The in-plane axes of a face, as in faceBounds (u then v), and its plane axis. */
const AXES: Record<FaceKey, readonly ['x' | 'y', 'y' | 'z']> = {
  east: ['y', 'z'],
  west: ['y', 'z'],
  north: ['x', 'z'],
  south: ['x', 'z'],
  top: ['x', 'y'],
  bottom: ['x', 'y'],
};
const PLANE: Record<FaceKey, 'x' | 'y' | 'z'> = {
  east: 'x',
  west: 'x',
  north: 'y',
  south: 'y',
  top: 'z',
  bottom: 'z',
};

function rectOf(face: FaceKey, vertices: readonly Vec3[]): Rect {
  const [au, av] = AXES[face];
  const us = vertices.map((p) => p[au]);
  const vs = vertices.map((p) => p[av]);
  return [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
}

const cuts = (rects: readonly Rect[], lo: number, hi: number, k: 0 | 2): number[] => {
  const all = [lo, hi];
  for (const r of rects) all.push(r[k], r[k === 0 ? 1 : 3]);
  return [...new Set(all.map(round6))].sort((a, b) => a - b);
};

/**
 * Coordinate compression (D64): the cells of the grid cut by every rect edge, over `bounds`. Returns
 * the area covered by the union and the uncovered cells, merged along u within each v-row.
 */
function uncovered(bounds: Rect, rects: readonly Rect[]): { cells: Rect[]; covered: number } {
  const us = cuts(rects, bounds[0], bounds[1], 0);
  const vs = cuts(rects, bounds[2], bounds[3], 2);
  const cells: Rect[] = [];
  let covered = 0;
  for (let j = 0; j + 1 < vs.length; j++) {
    const [v0, v1] = [vs[j]!, vs[j + 1]!];
    let run: number | null = null; // u where the current uncovered run began
    for (let i = 0; i + 1 < us.length; i++) {
      const [u0, u1] = [us[i]!, us[i + 1]!];
      const mu = (u0 + u1) / 2;
      const mv = (v0 + v1) / 2;
      const hit = rects.some((r) => mu > r[0] && mu < r[1] && mv > r[2] && mv < r[3]);
      if (hit) {
        covered += (u1 - u0) * (v1 - v0);
        if (run !== null) cells.push([run, u0, v0, v1]);
        run = null;
      } else if (run === null) {
        run = u0;
      }
    }
    if (run !== null) cells.push([run, us[us.length - 1]!, v0, v1]);
  }
  return { cells, covered };
}

/**
 * Smallest intersection extent (m) that counts as a real overlap in `crosses`. The stored rects
 * are rounded to 1e-6 m, so touching or corner-only partners intersect by exactly 0 and real
 * overlaps are at least 1e-6; this only guards against float noise. Not the Phase 1 EPS.
 */
const OVERLAP_MIN = 1e-9;

/** True when two rects intersect with positive area (an extent above OVERLAP_MIN in both axes). */
function crosses(a: Rect, b: Rect): boolean {
  return (
    Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > OVERLAP_MIN &&
    Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > OVERLAP_MIN
  );
}

/**
 * The parts of `surface`: one per partner and the exposed remainder (D64). A lone or fully shared
 * surface has one part. `rooms` only supplies partner room names (the id is used without it).
 */
export function surfaceParts(
  surface: Surface,
  set: SurfaceSet,
  rooms?: readonly Pick<Room, 'id' | 'name'>[],
): SurfaceParts {
  const { face } = surface;
  const plane = surface.vertices[0]![PLANE[face]];
  // exposedBoundary only reads `base`, and a floor's plane is its base.
  const exposed = exposedBoundary({ base: face === 'bottom' ? plane : 1 }, face);
  const world = (r: Rect): Vec3[] => rectPolygon(face, plane, [r[0], r[1]], [r[2], r[3]]);

  if (surface.partners.length === 0) {
    return {
      parts: [{ boundary: exposed, area: surface.area, rects: [surface.vertices] }],
      overlapping: false,
    };
  }

  const partnerRects = surface.partners.map((p) => rectOf(face, p.overlap));
  const parts: SurfacePart[] = surface.partners.map((p) => ({
    boundary: 'surface',
    partner: {
      surfaceId: p.surfaceId,
      roomId: p.roomId,
      roomName: rooms?.find((r) => r.id === p.roomId)?.name ?? p.roomId,
      face: p.face,
      surfaceName: surfaceName(null, p.face, set.get(p.surfaceId)?.type.effective ?? 'roof'),
    },
    area: p.area,
    rects: [p.overlap],
  }));

  const overlapping = partnerRects.some((a, i) =>
    partnerRects.slice(i + 1).some((b) => crosses(a, b)),
  );

  const { cells, covered } = uncovered(rectOf(face, surface.vertices), partnerRects);
  const exposedArea = Math.max(0, round6(surface.area - round6(covered)));
  if (exposedArea >= MIN_EXPOSED_AREA) {
    parts.push({ boundary: exposed, area: exposedArea, rects: cells.map(world) });
  }
  return { parts, overlapping };
}
