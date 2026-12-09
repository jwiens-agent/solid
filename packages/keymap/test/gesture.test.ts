import { describe, expect, it } from 'vitest';
import {
  GestureTable,
  findGestureConflicts,
  formatGestureChord,
  gestureChordFromEvent,
  parseGestureChord,
  parseGestureOverrides,
  plainButtons,
  type GestureChord,
  type MouseButton,
} from '../src/index.js';

const chord = (s: string): GestureChord => parseGestureChord(s);
const GESTURES = ['pan', 'orbit', 'zoom'];
const DEFAULTS = { pan: ['Middle'], orbit: ['Shift+Middle'], zoom: ['Ctrl+Middle'] };
const table = (extra: Partial<ConstructorParameters<typeof GestureTable>[0]> = {}) =>
  new GestureTable({
    gestures: GESTURES,
    defaults: DEFAULTS,
    isReserved: plainButtons('left', 'right'),
    ...extra,
  });
const fmt = (cs: GestureChord[]) => cs.map(formatGestureChord);

describe('parse and format', () => {
  it('round-trips all 48 chords in canonical form', () => {
    let n = 0;
    for (const b of ['Left', 'Middle', 'Right']) {
      for (let m = 0; m < 16; m++) {
        const parts = [
          m & 1 ? 'Ctrl' : '',
          m & 2 ? 'Alt' : '',
          m & 4 ? 'Shift' : '',
          m & 8 ? 'Meta' : '',
        ]
          .filter(Boolean)
          .concat(b);
        const text = parts.join('+');
        const c = parseGestureChord(text);
        expect(formatGestureChord(c)).toBe(text);
        expect(parseGestureChord(text.toLowerCase())).toEqual(c);
        expect(parseGestureChord(text.toUpperCase())).toEqual(c);
        n++;
      }
    }
    expect(n).toBe(48);
  });

  it('trims, ignores modifier order and accepts aliases', () => {
    expect(formatGestureChord(parseGestureChord(' shift+CTRL+middle '))).toBe('Ctrl+Shift+Middle');
    expect(formatGestureChord(parseGestureChord('cmd+option+right'))).toBe('Alt+Meta+Right');
  });

  it.each([
    ['', /Empty/],
    ['   ', /Empty/],
    ['Ctrl', /no button/],
    ['Ctrl+', /Invalid/],
    ['+Left', /Invalid/],
    ['Wheel', /Unknown mouse button/],
    ['Ctrl+Back', /Unknown mouse button/],
    ['Left+Middle', /two buttons/],
    ['Shift+Left+Right', /two buttons/],
    ['Left+Left', /two buttons/],
    ['Ctrl+Ctrl+Left', /Duplicate modifier/],
    ['Ctrl+control+Left', /Duplicate modifier/],
    ['Hyper+Left', /Unknown modifier/],
  ])('rejects %j', (text, message) => {
    expect(() => parseGestureChord(text)).toThrow(message);
  });

  it('rejects a non-string', () => {
    expect(() => parseGestureChord(5 as unknown as string)).toThrow(/string/);
  });

  it('format rejects an unknown button, including inherited names', () => {
    const bad = {
      button: 'toString' as MouseButton,
      ctrl: false,
      alt: false,
      shift: false,
      meta: false,
    };
    expect(() => formatGestureChord(bad)).toThrow(/Unknown mouse button/);
  });
});

