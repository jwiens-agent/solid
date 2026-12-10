// Pushes the selected surfaces (PLAN T13, D38). Shared by `surface.push` without arguments and
// by the nudge commands. Only surface items count: rooms in the selection are ignored here.
import type { SelectionItem } from '../../core/state';
import { partnerSet, pushFace } from '../../model/ops';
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
 * update. A partner set (D10) moves at most once per run, in the direction of the first selected
 * surface of that set (D38): a surface whose closure holds anything already moved is skipped.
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
    const set = deriveSurfaces(next);
    if (!set.get(surfaceId(s.roomId, s.face))) continue;
    const closure = partnerSet(set, s.roomId, s.face).map((m) => surfaceId(m.roomId, m.face));
    if (closure.some((id) => done.has(id))) continue;
    for (const id of closure) done.add(id);
    next = pushFace(next, s.roomId, s.face, distance, gridSize);
  }
  return next;
}
