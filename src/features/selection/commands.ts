// Selection commands (PLAN T12, R5.5). Selection is not an undo step; only the model is.
import { pickUnderCursor } from '../../canvas/picking';
import type { CommandContext } from '../../core/command';
import { registry } from '../../core/registry';
import type { SelectionItem } from '../../core/state';
import { isFaceKey } from '../../model/room';
import { clickResult, stepUpResult } from './clickRule';
import type { FaceKey } from '../../model/types';

export interface SelectSurfaceArgs {
  roomId: string;
  face: FaceKey;
  /** Shift-click: add the surface, or remove it if it is selected already. */
  toggle: boolean;
}

function parseSelectSurface(raw: unknown): SelectSurfaceArgs {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('selection.selectSurface needs { roomId, face, toggle }');
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.roomId !== 'string' || o.roomId === '') throw new Error('roomId must be a string');
  if (!isFaceKey(o.face))
    throw new Error('face must be one of bottom, top, north, south, east, west');
  if (o.toggle !== undefined && typeof o.toggle !== 'boolean') {
    throw new Error('toggle must be true or false');
  }
  return { roomId: o.roomId, face: o.face, toggle: o.toggle === true };
}

const hasRoom = (ctx: CommandContext, roomId: string) =>
  ctx.state.project.model.rooms.some((r) => r.id === roomId);

const isSame = (a: SelectionItem, roomId: string, face: FaceKey) =>
  a.kind === 'surface' && a.roomId === roomId && a.face === face;

registry.register<SelectSurfaceArgs>({
  id: 'selection.selectSurface',
  name: 'Select surface',
  description:
    'Select a surface. { roomId, face, toggle } picks it; with toggle it is added to the selection or removed from it. Without arguments, selects the surface under the cursor.',
  category: 'Selection',
  parseArgs: parseSelectSurface,
  isEnabled: (ctx, args) => (args ? hasRoom(ctx, args.roomId) : pickUnderCursor() !== null),
  run: (ctx, args) => {
    const target =
      args ??
      (() => {
        const hit = pickUnderCursor();
        return hit ? { roomId: hit.roomId, face: hit.face, toggle: false } : null;
      })();
    if (!target || !hasRoom(ctx, target.roomId)) return;
    const { roomId, face, toggle } = target;
    const current = ctx.state.selection;
    if (!toggle) {
      ctx.setSelection([{ kind: 'surface', roomId, face }]);
    } else if (current.some((i) => isSame(i, roomId, face))) {
      ctx.setSelection(current.filter((i) => !isSame(i, roomId, face)));
    } else {
      ctx.setSelection([...current, { kind: 'surface', roomId, face }]);
    }
  },
});

export interface PickArgs {
  roomId: string;
  face: FaceKey;
  /** Shift-click (D52). */
  shift: boolean;
}

function parsePick(raw: unknown): PickArgs {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('selection.pick needs { roomId, face, shift }');
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.roomId !== 'string' || o.roomId === '') throw new Error('roomId must be a string');
  if (!isFaceKey(o.face))
    throw new Error('face must be one of bottom, top, north, south, east, west');
  if (o.shift !== undefined && typeof o.shift !== 'boolean') {
    throw new Error('shift must be true or false');
  }
  return { roomId: o.roomId, face: o.face, shift: o.shift === true };
}

registry.register<PickArgs>({
  id: 'selection.pick',
  name: 'Pick on canvas',
  description:
    'The canvas click (P2-R1): { roomId, face, shift }. An unselected room is selected as a whole; a surface of a selected room is selected alone; with shift a room or a surface is added or removed. Selection only, no undo step.',
  category: 'Selection',
  parseArgs: parsePick,
  isEnabled: (ctx, args) => (args ? hasRoom(ctx, args.roomId) : false),
  run: (ctx, args) => {
    if (!args || !hasRoom(ctx, args.roomId)) return;
    ctx.setSelection(
      clickResult(ctx.state.selection, { roomId: args.roomId, face: args.face }, args.shift),
    );
  },
});

registry.register({
  id: 'selection.stepUp',
  name: 'Step selection up',
  description:
    'Esc: with surfaces selected, select their rooms; with only rooms selected, clear the selection.',
  category: 'Selection',
  defaultKeys: ['Escape'],
  isEnabled: () => true,
  run: (ctx) => {
    if (ctx.state.selection.length > 0) ctx.setSelection(stepUpResult(ctx.state.selection));
  },
});

registry.register({
  id: 'selection.selectRoom',
  name: 'Select room',
  description: 'Select the whole room of every selected surface.',
  category: 'Selection',
  defaultKeys: ['s r'],
  isEnabled: (ctx) => ctx.state.selection.length > 0,
  run: (ctx) => {
    const ids = new Set(ctx.state.selection.map((i) => i.roomId));
    const rooms = ctx.state.project.model.rooms.filter((r) => ids.has(r.id));
    ctx.setSelection(rooms.map((r) => ({ kind: 'room', roomId: r.id })));
  },
});

registry.register({
  id: 'selection.selectAll',
  name: 'Select all',
  description: 'Select every room.',
  category: 'Selection',
  defaultKeys: ['Ctrl+A'],
  isEnabled: (ctx) => ctx.state.project.model.rooms.length > 0,
  run: (ctx) => {
    ctx.setSelection(ctx.state.project.model.rooms.map((r) => ({ kind: 'room', roomId: r.id })));
  },
});

registry.register({
  id: 'selection.clear',
  name: 'Clear selection',
  description: 'Deselect everything. No default key: Esc steps up (selection.stepUp, D53).',
  category: 'Selection',
  isEnabled: () => true,
  run: (ctx) => {
    if (ctx.state.selection.length > 0) ctx.setSelection([]);
  },
});
