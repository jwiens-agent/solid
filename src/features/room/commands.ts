import { registry } from '../../core/registry';
import type { CommandContext } from '../../core/command';
import { addRoom, moveRooms, setRoomProps, type RoomProps } from '../../model/ops';
import type { Model, Room } from '../../model/types';

export interface DrawBoxArgs {
  x: number;
  y: number;
  width: number;
  depth: number;
  base: number;
  height: number;
}

const KEYS = ['x', 'y', 'width', 'depth', 'base', 'height'] as const;

function parseDrawBox(raw: unknown): DrawBoxArgs {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('room.drawBox needs { x, y, width, depth, base, height }');
  }
  const out: Record<string, number> = {};
  for (const k of KEYS) {
    const v = Object.hasOwn(raw, k) ? (raw as Record<string, unknown>)[k] : undefined;
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${k} must be a number`);
    out[k] = v;
  }
  for (const k of ['width', 'depth', 'height'] as const) {
    if (!(out[k]! > 0)) throw new Error(`${k} must be above zero`);
  }
  return out as unknown as DrawBoxArgs;
}

/** "Room 1", "Room 2", ...: one above the highest number in use. */
function nextName(rooms: readonly Room[]): string {
  let max = 0;
  for (const r of rooms) {
    const m = /^Room (\d+)$/.exec(r.name);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `Room ${max + 1}`;
}

registry.register<DrawBoxArgs>({
  id: 'room.drawBox',
  name: 'Draw box',
  description:
    'Draw a box room. Without arguments, activates the draw box tool. With { x, y, width, depth, base, height } in metres, adds the room as one undo step.',
  category: 'Room',
  parseArgs: parseDrawBox,
  isEnabled: () => true,
  run: (ctx, args) => {
    if (args === undefined) {
      ctx.setTool('drawBox');
      return;
    }
    ctx.transact('Draw box', (m) => addRoom(m, { name: nextName(m.rooms), ...args }));
    ctx.setTool('select');
  },
  defaultKeys: ['b'],
  toolbar: { group: 'tool', order: 20 },
});

// ---------------------------------------------------------------- Inspector (PLAN T14)
// Property commands. With arguments they edit the named room (one undo step; metres). Without,
// they focus the Inspector field, which is available when exactly one item is selected.

/** The room the Inspector shows: the one selected item's room, else null. */
export function inspectedRoomId(ctx: CommandContext): string | null {
  const sel = ctx.state.selection;
  return sel.length === 1 ? sel[0]!.roomId : null;
}

const hasRoom = (ctx: CommandContext, id: string) =>
  ctx.state.project.model.rooms.some((r) => r.id === id);

function record(raw: unknown, name: string, shape: string): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`${name} needs ${shape}`);
  }
  return raw as Record<string, unknown>;
}

function roomIdOf(o: Record<string, unknown>): string {
  if (typeof o.roomId !== 'string' || o.roomId === '') throw new Error('roomId must be a string');
  return o.roomId;
}

function metres(o: Record<string, unknown>, key: string, positive: boolean): number {
  const v = Object.hasOwn(o, key) ? o[key] : undefined;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${key} must be a number`);
  if (positive && !(v > 0)) throw new Error(`${key} must be above zero`);
  return v;
}

interface RoomArgs {
  roomId: string;
}

function registerProp<A extends RoomArgs>(spec: {
  id: string;
  name: string;
  field: string;
  what: string;
  shape: string;
  parse(o: Record<string, unknown>): Omit<A, 'roomId'>;
  props(a: A): RoomProps;
  label: string;
}): void {
  registry.register<A>({
    id: spec.id,
    name: spec.name,
    description: `Set a room's ${spec.what}. ${spec.shape} (lengths in metres) edits that room as one undo step; a size is never cut below the grid step (or its current size, if smaller). Without arguments, focuses the Inspector field for the selected room.`,
    category: 'Room',
    parseArgs: (raw) => {
      const o = record(raw, spec.id, spec.shape);
      return { roomId: roomIdOf(o), ...spec.parse(o) } as A;
    },
    isEnabled: (ctx, args) => (args ? hasRoom(ctx, args.roomId) : inspectedRoomId(ctx) !== null),
    run: (ctx, args) => {
      if (args === undefined) {
        ctx.ui.focusField(spec.field);
        return;
      }
      const grid = ctx.state.project.settings.gridSize;
      ctx.transact(spec.label, (m) => setRoomProps(m, args.roomId, spec.props(args), grid));
    },
  });
}

