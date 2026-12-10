// Paste preview commands (PLAN T15b, §3.4, §3.10, D22, D23). They live in the `pastePreview`
// keyboard context and run only in the `pastePreview` mode. Their default keys share the arrows
// and Escape with `nudge.*` and `selection.clear`; the context decides which one runs (R3.9).
import { previewState } from '../../canvas/ghost';
import { commitPaste, getStrategy, placementInput } from '../../clipboard/pipeline';
import type { CommandContext } from '../../core/command';
import { registry } from '../../core/registry';

interface Preview {
  session: Extract<CommandContext['state']['mode'], { kind: 'pastePreview' }>['session'];
}

function previewOf(ctx: CommandContext): Preview | null {
  const mode = ctx.state.mode;
  return mode.kind === 'pastePreview' ? { session: mode.session } : null;
}

const hasAct = (ctx: CommandContext): boolean => {
  const p = previewOf(ctx);
  return p !== null && typeof getStrategy(p.session.strategy)?.act === 'function';
};

const SIDE_KEYS: readonly { side: string; name: string; key: string; label: string }[] = [
  { side: 'left', name: 'left (west)', key: 'ArrowLeft', label: 'west, −x' },
  { side: 'right', name: 'right (east)', key: 'ArrowRight', label: 'east, +x' },
  { side: 'back', name: 'back (north)', key: 'ArrowUp', label: 'north, +y' },
  { side: 'front', name: 'front (south)', key: 'ArrowDown', label: 'south, −y' },
  { side: 'above', name: 'above', key: 'PageUp', label: 'above, +z' },
  { side: 'below', name: 'below', key: 'PageDown', label: 'below, −z' },
];

/** Moves the ghost with the strategy's `act`. Not an undo step, not a model change. */
function act(ctx: CommandContext, action: string): void {
  const p = previewOf(ctx);
  if (!p) return;
  const strategy = getStrategy(p.session.strategy);
  if (!strategy?.act) return;
  const current = previewState() ?? p.session.state;
  ctx.setMode({
    kind: 'pastePreview',
    session: { ...p.session, state: strategy.act(current, action) },
  });
}

const PASTE_PREVIEW = {
  keyContext: 'pastePreview',
  modes: ['pastePreview'] as ['pastePreview'],
  category: 'Paste preview',
};

for (const s of SIDE_KEYS) {
  registry.register({
    id: `paste.side.${s.side}`,
    name: `Paste side ${s.name}`,
    description: `Move the paste ghost to the ${s.label} side of the originals.`,
    ...PASTE_PREVIEW,
    defaultKeys: [s.key],
    isEnabled: hasAct,
    run: (ctx) => act(ctx, `side.${s.side}`),
  });
}

registry.register({
  id: 'paste.side.next',
  name: 'Paste next side',
  description: 'Move the paste ghost to the next side: right, back, left, front, above, below.',
  ...PASTE_PREVIEW,
  defaultKeys: ['Tab'],
  isEnabled: hasAct,
  run: (ctx) => act(ctx, 'side.next'),
});

registry.register({
  id: 'paste.side.prev',
  name: 'Paste previous side',
  description: 'Move the paste ghost back to the previous side in the cycle.',
  ...PASTE_PREVIEW,
  defaultKeys: ['Shift+Tab'],
  isEnabled: hasAct,
  run: (ctx) => act(ctx, 'side.prev'),
});

registry.register({
  id: 'paste.confirm',
  name: 'Place paste',
  description: 'Place the pasted rooms where the ghost is now.',
  ...PASTE_PREVIEW,
  defaultKeys: ['Enter'],
  isEnabled: (ctx) => previewOf(ctx) !== null,
  run: (ctx) => {
    const p = previewOf(ctx);
    if (!p) return;
    const { session } = p;
    const strategy = getStrategy(session.strategy);
    if (!strategy) {
      ctx.setMode({ kind: 'idle' });
      return;
    }
    const input = placementInput(ctx, session.payload);
    // The ghost's own state (it follows the pointer without touching the store), then the
    // cursor as it is now, so a click places exactly under the pointer.
    let state = previewState() ?? session.state;
    if (strategy.pointer) state = strategy.pointer(state, input);
    commitPaste(ctx, session.payload, strategy.place(state, input));
  },
});

registry.register({
  id: 'paste.cancel',
  name: 'Cancel paste',
  description: 'Leave the paste preview. Nothing is pasted and there is no undo step.',
  ...PASTE_PREVIEW,
  defaultKeys: ['Escape'],
  isEnabled: (ctx) => previewOf(ctx) !== null,
  run: (ctx) => {
    ctx.setMode({ kind: 'idle' });
  },
});