describe('gestureChordFromEvent', () => {
  it('maps buttons 0, 1, 2 with all modifier flags', () => {
    const names: MouseButton[] = ['left', 'middle', 'right'];
    for (const [button, name] of names.entries()) {
      expect(
        gestureChordFromEvent({
          button,
          ctrlKey: true,
          altKey: true,
          shiftKey: true,
          metaKey: true,
        }),
      ).toEqual({ button: name, ctrl: true, alt: true, shift: true, meta: true });
      expect(
        gestureChordFromEvent({
          button,
          ctrlKey: false,
          altKey: false,
          shiftKey: false,
          metaKey: false,
        }),
      ).toEqual({ button: name, ctrl: false, alt: false, shift: false, meta: false });
    }
  });
  it('maps each modifier on its own', () => {
    expect(gestureChordFromEvent({ button: 0, ctrlKey: true })).toEqual(chord('Ctrl+Left'));
    expect(gestureChordFromEvent({ button: 0, altKey: true })).toEqual(chord('Alt+Left'));
    expect(gestureChordFromEvent({ button: 0, shiftKey: true })).toEqual(chord('Shift+Left'));
    expect(gestureChordFromEvent({ button: 2, metaKey: true })).toEqual(chord('Meta+Right'));
  });
  it.each([3, 4, -1, 5, 1.5, NaN])('returns null for button %s', (button) => {
    expect(gestureChordFromEvent({ button, ctrlKey: false })).toBeNull();
  });
});

describe('plainButtons', () => {
  it('is true only for those buttons without modifiers', () => {
    const p = plainButtons('left', 'right');
    expect(p(chord('Left'))).toBe(true);
    expect(p(chord('Right'))).toBe(true);
    expect(p(chord('Middle'))).toBe(false);
    expect(p(chord('Shift+Left'))).toBe(false);
    expect(p(chord('Meta+Right'))).toBe(false);
  });
});

