import { registry } from '../../core/registry';
import type { CommandContext } from '../../core/command';
import { addRoom, setRoomProps, type RoomProps } from '../../model/ops';
import type { Room } from '../../model/types';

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
