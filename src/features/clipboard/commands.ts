// Copy, cut, paste in place and delete (PLAN T15a, R5.10, R5.11). They act on the selected
// ROOMS; selected surfaces are ignored (D38), and with only surfaces selected they are
// not available (Q6). Nothing here awaits (the clipboard is app state), so there is no D37 split.
import { parsePayload, makePayload, serializePayload } from '../../clipboard/format';
import { beginPaste, getStrategy, registerStrategy } from '../../clipboard/pipeline';
import { inPlace } from '../../clipboard/strategies/inPlace';
import type { CommandContext } from '../../core/command';
import { registry } from '../../core/registry';
import type { SelectionItem } from '../../core/state';
import { deleteRooms } from '../../model/ops';

if (!getStrategy(inPlace.id)) registerStrategy(inPlace);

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
  const keep: SelectionItem[] = ctx.state.selection.filter((i) => !gone.has(i.roomId));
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
