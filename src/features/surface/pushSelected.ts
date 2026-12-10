// Pushes the selected surfaces (PLAN T13, D38). Shared by `surface.push` without arguments and
// by the nudge commands. Only surface items count: rooms in the selection are ignored here.
import type { SelectionItem } from '../../core/state';
import { pushFace } from '../../model/ops';
import { deriveSurfaces, surfaceId } from '../../model/surfaces';
import type { FaceKey, Model } from '../../model/types';

export function selectedSurfaces(
  selection: readonly SelectionItem[],
): { roomId: string; face: FaceKey }[] {
  const out: { roomId: string; face: FaceKey }[] = [];
  for (const i of selection) if (i.kind === 'surface') out.push({ roomId: i.roomId, face: i.face });
  return out;
}

/**
 * Pushes every selected surface by `distance` metres along its own outward normal, as one model
 * update. A surface that is a direct partner of one already pushed is skipped: it moved with
 * it, so pushing it too would undo or double the move.
 */
export function pushSelectedSurfaces(
  model: Model,
  selection: readonly SelectionItem[],
  distance: number,
  gridSize: number,
): Model {
  let next = model;
  const done = new Set<string>();
  for (const s of selectedSurfaces(selection)) {
    const id = surfaceId(s.roomId, s.face);
    const surface = deriveSurfaces(next).get(id);
    if (!surface) continue;
    if (surface.partners.some((p) => done.has(p.surfaceId))) continue;
    done.add(id);
    next = pushFace(next, s.roomId, s.face, distance, gridSize);
  }
  return next;
}
