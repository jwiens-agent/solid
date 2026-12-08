import { redo, undo } from '../../core/context';
import { canRedo, canUndo } from '../../core/history';
import { registry } from '../../core/registry';

registry.register({
  id: 'edit.undo',
  name: 'Undo',
  description: 'Undo the last change to the model.',
  category: 'Edit',
  defaultKeys: ['Ctrl+Z'],
  isEnabled: () => canUndo(),
  run: () => {
    undo();
  },
  toolbar: { group: 'edit', order: 10 },
});

registry.register({
  id: 'edit.redo',
  name: 'Redo',
  description: 'Redo the change that was undone.',
  category: 'Edit',
  defaultKeys: ['Ctrl+Y', 'Ctrl+Shift+Z'],
  isEnabled: () => canRedo(),
  run: () => {
    redo();
  },
  toolbar: { group: 'edit', order: 20 },
});
