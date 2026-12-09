import { registry } from '../../core/registry';

const common = { category: 'Units', isEnabled: () => true } as const;

registry.register({
  ...common,
  id: 'units.toggle',
  name: 'Toggle units',
  description: 'Switch between IP (feet and inches) and SI (metres).',
  defaultKeys: ['u t'],
  run: (ctx) => {
    ctx.setProjectSettings({ units: ctx.state.project.settings.units === 'IP' ? 'SI' : 'IP' });
  },
  toolbar: { group: 'units', order: 10 },
});

registry.register({
  ...common,
  id: 'units.setIP',
  name: 'Units: IP',
  description: 'Use IP units (feet and inches).',
  run: (ctx) => {
    ctx.setProjectSettings({ units: 'IP' });
  },
  toolbar: { group: 'units', order: 20 },
});

registry.register({
  ...common,
  id: 'units.setSI',
  name: 'Units: SI',
  description: 'Use SI units (metres).',
  run: (ctx) => {
    ctx.setProjectSettings({ units: 'SI' });
  },
  toolbar: { group: 'units', order: 30 },
});
