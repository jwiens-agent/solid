import { parseOverrides, serializeOverrides, type Overrides } from '@solid/keymap';
import type { ModeKind } from '../../core/state';
import { registry } from '../../core/registry';
import { bindings } from '../../keyboard/bindings';

registry.register({
  id: 'keymap.openManager',
  name: 'Keyboard shortcuts',
  description: 'Open the shortcut manager.',
  category: 'Preferences',
  defaultKeys: ['k m'],
  isEnabled: () => true,
  run: (ctx) => {
    ctx.ui.openDialog('shortcuts');
  },
});

// Dialog buttons and Esc call this, so closing a dialog is a command like every other action.
// It also runs while a paste preview shows, because a dialog can open in any mode.
registry.register({
  id: 'dialog.close',
  name: 'Close dialog',
  description: 'Close the open dialog.',
  category: 'Preferences',
  modes: ['idle', 'pastePreview'],
  isEnabled: (ctx) => ctx.state.dialog !== null,
  run: (ctx) => {
    ctx.ui.closeDialog();
  },
});

interface ApplyArgs {
  /** Only what differs from the defaults: command id -> formatted shortcuts; [] = unbound. */
  overrides: Overrides;
}

// A dialog can open in any mode, so the manager's Save must run in every mode.
const ALL_MODES: ModeKind[] = ['idle', 'pastePreview'];

// Save in the shortcut manager (T16). Bad key text is refused with the KeymapFormatError message
// (the run reports it as 'bad-args') and nothing changes.
registry.register<ApplyArgs>({
  id: 'keymap.apply',
  name: 'Apply shortcuts',
  description: 'Save the shortcut overrides from the shortcut manager.',
  category: 'Preferences',
  modes: ALL_MODES,
  parseArgs: (raw) => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new Error('keymap.apply arguments must be an object');
    }
    const o = raw as Record<string, unknown>;
    for (const key of Object.keys(o)) {
      if (key !== 'overrides') throw new Error(`keymap.apply: unknown field "${key}"`);
    }
    if (typeof o.overrides !== 'object' || o.overrides === null || Array.isArray(o.overrides)) {
      throw new Error('keymap.apply: overrides must be an object');
    }
    // Validates every shortcut and returns a clean copy; throws KeymapFormatError.
    return { overrides: parseOverrides(serializeOverrides(o.overrides as Overrides)) };
  },
  isEnabled: (_ctx, args) => args !== undefined,
  run: (ctx, args) => {
    const result = bindings.apply(args!.overrides);
    if (!result.ok) ctx.ui.notify(`Shortcuts changed but could not be saved: ${result.message}`);
  },
});
