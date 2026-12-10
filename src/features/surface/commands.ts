// Surface commands (PLAN T13, R5.6, R5.9). `surface.push` is what a drag runs on release.
import { registry } from '../../core/registry';
import type { CommandContext } from '../../core/command';
import { isFaceKey, isSurfaceType } from '../../model/room';
import { clearTypeOverride, pushFace, setTypeOverride } from '../../model/ops';
import type { FaceKey, SurfaceType } from '../../model/types';
import { pushSelectedSurfaces, selectedSurfaces } from './pushSelected';

export interface PushArgs {
  roomId: string;
  face: FaceKey;
  /** Metres along the face's outward normal; negative pulls the face in. */
  distance: number;
}

function parsePush(raw: unknown): PushArgs {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('surface.push needs { roomId, face, distance }');
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.roomId !== 'string' || o.roomId === '') throw new Error('roomId must be a string');
  if (!isFaceKey(o.face))
    throw new Error('face must be one of bottom, top, north, south, east, west');
  if (typeof o.distance !== 'number' || !Number.isFinite(o.distance)) {
    throw new Error('distance must be a number');
  }
  return { roomId: o.roomId, face: o.face, distance: o.distance };
}

registry.register<PushArgs>({
  id: 'surface.push',
  name: 'Push surface',
  description:
    'Push a surface along its outward normal. { roomId, face, distance } in metres pushes that face (negative pulls it in). Without arguments, pushes every selected surface out by one grid step.',
  category: 'Surface',
  parseArgs: parsePush,
  isEnabled: (ctx, args) =>
    args
      ? ctx.state.project.model.rooms.some((r) => r.id === args.roomId)
      : selectedSurfaces(ctx.state.selection).length > 0,
  run: (ctx, args) => {
    const grid = ctx.state.project.settings.gridSize;
    if (args) {
      ctx.transact('Push surface', (m) => pushFace(m, args.roomId, args.face, args.distance, grid));
      return;
    }
    const selection = ctx.state.selection;
    ctx.transact('Push surface', (m) => pushSelectedSurfaces(m, selection, grid, grid));
  },
});

// ---------------------------------------------------------------- types (PLAN T14, R5.3)

export interface TypeArgs {
  roomId: string;
  face: FaceKey;
  type: SurfaceType;
}
export type ResetTypeArgs = Omit<TypeArgs, 'type'>;

function parseFace(raw: unknown, shape: string): Record<string, unknown> & ResetTypeArgs {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`needs ${shape}`);
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.roomId !== 'string' || o.roomId === '') throw new Error('roomId must be a string');
  if (!isFaceKey(o.face))
    throw new Error('face must be one of bottom, top, north, south, east, west');
  return { ...o, roomId: o.roomId, face: o.face };
}

const hasRoom = (ctx: CommandContext, roomId: string) =>
  ctx.state.project.model.rooms.some((r) => r.id === roomId);

/** Exactly one selected item, and it is a surface: what the no-argument forms act on. */
const onlySurface = (ctx: CommandContext) => {
  const sel = ctx.state.selection;
  return sel.length === 1 && sel[0]!.kind === 'surface';
};

registry.register<TypeArgs>({
  id: 'surface.setType',
  name: 'Set surface type',
  description:
    'Override a surface type. { roomId, face, type } with type floor, externalWall, internalWall, ceiling or roof sets it as one undo step. Without arguments, focuses the Inspector type field of the selected surface.',
  category: 'Surface',
  parseArgs: (raw) => {
    const o = parseFace(raw, '{ roomId, face, type }');
    if (!isSurfaceType(o.type)) {
      throw new Error('type must be one of floor, externalWall, internalWall, ceiling, roof');
    }
    return { roomId: o.roomId, face: o.face, type: o.type };
  },
  isEnabled: (ctx, args) => (args ? hasRoom(ctx, args.roomId) : onlySurface(ctx)),
  run: (ctx, args) => {
    if (!args) {
      ctx.ui.focusField('surface.type');
      return;
    }
    ctx.transact('Set surface type', (m) => setTypeOverride(m, args.roomId, args.face, args.type));
  },
});

registry.register<ResetTypeArgs>({
  id: 'surface.resetType',
  name: 'Reset surface type to automatic',
  description:
    'Remove a surface type override. { roomId, face } resets it as one undo step. Without arguments, focuses the Inspector reset button of the selected surface.',
  category: 'Surface',
  parseArgs: (raw) => {
    const o = parseFace(raw, '{ roomId, face }');
    return { roomId: o.roomId, face: o.face };
  },
  isEnabled: (ctx, args) => (args ? hasRoom(ctx, args.roomId) : onlySurface(ctx)),
  run: (ctx, args) => {
    if (!args) {
      ctx.ui.focusField('surface.reset');
      return;
    }
    ctx.transact('Reset surface type', (m) => clearTypeOverride(m, args.roomId, args.face));
  },
});
