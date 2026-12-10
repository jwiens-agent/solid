// One paste pipeline with pluggable placement strategies (PLAN §3.10). Pipeline code changes
// state only through the CommandContext a command passes in (rule B).
import type { CommandContext, GroundPoint } from '../core/command';
import type { ProjectSettings } from '../core/state';
import { addRooms, duplicateRooms } from '../model/ops';
import type { Model } from '../model/types';
import type { ClipboardPayload, Placement } from './types';

export interface PlacementInput {
  payload: ClipboardPayload;
  model: Model;
  settings: ProjectSettings;
  cursor: GroundPoint | null;
}

export interface PlacementStrategy<S = unknown, O = unknown> {
  /** 'inPlace' | 'atCursor' | 'adjacent' */
  id: string;
  /** Options that place at once, e.g. { side: 'east' }, { at: {x, y} }. Throws on bad input. */
  parseOptions?(raw: unknown): O;
  start(input: PlacementInput, opts?: O): { placement: Placement } | { preview: S };
  /** Where the ghost is now. */
  place(state: S, input: PlacementInput): Placement;
  /** The cursor moved (transient, not a command). */
  pointer?(state: S, input: PlacementInput): S;
  /** A preview command: 'side.left', 'side.next', ... */
  act?(state: S, action: string): S;
  confirmOnClick: boolean;
}

const strategies = new Map<string, PlacementStrategy<unknown, unknown>>();

export function registerStrategy(s: PlacementStrategy<unknown, unknown>): void {
  if (strategies.has(s.id)) throw new Error(`Paste strategy already registered: ${s.id}`);
  strategies.set(s.id, s);
}

export function getStrategy(id: string): PlacementStrategy<unknown, unknown> | undefined {
  return strategies.get(id);
}

/** Test support: removes a strategy so a test can register its own. */
export function unregisterStrategy(id: string): void {
  strategies.delete(id);
}

export function placementInput(ctx: CommandContext, payload: ClipboardPayload): PlacementInput {
  return {
    payload,
    model: ctx.state.project.model,
    settings: ctx.state.project.settings,
    cursor: ctx.ui.pointerGroundPoint(),
  };
}

/** Places at once, or enters the pastePreview mode. Needs a clipboard payload. */
export function beginPaste(ctx: CommandContext, strategyId: string, rawOpts?: unknown): void {
  const payload = ctx.state.clipboard;
  if (!payload) throw new Error('The clipboard is empty');
  const strategy = strategies.get(strategyId);
  if (!strategy) throw new Error(`Unknown paste strategy: ${strategyId}`);
  if (rawOpts !== undefined && !strategy.parseOptions) {
    throw new Error(`Paste strategy ${strategyId} takes no options`);
  }
  const opts = rawOpts === undefined ? undefined : strategy.parseOptions?.(rawOpts);
  const result = strategy.start(placementInput(ctx, payload), opts);
  if ('placement' in result) {
    commitPaste(ctx, payload, result.placement);
    return;
  }
  ctx.setMode({
    kind: 'pastePreview',
    session: { strategy: strategyId, payload, state: result.preview },
  });
}

/**
 * The ONLY path that adds pasted rooms: one transact('Paste') with new ids, " copy" names,
 * kept overrides and the offset. The new rooms are selected.
 */
export function commitPaste(
  ctx: CommandContext,
  payload: ClipboardPayload,
  placement: Placement,
): void {
  const copies = duplicateRooms(payload.rooms, placement.offset);
  ctx.transact('Paste', (m) => addRooms(m, copies), {
    selectionAfter: copies.map((r) => ({ kind: 'room' as const, roomId: r.id })),
  });
  if (ctx.state.mode.kind !== 'idle') ctx.setMode({ kind: 'idle' });
}
