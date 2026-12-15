// The canvas click rule (PLAN P2-§3 D52, SPEC P2-R1). A pure function from the current
// selection and the surface under the pointer to the new selection. The "level" of a room is
// derived from the selection, so there is no new state:
//   room    the selection holds a room item for it,
//   surface the selection holds one or more surface items of it (and no room item),
//   none    otherwise.
//
//   level   click                     shift-click
//   none    select room only          add room
//   room    select that surface only  remove room
//   surface select that surface only  add or remove that surface
//
// A click on empty space (hit null) clears; Shift-click on empty space keeps the selection.
import type { SelectionItem } from '../../core/state';
import type { FaceKey } from '../../model/types';

export interface ClickHit {
  roomId: string;
  face: FaceKey;
}

export type ClickLevel = 'none' | 'room' | 'surface';

export function levelOf(selection: readonly SelectionItem[], roomId: string): ClickLevel {
  if (selection.some((i) => i.kind === 'room' && i.roomId === roomId)) return 'room';
  if (selection.some((i) => i.kind === 'surface' && i.roomId === roomId)) return 'surface';
  return 'none';
}

export function clickResult(
  selection: readonly SelectionItem[],
  hit: ClickHit | null,
  shift: boolean,
): SelectionItem[] {
  if (!hit) return shift ? [...selection] : [];
  const { roomId, face } = hit;
  const surface: SelectionItem = { kind: 'surface', roomId, face };
  const room: SelectionItem = { kind: 'room', roomId };
  const level = levelOf(selection, roomId);
  if (!shift) return [level === 'none' ? room : surface];
  if (level === 'none') return [...selection, room];
  if (level === 'room') return selection.filter((i) => !(i.kind === 'room' && i.roomId === roomId));
  const same = (i: SelectionItem) => i.kind === 'surface' && i.roomId === roomId && i.face === face;
  return selection.some(same) ? selection.filter((i) => !same(i)) : [...selection, surface];
}

/** Esc (D53): surfaces step up to their rooms; rooms only (or nothing) clear. */
export function stepUpResult(selection: readonly SelectionItem[]): SelectionItem[] {
  if (!selection.some((i) => i.kind === 'surface')) return [];
  const seen = new Set<string>();
  const out: SelectionItem[] = [];
  for (const i of selection) {
    if (seen.has(i.roomId)) continue;
    seen.add(i.roomId);
    out.push({ kind: 'room', roomId: i.roomId });
  }
  return out;
}
