// Surface commands (PLAN T13, R5.6, R5.9). `surface.push` is what a drag runs on release.
import { registry } from '../../core/registry';
import { isFaceKey } from '../../model/room';
import { pushFace } from '../../model/ops';
import type { FaceKey } from '../../model/types';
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
