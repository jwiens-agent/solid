import { registry } from '../../core/registry';

registry.register({
  id: 'keymap.openManager',
  name: 'Keyboard shortcuts',
  description: 'Open the shortcut manager.',
  category: 'Preferences',
  defaultKeys: ['k m'],
  isEnabled: () => true,
  run: (ctx) => {
    ctx.ui.openDialog('shortcuts'); // an empty dialog until T16 builds the manager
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
