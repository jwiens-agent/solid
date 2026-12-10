import { registry } from '../../core/registry';
import { addRoom } from '../../model/ops';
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