describe('GestureTable', () => {
  it('finds the gesture of each default and null for an unbound chord', () => {
    const t = table();
    expect(t.gestureFor(chord('Middle'))).toBe('pan');
    expect(t.gestureFor(chord('Shift+Middle'))).toBe('orbit');
    expect(t.gestureFor(chord('Ctrl+Middle'))).toBe('zoom');
    expect(t.gestureFor(chord('Alt+Middle'))).toBeNull();
    expect(t.gestureFor(chord('Left'))).toBeNull();
  });

  it('set, reset(one) and reset() work, and overrides() holds only differences', () => {
    const t = table();
    expect(t.overrides()).toEqual({});
    t.set('pan', [chord('Alt+Right')]);
    t.set('zoom', []);
    expect(t.overrides()).toEqual({ pan: ['Alt+Right'], zoom: [] });
    expect(t.gestureFor(chord('Alt+Right'))).toBe('pan');
    expect(t.gestureFor(chord('Middle'))).toBeNull();
    expect(t.gestureFor(chord('Ctrl+Middle'))).toBeNull();
    expect(t.forGesture('zoom')).toEqual([]);
    t.reset('pan');
    expect(t.overrides()).toEqual({ zoom: [] });
    expect(t.gestureFor(chord('Middle'))).toBe('pan');
    t.reset();
    expect(t.overrides()).toEqual({});
    expect(t.gestureFor(chord('Ctrl+Middle'))).toBe('zoom');
  });

  it('setting a gesture back to its default drops the override', () => {
    const t = table();
    t.set('pan', [chord('Alt+Right')]);
    t.set('pan', [chord('Middle')]);
    expect(t.overrides()).toEqual({});
  });

  it('supports several chords per gesture and removes duplicates', () => {
    const t = table();
    t.set('pan', [chord('Alt+Right'), chord('alt+right'), chord('Meta+Left')]);
    expect(fmt(t.forGesture('pan'))).toEqual(['Alt+Right', 'Meta+Left']);
    expect(t.overrides()).toEqual({ pan: ['Alt+Right', 'Meta+Left'] });
  });

  it('applies overrides given at construction; a default added later still applies', () => {
    const first = table();
    first.set('pan', [chord('Alt+Right')]);
    const next = new GestureTable({
      gestures: [...GESTURES, 'tilt'],
      defaults: { ...DEFAULTS, tilt: ['Alt+Middle'], orbit: ['Meta+Middle'] },
      overrides: first.overrides(),
      isReserved: plainButtons('left', 'right'),
    });
    expect(next.gestureFor(chord('Alt+Right'))).toBe('pan');
    expect(next.gestureFor(chord('Alt+Middle'))).toBe('tilt');
    expect(next.gestureFor(chord('Meta+Middle'))).toBe('orbit');
    expect(next.overrides()).toEqual({ pan: ['Alt+Right'] });
  });

  it('check and set refuse reserved chords and unknown gestures', () => {
    const t = table();
    expect(t.check('pan', chord('Left'))).toEqual({ ok: false, reason: 'reserved' });
    expect(t.check('pan', chord('Right'))).toEqual({ ok: false, reason: 'reserved' });
    expect(t.check('nope', chord('Middle'))).toEqual({ ok: false, reason: 'unknown-gesture' });
    expect(t.check('toString', chord('Middle'))).toEqual({ ok: false, reason: 'unknown-gesture' });
    expect(t.check('__proto__', chord('Middle'))).toEqual({ ok: false, reason: 'unknown-gesture' });
    for (const s of ['Middle', 'Shift+Left', 'Alt+Right', 'Ctrl+Alt+Shift+Meta+Left']) {
      expect(t.check('pan', chord(s))).toEqual({ ok: true });
    }
    expect(() => t.set('pan', [chord('Left')])).toThrow(/reserved/);
    expect(() => t.set('pan', [chord('Right')])).toThrow(/reserved/);
    expect(() => t.set('nope', [chord('Middle')])).toThrow(/Unknown gesture/);
    expect(() => t.set('constructor', [chord('Middle')])).toThrow(/Unknown gesture/);
  });

  it('a failed set changes nothing (validates before state)', () => {
    const t = table();
    t.set('pan', [chord('Alt+Right')]);
    expect(() => t.set('pan', [chord('Shift+Right'), chord('Left')])).toThrow(/reserved/);
    expect(fmt(t.forGesture('pan'))).toEqual(['Alt+Right']);
    expect(() => t.set('pan', [{ button: 'x' } as unknown as GestureChord])).toThrow();
    expect(t.overrides()).toEqual({ pan: ['Alt+Right'] });
  });

  it('without isReserved nothing is reserved', () => {
    const t = new GestureTable({ gestures: ['pan'], defaults: { pan: ['Left'] } });
    expect(t.check('pan', chord('Right'))).toEqual({ ok: true });
    t.set('pan', [chord('Left'), chord('Right')]);
    expect(t.gestureFor(chord('Left'))).toBe('pan');
    expect(t.gestureFor(chord('Right'))).toBe('pan');
  });

  it('rejects reserved defaults, reserved or unknown overrides, and bad setup', () => {
    const isReserved = plainButtons('left', 'right');
    expect(
      () => new GestureTable({ gestures: ['a'], defaults: { a: ['Left'] }, isReserved }),
    ).toThrow(/reserved/);
    expect(() => new GestureTable({ gestures: ['a'], defaults: { b: ['Middle'] } })).toThrow(
      /unknown gesture/,
    );
    expect(() => table({ overrides: { pan: ['Right'] } })).toThrow(/reserved/);
    expect(() => table({ overrides: { nope: [] } })).toThrow(/Unknown gesture/);
    expect(() => new GestureTable({ gestures: ['a', 'a'], defaults: {} })).toThrow(/Duplicate/);
    expect(() => new GestureTable({ gestures: [''], defaults: {} })).toThrow(/Invalid gesture id/);
  });

  it('copies inputs and outputs', () => {
    const gestures = ['pan'];
    const defaults = { pan: ['Middle'] };
    const overrides = { pan: ['Alt+Right'] };
    const t = new GestureTable({ gestures, defaults, overrides });
    gestures.push('evil');
    defaults.pan.push('Left');
    overrides.pan.push('Left');
    expect(t.check('evil', chord('Middle')).ok).toBe(false);
    expect(fmt(t.forGesture('pan'))).toEqual(['Alt+Right']);

    const input = chord('Shift+Middle');
    t.set('pan', [input]);
    input.shift = false;
    expect(t.gestureFor(chord('Shift+Middle'))).toBe('pan');

    t.forGesture('pan')[0]!.ctrl = true;
    t.all()[0]!.chord.ctrl = true;
    const o = t.overrides();
    o.pan!.push('Left');
    o.extra = [];
    expect(fmt(t.forGesture('pan'))).toEqual(['Shift+Middle']);
    expect(t.overrides()).toEqual({ pan: ['Shift+Middle'] });
  });

  it('all() lists bindings in gesture order', () => {
    expect(
      table()
        .all()
        .map((b) => `${b.gesture}:${formatGestureChord(b.chord)}`),
    ).toEqual(['pan:Middle', 'orbit:Shift+Middle', 'zoom:Ctrl+Middle']);
  });

  it('with a shared chord the earlier gesture wins in gestureFor', () => {
    const t = table();
    t.set('zoom', [chord('Middle')]);
    expect(t.gestureFor(chord('Middle'))).toBe('pan');
    expect(findGestureConflicts(t.all())).toEqual([
      { chord: chord('Middle'), gestures: ['pan', 'zoom'] },
    ]);
  });

  it('does not read inherited properties', () => {
    const t = new GestureTable({ gestures: ['toString', 'pan'], defaults: { pan: ['Middle'] } });
    expect(t.forGesture('toString')).toEqual([]);
    expect(t.forGesture('hasOwnProperty')).toEqual([]);
    expect(() => t.reset('valueOf')).toThrow(/Unknown gesture/);
  });
});

