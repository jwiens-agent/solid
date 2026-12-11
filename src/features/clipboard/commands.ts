// Copy, cut, paste in place and delete (PLAN T15a, R5.10, R5.11). They act on the selected
// ROOMS; selected surfaces are ignored (D38), and with only surfaces selected they are
// not available (Q6). Nothing here awaits (the clipboard is app state), so there is no D37 split.
import { parsePayload, makePayload, serializePayload } from '../../clipboard/format';
import {
  beginPaste,
  getStrategy,
  registerStrategy,
  type PlacementStrategy,
} from '../../clipboard/pipeline';
import { inPlace } from '../../clipboard/strategies/inPlace';
import { atCursor } from '../../clipboard/strategies/atCursor';
import { adjacent } from '../../clipboard/strategies/adjacent';
import type { CommandContext } from '../../core/command';
import { registry } from '../../core/registry';
import type { SelectionItem } from '../../core/state';
import { deleteRooms } from '../../model/ops';

// Each strategy has its own state and option types; the registry stores them as `unknown`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const builtIn: PlacementStrategy<any, any>[] = [inPlace, atCursor, adjacent];
for (const s of builtIn) {
  if (!getStrategy(s.id)) registerStrategy(s);
}

/** Ids of the selected rooms that exist (D38: surfaces are ignored). */
function selectedRoomIds(ctx: CommandContext): string[] {
  const have = new Set(ctx.state.project.model.rooms.map((r) => r.id));
  const ids: string[] = [];
  for (const i of ctx.state.selection) {
    if (i.kind === 'room' && have.has(i.roomId) && !ids.includes(i.roomId)) ids.push(i.roomId);
  }
  return ids;
}

const hasRooms = (ctx: CommandContext) => selectedRoomIds(ctx).length > 0;

/** Stores a validated by-value copy of the selected rooms. Returns false if it is refused. */
function copySelected(ctx: CommandContext): boolean {
  const payload = parsePayload(
    JSON.parse(serializePayload(makePayload(ctx.state.project.model, selectedRoomIds(ctx)))),
  );
  if ('error' in payload) {
    ctx.ui.notify(`Could not copy: ${payload.error}`);
    return false;
  }
  ctx.setClipboard(payload);
  return true;
}

/** One undo step removing the selected rooms; the selection keeps items of rooms that remain. */
function removeSelected(ctx: CommandContext, label: string): void {
  const ids = selectedRoomIds(ctx);
  const gone = new Set(ids);
  // D38: keep only items whose room is among the rooms that remain.
  const remaining = new Set(
    ctx.state.project.model.rooms.map((r) => r.id).filter((id) => !gone.has(id)),
  );
  const keep: SelectionItem[] = ctx.state.selection.filter((i) => remaining.has(i.roomId));
  ctx.transact(label, (m) => deleteRooms(m, ids), { selectionAfter: keep });
}

registry.register({
  id: 'edit.copy',
  name: 'Copy',
  description: 'Copy the selected rooms to the clipboard.',
  category: 'Edit',
  defaultKeys: ['Ctrl+C'],
  isEnabled: hasRooms,
  run: (ctx) => {
    if (copySelected(ctx)) ctx.ui.notify('Copied');
  },
  toolbar: { group: 'edit', order: 30 },
});

registry.register({
  id: 'edit.cut',
  name: 'Cut',
  description: 'Copy the selected rooms to the clipboard and remove them, as one undo step.',
  category: 'Edit',
  defaultKeys: ['Ctrl+X'],
  isEnabled: hasRooms,
  run: (ctx) => {
    if (!copySelected(ctx)) return;
    removeSelected(ctx, 'Cut');
  },
  toolbar: { group: 'edit', order: 40 },
});

registry.register({
  id: 'edit.paste',
  name: 'Paste',
  description: 'Paste the clipboard rooms in place, exactly on the originals.',
  category: 'Edit',
  defaultKeys: ['Ctrl+V'],
  isEnabled: (ctx) => ctx.state.clipboard !== null,
  run: (ctx) => beginPaste(ctx, 'inPlace'),
  toolbar: { group: 'edit', order: 50 },
});

// Paste at cursor and paste adjacent (T15b). Without args they start a preview; with args
// ({ at } or { side }) they place at once. Bad args are refused as 'bad-args'.
registry.register<unknown>({
  id: 'edit.pasteAtCursor',
  name: 'Paste at cursor',
  description:
    'Paste the clipboard rooms with a ghost that follows the cursor. A click or Enter places it; Esc cancels. Given { at: { x, y } } in metres it places at once.',
  category: 'Edit',
  defaultKeys: ['Ctrl+Shift+V'],
  parseArgs: (raw) => {
    if (raw !== undefined) getStrategy('atCursor')?.parseOptions?.(raw);
    return raw;
  },
  isEnabled: (ctx) => ctx.state.clipboard !== null,
  run: (ctx, args) => beginPaste(ctx, 'atCursor', args),
  toolbar: { group: 'edit', order: 52 },
});

registry.register<unknown>({
  id: 'edit.pasteAdjacent',
  name: 'Paste adjacent',
  description:
    'Paste the clipboard rooms beside the originals, with a ghost you move to another side. Enter or a click places it; Esc cancels. Given { side } it places at once.',
  category: 'Edit',
  defaultKeys: ['p a'],
  parseArgs: (raw) => {
    if (raw !== undefined) getStrategy('adjacent')?.parseOptions?.(raw);
    return raw;
  },
  isEnabled: (ctx) => ctx.state.clipboard !== null,
  run: (ctx, args) => beginPaste(ctx, 'adjacent', args),
  toolbar: { group: 'edit', order: 54 },
});

registry.register({
  id: 'edit.delete',
  name: 'Delete',
  description: 'Remove the selected rooms.',
  category: 'Edit',
  defaultKeys: ['Delete', 'Backspace'],
  isEnabled: hasRooms,
  run: (ctx) => removeSelected(ctx, 'Delete'),
  toolbar: { group: 'edit', order: 60 },
});
