import type { Projection, UserPrefs } from '../../core/state';
import { registry } from '../../core/registry';
import { getState } from '../../core/store';
import {
  checkGestureChords,
  finishOverrides,
  isGestureId,
  withGesture,
} from '../../prefs/gestures';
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
    ctx.ui.openDialog('prefs');
  },
});

interface ApplyArgs {
  units?: 'IP' | 'SI';
  gridSize?: number;
  snap?: boolean;
  projection?: Projection;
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
    rejectUnknownKeys(o, ['units', 'gridSize', 'snap', 'projection', 'gestures'], 'prefs.apply');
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
    if (own(o, 'projection')) {
      if (o.projection !== 'perspective' && o.projection !== 'orthographic') {
        throw new Error('projection must be "perspective" or "orthographic"');
      }
      out.projection = o.projection;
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
    // One ctx call for settings and gestures, so one publication and one storage write (§3.11).
    if (Object.keys(settings).length > 0) {
      const extra = {
        ...(args.gestures !== undefined ? { gestures: args.gestures } : {}),
        ...(args.projection !== undefined ? { projection: args.projection } : {}),
      };
      ctx.setProjectSettings(settings, Object.keys(extra).length > 0 ? extra : undefined);
    } else if (args.gestures !== undefined || args.projection !== undefined) {
      ctx.setPrefs({
        ...(args.gestures !== undefined ? { gestures: args.gestures } : {}),
        ...(args.projection !== undefined ? { projection: args.projection } : {}),
      });
    }
  },
});

interface SetGesturesArgs {
  gesture: string;
  chords: string[];
}

registry.register<SetGesturesArgs>({
  id: 'prefs.setGestures',
  name: 'Set mouse gesture',
  description:
    'Bind chords such as "Alt+Right" to pan, orbit or zoom, or "Alt+Left" to drawOnGround (hold while starting a box to draw on the ground; left button plus a modifier only).',
  category: 'Preferences',
  parseArgs: (raw) => {
    const o = plainObject(raw, 'prefs.setGestures arguments');
    const gesture = own(o, 'gesture') ? o.gesture : undefined;
    const chords = own(o, 'chords') ? o.chords : undefined;
    const next = withGesture(getState().prefs.gestures, gesture, chords);
    if (!next.ok) throw new Error(next.message);
    // The validated, canonical chords (a fresh array). Not read back from the overrides: a list
    // equal to the default is dropped there, and that must not turn into "unbound".
    const checked = checkGestureChords(gesture, chords);
    if (!checked.ok) throw new Error(checked.message);
    return { gesture: gesture as string, chords: checked.chords };
  },
  isEnabled: () => true,
  run: (ctx, args) => {
    if (!args) return;
    const next = withGesture(ctx.state.prefs.gestures, args.gesture, args.chords);
    if (!next.ok) return;
    ctx.setPrefs({ gestures: next.overrides });
  },
});

function overridesWithout(current: UserPrefs['gestures'], gesture: string) {
  return finishOverrides(
    Object.fromEntries(
      Object.entries(current)
        .filter(([id]) => id !== gesture)
        .map(([id, chords]) => [id, [...chords]]),
    ),
  );
}

function resetConflict(current: UserPrefs['gestures'], gesture: string): string | null {
  const finished = overridesWithout(current, gesture);
  if (finished.ok) return null;
  return `Cannot reset "${gesture}": ${finished.message}. Rebind the other gesture first, or use reset all.`;
}

registry.register<{ gesture?: string }>({
  id: 'prefs.resetGestures',
  name: 'Reset mouse gestures',
  description: 'Restore the default mouse gesture bindings (all, or one gesture).',
  category: 'Preferences',
  parseArgs: (raw) => {
    const o = plainObject(raw, 'prefs.resetGestures arguments');
    if (own(o, 'gesture') && o.gesture !== undefined) {
      if (!isGestureId(o.gesture)) throw new Error(`Unknown gesture "${String(o.gesture)}"`);
      const conflict = resetConflict(getState().prefs.gestures, o.gesture);
      if (conflict) throw new Error(conflict);
      return { gesture: o.gesture };
    }
    return {};
  },
  isEnabled: () => true,
  run: (ctx, args) => {
    if (args?.gesture !== undefined) {
      const current: UserPrefs['gestures'] = ctx.state.prefs.gestures;
      const finished = overridesWithout(current, args.gesture);
      if (!finished.ok) {
        ctx.ui.notify(resetConflict(current, args.gesture) ?? finished.message);
        return;
      }
      ctx.setPrefs({ gestures: finished.overrides });
    } else {
      ctx.setPrefs({ gestures: {} });
    }
  },
});
