import type { UserPrefs } from '../../core/state';
import { registry } from '../../core/registry';
import { getState } from '../../core/store';
import { finishOverrides, isGestureId, withGesture } from '../../prefs/gestures';
import { isValidGridSize } from '../../prefs/schema';

function plainObject(raw: unknown, what: string): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`${what} must be an object`);
  }
  return raw as Record<string, unknown>;
}

function own(o: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(o, key);
}

function rejectUnknownKeys(o: Record<string, unknown>, allowed: string[], what: string) {
  for (const key of Object.keys(o)) {
    if (!allowed.includes(key)) throw new Error(`${what}: unknown field "${key}"`);
  }
}

registry.register({
  id: 'prefs.open',
  name: 'Preferences',
  description: 'Open the Preferences dialog (units, grid, snap and mouse gestures).',
  category: 'Preferences',
  defaultKeys: ['o p'],
  isEnabled: () => true,
  run: (ctx) => {
    ctx.ui.openDialog('prefs'); // a stub until T10 builds the dialog
  },
});

interface ApplyArgs {
  units?: 'IP' | 'SI';
  gridSize?: number;
  snap?: boolean;
  /** All gesture overrides, replacing the current ones. */
  gestures?: Record<string, string[]>;
}

registry.register<ApplyArgs>({
  id: 'prefs.apply',
  name: 'Apply preferences',
  description: 'Save preferences from the dialog: validates everything, then writes.',
  category: 'Preferences',
  parseArgs: (raw) => {
    const o = plainObject(raw, 'prefs.apply arguments');
    rejectUnknownKeys(o, ['units', 'gridSize', 'snap', 'gestures'], 'prefs.apply');
    const out: ApplyArgs = {};
    if (own(o, 'units')) {
      if (o.units !== 'IP' && o.units !== 'SI') throw new Error('units must be "IP" or "SI"');
      out.units = o.units;
    }
    if (own(o, 'gridSize')) {
      if (!isValidGridSize(o.gridSize)) throw new Error('gridSize must be a number above 0');
      out.gridSize = o.gridSize;
    }
    if (own(o, 'snap')) {
      if (typeof o.snap !== 'boolean') throw new Error('snap must be true or false');
      out.snap = o.snap;
    }
    if (own(o, 'gestures')) {
      const g = plainObject(o.gestures, 'gestures');
      const copy: Record<string, string[]> = Object.fromEntries(
        Object.entries(g).map(([id, chords]) => {
          if (!Array.isArray(chords)) throw new Error(`The chords for "${id}" must be an array`);
          return [id, [...(chords as string[])]];
        }),
      );
      const finished = finishOverrides(copy);
      if (!finished.ok) throw new Error(finished.message);
      out.gestures = finished.overrides;
    }
    return out;
  },
  isEnabled: () => true,
  run: (ctx, args) => {
    if (!args) return;
    const settings: { units?: 'IP' | 'SI'; gridSize?: number; snap?: boolean } = {};
    if (args.units !== undefined) settings.units = args.units;
    if (args.gridSize !== undefined) settings.gridSize = args.gridSize;
    if (args.snap !== undefined) settings.snap = args.snap;
    if (args.gestures !== undefined) ctx.setPrefs({ gestures: args.gestures });
    if (Object.keys(settings).length > 0) ctx.setProjectSettings(settings);
  },
});

interface SetGesturesArgs {
  gesture: string;
  chords: string[];
}

registry.register<SetGesturesArgs>({
  id: 'prefs.setGestures',
  name: 'Set mouse gesture',
  description: 'Bind chords such as "Alt+Right" to pan, orbit or zoom.',
  category: 'Preferences',
  parseArgs: (raw) => {
    const o = plainObject(raw, 'prefs.setGestures arguments');
    const gesture = own(o, 'gesture') ? o.gesture : undefined;
    const chords = own(o, 'chords') ? o.chords : undefined;
    const next = withGesture(getState().prefs.gestures, gesture, chords);
    if (!next.ok) throw new Error(next.message);
    // The validated, canonical chords of this gesture (a fresh array).
    return { gesture: gesture as string, chords: [...(next.overrides[gesture as string] ?? [])] };
  },
  isEnabled: () => true,
  run: (ctx, args) => {
    if (!args) return;
    const next = withGesture(ctx.state.prefs.gestures, args.gesture, args.chords);
    if (!next.ok) return;
    ctx.setPrefs({ gestures: next.overrides });
  },
});

registry.register<{ gesture?: string }>({
  id: 'prefs.resetGestures',
  name: 'Reset mouse gestures',
  description: 'Restore the default mouse gesture bindings (all, or one gesture).',
  category: 'Preferences',
  parseArgs: (raw) => {
    const o = plainObject(raw, 'prefs.resetGestures arguments');
    if (own(o, 'gesture') && o.gesture !== undefined) {
      if (!isGestureId(o.gesture)) throw new Error(`Unknown gesture "${String(o.gesture)}"`);
      return { gesture: o.gesture };
    }
    return {};
  },
  isEnabled: () => true,
  run: (ctx, args) => {
    const current: UserPrefs['gestures'] = ctx.state.prefs.gestures;
    if (args?.gesture !== undefined) {
      const rest = Object.fromEntries(
        Object.entries(current)
          .filter(([id]) => id !== args.gesture)
          .map(([id, chords]) => [id, [...chords]]),
      );
      ctx.setPrefs({ gestures: rest });
    } else {
      ctx.setPrefs({ gestures: {} });
    }
  },
});