registerProp<RoomArgs & { name: string }>({
  id: 'room.setName',
  name: 'Set room name',
  field: 'room.name',
  what: 'name',
  shape: '{ roomId, name }',
  label: 'Set room name',
  parse: (o) => {
    if (typeof o.name !== 'string' || o.name.trim() === '') {
      throw new Error('name must be text that is not empty');
    }
    return { name: o.name };
  },
  props: (a) => ({ name: a.name }),
});

registerProp<RoomArgs & { base: number }>({
  id: 'room.setBaseElevation',
  name: 'Set base elevation',
  field: 'room.base',
  what: 'base elevation',
  shape: '{ roomId, base }',
  label: 'Set base elevation',
  parse: (o) => ({ base: metres(o, 'base', false) }),
  props: (a) => ({ base: a.base }),
});

registerProp<RoomArgs & { height: number }>({
  id: 'room.setHeight',
  name: 'Set room height',
  field: 'room.height',
  what: 'height',
  shape: '{ roomId, height }',
  label: 'Set room height',
  parse: (o) => ({ height: metres(o, 'height', true) }),
  props: (a) => ({ height: a.height }),
});

registerProp<RoomArgs & { width?: number; depth?: number }>({
  id: 'room.setSize',
  name: 'Set room size',
  field: 'room.width',
  what: 'width and depth',
  shape: '{ roomId, width?, depth? } (at least one)',
  label: 'Set room size',
  parse: (o) => {
    const out: { width?: number; depth?: number } = {};
    if (o.width !== undefined) out.width = metres(o, 'width', true);
    if (o.depth !== undefined) out.depth = metres(o, 'depth', true);
    if (out.width === undefined && out.depth === undefined) {
      throw new Error('room.setSize needs a width or a depth');
    }
    return out;
  },
  props: (a) => ({
    ...(a.width !== undefined ? { width: a.width } : {}),
    ...(a.depth !== undefined ? { depth: a.depth } : {}),
  }),
});

// ---------------------------------------------------------------- Room move (PLAN P2 T34, D57, D60)

export interface MoveArgs {
  roomIds: string[];
  dx: number;
  dy: number;
  dz: number;
}

/** What the status bar says when a room drag starts in a view that is not straight-on (D60). */
export const NOT_STRAIGHT_ON_MESSAGE =
  'Rooms move only in a straight-on view (use the orbit cube or a view command).';

/**
 * Moves the rooms by (dx, dy, dz) metres: x and y as `moveRooms`, dz as the base elevation, with
 * the rules of `room.setBaseElevation` (any value, below grade allowed). Sizes never change.
 * Unknown ids and non-finite numbers throw and leave the model alone. The room drag's preview
 * calls this too, so the preview and the commit are the same model.
 */
export function applyRoomMove(
  model: Model,
  roomIds: readonly string[],
  d: { dx: number; dy: number; dz: number },
): Model {
  for (const v of [d.dx, d.dy, d.dz]) {
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new RangeError('Move must be finite');
  }
  for (const id of roomIds) {
    if (!model.rooms.some((r) => r.id === id)) throw new RangeError(`Unknown room: ${id}`);
  }
  let next = moveRooms(model, roomIds, { x: d.dx, y: d.dy });
  if (d.dz !== 0) {
    for (const id of roomIds) {
      const room = next.rooms.find((r) => r.id === id)!;
      next = setRoomProps(next, id, { base: room.base + d.dz });
    }
  }
  return next;
}

function parseMove(raw: unknown): MoveArgs {
  const o = record(raw, 'room.move', '{ roomIds, dx, dy, dz }');
  const ids = o.roomIds;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every((i) => typeof i === 'string' && i)) {
    throw new Error('roomIds must be a list of room ids');
  }
  return {
    roomIds: [...new Set(ids as string[])],
    dx: metres(o, 'dx', false),
    dy: metres(o, 'dy', false),
    dz: metres(o, 'dz', false),
  };
}

registry.register<MoveArgs>({
  id: 'room.move',
  name: 'Move rooms',
  description:
    'Move rooms by { roomIds, dx, dy, dz } metres (dz changes the base elevation) as one undo step. The room drag in a straight-on view runs it. Sizes never change.',
  category: 'Room',
  parseArgs: parseMove,
  isEnabled: (ctx, args) => !!args && args.roomIds.every((id) => hasRoom(ctx, id)),
  run: (ctx, args) => {
    if (args === undefined) return;
    ctx.transact('Move rooms', (m) => applyRoomMove(m, args.roomIds, args));
  },
});

registry.register({
  id: 'room.dragNotice',
  name: 'Explain room drag',
  description:
    'Show why a room drag does not move anything: rooms move only in a straight-on view. The select tool runs it once per drag.',
  category: 'Room',
  isEnabled: () => true,
  run: (ctx) => {
    ctx.ui.notify(NOT_STRAIGHT_ON_MESSAGE);
  },
});