describe('findGestureConflicts', () => {
  it('reports one chord on two gestures', () => {
    const r = findGestureConflicts([
      { gesture: 'pan', chord: chord('Middle') },
      { gesture: 'zoom', chord: chord('middle') },
      { gesture: 'orbit', chord: chord('Shift+Middle') },
    ]);
    expect(r).toEqual([{ chord: chord('Middle'), gestures: ['pan', 'zoom'] }]);
  });
  it('does not report one gesture bound twice to the same chord', () => {
    expect(
      findGestureConflicts([
        { gesture: 'pan', chord: chord('Middle') },
        { gesture: 'pan', chord: chord('Middle') },
      ]),
    ).toEqual([]);
  });
  it('lists all gestures sharing a chord, and does not alias its input', () => {
    const c = chord('Alt+Left');
    const r = findGestureConflicts([
      { gesture: 'a', chord: c },
      { gesture: 'b', chord: c },
      { gesture: 'c', chord: c },
    ]);
    expect(r[0]!.gestures).toEqual(['a', 'b', 'c']);
    r[0]!.chord.alt = false;
    expect(c.alt).toBe(true);
  });
});

describe('parseGestureOverrides', () => {
  it('accepts valid overrides and canonicalises them without touching the input', () => {
    const input = { pan: ['alt+right', 'Alt+Right'], zoom: [] };
    expect(parseGestureOverrides(input, GESTURES)).toEqual({ pan: ['Alt+Right'], zoom: [] });
    expect(input.pan).toEqual(['alt+right', 'Alt+Right']);
    expect(parseGestureOverrides({}, GESTURES)).toEqual({});
  });
  it.each([
    [null, /object/],
    [undefined, /object/],
    [[], /object/],
    ['pan', /object/],
    [3, /object/],
    [{ nope: [] }, /Unknown gesture "nope"/],
    [{ pan: 'Middle' }, /array/],
    [{ pan: [3] }, /must be a string/],
    [{ pan: [null] }, /must be a string/],
    [{ pan: ['Ctrl'] }, /Invalid chord for "pan".*no button/],
    [{ pan: [''] }, /Invalid chord for "pan"/],
    [{ pan: ['Left+Right'] }, /two buttons/],
  ])('rejects %j', (value, message) => {
    expect(() => parseGestureOverrides(value, GESTURES)).toThrow(message);
  });
  it('treats inherited names and __proto__ as unknown', () => {
    expect(() => parseGestureOverrides(JSON.parse('{"__proto__": []}'), GESTURES)).toThrow(
      /Unknown gesture/,
    );
    expect(() => parseGestureOverrides({ toString: [] }, GESTURES)).toThrow(/Unknown gesture/);
  });
});
