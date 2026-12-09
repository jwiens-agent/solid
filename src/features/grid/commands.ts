import { registry } from '../../core/registry';
import { isValidGridSize } from '../../prefs/schema';

registry.register<{ size: number }>({
  id: 'grid.setSize',
  name: 'Grid size',
  description:
    'Set the grid size in metres. Without a size, opens Preferences with the grid field focused.',
  category: 'Grid',
  parseArgs: (raw) => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new Error('grid.setSize needs { size }');
    }
    const size = Object.prototype.hasOwnProperty.call(raw, 'size')
      ? (raw as { size: unknown }).size
      : undefined;
    if (!isValidGridSize(size)) throw new Error('size must be a number above 0');
    return { size };
  },
  isEnabled: () => true,
  run: (ctx, args) => {
    if (args === undefined) {
      ctx.ui.openDialog('prefs');
      ctx.ui.focusField('gridSize');
      return;
    }
    ctx.setProjectSettings({ gridSize: args.size });
  },
});

registry.register({
  id: 'grid.toggleSnap',
  name: 'Toggle snap',
  description: 'Turn snapping to the grid on or off.',
  category: 'Grid',
  defaultKeys: ['g s'],
  isEnabled: () => true,
  run: (ctx) => {
    ctx.setProjectSettings({ snap: !ctx.state.project.settings.snap });
  },
});
