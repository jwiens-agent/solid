import { describe, expect, it } from 'vitest';
import { defaultPrefs } from '../core/state';
import { builtInPrefs, parsePrefs, serializePrefs } from './schema';

const stored = (extra: Record<string, unknown>) =>
  JSON.stringify({ format: 'solid-prefs', version: 1, ...extra });

describe('parsePrefs / serializePrefs (T21 AC1)', () => {
  it('has the built-in defaults: IP, 1 ft, snap on, no gestures', () => {
    expect(builtInPrefs()).toEqual({
      units: 'IP',
      gridSize: 0.3048,
      snap: true,
      projection: 'perspective',
      gestures: {},
    });
    expect(builtInPrefs()).not.toBe(builtInPrefs());
  });

  it('nothing stored gives the defaults without a problem', () => {
    expect(parsePrefs(null)).toEqual({ prefs: defaultPrefs(), problems: [] });
  });

  it('round-trips', () => {
    const prefs = {
      units: 'SI' as const,
      gridSize: 0.5,
      snap: false,
      projection: 'orthographic' as const,
      gestures: { orbit: ['Alt+Right'], pan: ['Ctrl+Shift+Left'] },
    };
    const parsed = parsePrefs(serializePrefs(prefs));
    expect(parsed.problems).toEqual([]);
    expect(parsed.prefs).toEqual(prefs);
  });

  it('serializes the documented shape', () => {
    expect(JSON.parse(serializePrefs(defaultPrefs()))).toEqual({
      format: 'solid-prefs',
      version: 1,
      units: 'IP',
      gridSize: 0.3048,
      snap: true,
      projection: 'perspective',
      gestures: {},
    });
  });

  it('a missing field takes its default, silently', () => {
    const r = parsePrefs(stored({ units: 'SI' }));
    expect(r.prefs).toEqual({
      units: 'SI',
      gridSize: 0.3048,
      snap: true,
      projection: 'perspective',
      gestures: {},
    });
    expect(r.problems).toEqual([]);
  });

  it('ignores unknown keys and does not write them back', () => {
    const r = parsePrefs(stored({ units: 'SI', future: 1 }));
    expect(r.problems).toEqual([]);
    expect(JSON.parse(serializePrefs(r.prefs))).not.toHaveProperty('future');
  });

  it.each([
    ['units', { units: 'furlongs' }, 'units'],
    ['grid size 0', { gridSize: 0 }, 'grid size'],
    ['negative grid size', { gridSize: -1 }, 'grid size'],
    ['grid size as text', { gridSize: '0.5' }, 'grid size'],
    ['grid size null (NaN in JSON)', { gridSize: null }, 'grid size'],
    ['snap as text', { snap: 'yes' }, 'snap'],
  ])('an invalid field (%s) takes its default with a message', (_n, extra, word) => {
    const r = parsePrefs(stored({ units: 'SI', snap: false, ...extra }));
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toContain(word);
    const d = defaultPrefs();
    const key = Object.keys(extra)[0] as 'units' | 'gridSize' | 'snap';
    expect(r.prefs[key]).toBe(d[key]);
  });

  it('keeps the valid fields next to an invalid one', () => {
    const r = parsePrefs(stored({ units: 'SI', gridSize: -3, snap: false }));
    expect(r.prefs).toMatchObject({ units: 'SI', gridSize: 0.3048, snap: false });
  });

  it('a reserved gesture chord takes the default for that gesture (R4.4)', () => {
    const r = parsePrefs(stored({ gestures: { pan: ['Left'], orbit: ['Alt+Right'] } }));
    expect(r.prefs.gestures).toEqual({ orbit: ['Alt+Right'] });
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toContain('R4.4');
  });

  it('an invalid chord and an unknown gesture are reported and dropped', () => {
    const r = parsePrefs(stored({ gestures: { zoom: ['Hyper+Left'], spin: ['Alt+Right'] } }));
    expect(r.prefs.gestures).toEqual({});
    expect(r.problems).toHaveLength(2);
    expect(r.problems.join(' ')).toContain('spin');
  });

  it('gestures of the wrong type fall back', () => {
    for (const g of [[], 'x', 3, null]) {
      const r = parsePrefs(stored({ gestures: g }));
      expect(r.prefs.gestures).toEqual({});
      expect(r.problems).toHaveLength(1);
    }
    const r = parsePrefs(stored({ gestures: { pan: 'Middle' } }));
    expect(r.prefs.gestures).toEqual({});
    expect(r.problems).toHaveLength(1);
  });

  it('stored gestures that conflict fall back to the default gestures', () => {
    const r = parsePrefs(stored({ gestures: { orbit: ['Middle'] } })); // pan default is Middle
    expect(r.prefs.gestures).toEqual({});
    expect(r.problems).toHaveLength(1);
  });

  it('drops an override equal to the default and normalises chord text', () => {
    const r = parsePrefs(stored({ gestures: { pan: ['middle'], orbit: ['alt+right'] } }));
    expect(r.problems).toEqual([]);
    expect(r.prefs.gestures).toEqual({ orbit: ['Alt+Right'] });
  });

  it('an own property named __proto__ is not treated as a gesture', () => {
    const text = '{"format":"solid-prefs","version":1,"gestures":{"__proto__":["Alt+Right"]}}';
    const r = parsePrefs(text);
    expect(r.prefs.gestures).toEqual({});
    expect(r.problems).toHaveLength(1);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('does not take units from the prototype chain', () => {
    // JSON cannot carry inherited keys, so a missing own field must give the default.
    const r = parsePrefs(stored({}));
    expect(r.prefs.units).toBe('IP');
  });

  it.each([
    ['bad JSON', '{nope'],
    ['empty text', ''],
    ['an array', '[]'],
    ['null', 'null'],
    ['a number', '3'],
    ['wrong format', JSON.stringify({ format: 'other', version: 1, units: 'SI' })],
    ['missing format', JSON.stringify({ version: 1, units: 'SI' })],
    ['newer version', JSON.stringify({ format: 'solid-prefs', version: 2, units: 'SI' })],
    ['version 0', JSON.stringify({ format: 'solid-prefs', version: 0, units: 'SI' })],
    ['version as text', JSON.stringify({ format: 'solid-prefs', version: '1', units: 'SI' })],
    ['missing version', JSON.stringify({ format: 'solid-prefs', units: 'SI' })],
  ])('%s gives all defaults with one message and does not throw', (_n, text) => {
    const r = parsePrefs(text);
    expect(r.prefs).toEqual(defaultPrefs());
    expect(r.problems).toHaveLength(1);
  });

  it('returns fresh objects each time', () => {
    const a = parsePrefs(null).prefs;
    const b = parsePrefs(null).prefs;
    expect(a).not.toBe(b);
    expect(a.gestures).not.toBe(b.gestures);
  });

  it('serialize copies: later changes to the input do not alter the output', () => {
    const prefs = { ...defaultPrefs(), gestures: { orbit: ['Alt+Right'] } };
    const text = serializePrefs(prefs);
    prefs.gestures.orbit.push('Ctrl+Right');
    expect(JSON.parse(text).gestures).toEqual({ orbit: ['Alt+Right'] });
  });
});

describe('gestures stored before T24 (T27, Q19, D46)', () => {
  const message = (chord: string, gesture: string) =>
    `Preferences: "${chord}" is bound to ${gesture}, so "Draw box on the ground" has no chord now. Pick one in Preferences.`;
  const fallback = (r: ReturnType<typeof parsePrefs>) => {
    expect(r.prefs.gestures).toEqual({});
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toContain('using the default gestures');
  };

  it.each(['orbit', 'pan', 'zoom'])(
    'AC1: %s on Alt+Left is kept and drawOnGround loads unbound, with one message',
    (g) => {
      const r = parsePrefs(stored({ gestures: { [g]: ['Alt+Left'] } }));
      expect(r.prefs.gestures).toEqual({ [g]: ['Alt+Left'], drawOnGround: [] });
      expect(r.problems).toEqual([message('Alt+Left', g)]);
    },
  );

  it('AC1: every other override is kept too', () => {
    const r = parsePrefs(stored({ gestures: { orbit: ['Alt+Left'], pan: ['Alt+Right'] } }));
    expect(r.prefs.gestures).toEqual({ orbit: ['Alt+Left'], pan: ['Alt+Right'], drawOnGround: [] });
    expect(r.problems).toEqual([message('Alt+Left', 'orbit')]);
  });

  it('AC2: two camera gestures on one chord keep the T21 rule', () => {
    fallback(parsePrefs(stored({ gestures: { orbit: ['Alt+Right'], pan: ['Alt+Right'] } })));
  });

  it('AC2: a stored drawOnGround that conflicts keeps the T21 rule', () => {
    fallback(
      parsePrefs(
        stored({
          gestures: { drawOnGround: ['Shift+Left'], pan: ['Shift+Left'], zoom: ['Alt+Right'] },
        }),
      ),
    );
  });

  it('AC2: a camera conflict in a record that also hits the drawOnGround default keeps the T21 rule', () => {
    fallback(
      parsePrefs(
        stored({ gestures: { orbit: ['Alt+Left'], pan: ['Alt+Right'], zoom: ['Alt+Right'] } }),
      ),
    );
  });

  it('AC3: no conflict loads as before; an explicit empty drawOnGround is silent', () => {
    expect(parsePrefs(stored({ gestures: { orbit: ['Alt+Right'] } }))).toEqual({
      prefs: { ...defaultPrefs(), gestures: { orbit: ['Alt+Right'] } },
      problems: [],
    });
    const explicit = parsePrefs(stored({ gestures: { orbit: ['Alt+Left'], drawOnGround: [] } }));
    expect(explicit.prefs.gestures).toEqual({ orbit: ['Alt+Left'], drawOnGround: [] });
    expect(explicit.problems).toEqual([]);
  });

  it('AC4: serialize writes drawOnGround [] and the next load is the same and silent', () => {
    const first = parsePrefs(stored({ gestures: { orbit: ['Alt+Left'] } }));
    const text = serializePrefs(first.prefs);
    expect(JSON.parse(text).gestures).toEqual({ orbit: ['Alt+Left'], drawOnGround: [] });
    const again = parsePrefs(text);
    expect(again.prefs).toEqual(first.prefs);
    expect(again.problems).toEqual([]);
  });
});
