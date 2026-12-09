import { registry } from '../../core/registry';

registry.register({
  id: 'tool.select',
  name: 'Select tool',
  description: 'Switch to the select tool.',
  category: 'Tool',
  isEnabled: () => true,
  run: (ctx) => {
    ctx.setTool('select');
  },
  toolbar: { group: 'tool', order: 10 },
});
