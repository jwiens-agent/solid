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
} from '../src/index.js';

const mk = (over: Partial<GestureChord> = {}): GestureChord => ({
  button: 'middle',
  ctrl: false,
  alt: false,
  shift: false,
  meta: false,
  ...over,
});
const table = (extra: Record<string, unknown> = {}) =>
  new GestureTable({
    gestures: ['pan', 'orbit', 'zoom'],
    defaults: { pan: ['Middle'], orbit: ['Shift+Middle'], zoom: ['Ctrl+Middle'] },
    isReserved: plainButtons('left', 'right'),
    ...extra,
  });

describe('AC1 parse/format', () => {
  it('round-trips all 48 chords, canonical, case-insensitive', () => {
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
        const s = parts.join('+');
        expect(formatGestureChord(parseGestureChord(s))).toBe(s);
        expect(formatGestureChord(parseGestureChord(s.toUpperCase()))).toBe(s);
        expect(
          formatGestureChord(
            parseGestureChord([...parts.slice(0, -1).reverse(), b].join('+').toLowerCase()),
          ),
        ).toBe(s);
        n++;
      }
    }
    expect(n).toBe(48);
  });
  it.each([
    ['', /empty/i],
    ['Ctrl', /button/i],
    ['Wheel', /button/i],
    ['Left+Middle', /button/i],
    ['Ctrl+Ctrl+Left', /duplicate|repeat/i],
    ['Hyper+Left', /modifier/i],
  ])('rejects %j with a clear message', (s, re) => {
    expect(() => parseGestureChord(s)).toThrow(re);
  });
  it('rejects non-string input', () => {
    expect(() => parseGestureChord(undefined as unknown as string)).toThrow();
    expect(() => parseGestureChord(5 as unknown as string)).toThrow();
  });
  it('format rejects a bad button', () => {
    expect(() => formatGestureChord(mk({ button: 'wheel' as never }))).toThrow();
    expect(() => formatGestureChord(mk({ button: '__proto__' as never }))).toThrow();
  });
});

describe('AC2 events', () => {
  it('maps buttons 0/1/2 with every modifier combination', () => {
    const names = ['left', 'middle', 'right'];
    for (let b = 0; b < 3; b++) {
      for (let m = 0; m < 16; m++) {
        const c = gestureChordFromEvent({
          button: b,
          ctrlKey: !!(m & 1),
          altKey: !!(m & 2),
          shiftKey: !!(m & 4),
          metaKey: !!(m & 8),
        });
        expect(c).toEqual({
          button: names[b],
          ctrl: !!(m & 1),
          alt: !!(m & 2),
          shift: !!(m & 4),
          meta: !!(m & 8),
        });
      }
    }
  });
  it('treats missing modifier flags as false', () => {
    expect(gestureChordFromEvent({ button: 1 })).toEqual(mk());
  });
  it.each([3, 4, -1, 1.5, NaN, 99])('returns null for button %s', (b) => {
    expect(gestureChordFromEvent({ button: b })).toBeNull();
  });
});

describe('AC3 table', () => {
  it('finds defaults, null for unbound', () => {
    const t = table();
    expect(t.gestureFor(parseGestureChord('Middle'))).toBe('pan');
    expect(t.gestureFor(parseGestureChord('Shift+Middle'))).toBe('orbit');
    expect(t.gestureFor(parseGestureChord('Ctrl+Middle'))).toBe('zoom');
    expect(t.gestureFor(parseGestureChord('Alt+Middle'))).toBeNull();
  });
  it('set / overrides / reset / unbind', () => {
    const t = table();
    expect(t.overrides()).toEqual({});
    t.set('pan', [parseGestureChord('Alt+Right')]);
    expect(t.overrides()).toEqual({ pan: ['Alt+Right'] });
    expect(t.gestureFor(parseGestureChord('Middle'))).toBeNull();
    expect(t.gestureFor(parseGestureChord('Alt+Right'))).toBe('pan');
    t.set('zoom', []);
    expect(t.overrides()).toEqual({ pan: ['Alt+Right'], zoom: [] });
    expect(t.forGesture('zoom')).toEqual([]);
    t.reset('pan');
    expect(t.overrides()).toEqual({ zoom: [] });
    t.reset();
    expect(t.overrides()).toEqual({});
    expect(t.gestureFor(parseGestureChord('Ctrl+Middle'))).toBe('zoom');
  });
  it('setting to the default drops the override', () => {
    const t = table();
    t.set('pan', [parseGestureChord('Alt+Right')]);
    t.set('pan', [parseGestureChord('Middle')]);
    expect(t.overrides()).toEqual({});
  });
  it('a default added later still applies where there is no override', () => {
    const saved = { pan: ['Alt+Right'] };
    const t = new GestureTable({
      gestures: ['pan', 'orbit', 'zoom'],
      defaults: { pan: ['Middle'], orbit: ['Shift+Middle'], zoom: ['Ctrl+Middle'] },
      overrides: saved,
      isReserved: plainButtons('left', 'right'),
    });
    expect(t.gestureFor(parseGestureChord('Ctrl+Middle'))).toBe('zoom');
    expect(t.gestureFor(parseGestureChord('Alt+Right'))).toBe('pan');
  });
  it('check/set refuse plain Left/Right and unknown gestures; accept others', () => {
    const t = table();
    for (const s of ['Left', 'Right']) {
      expect(t.check('pan', parseGestureChord(s))).toEqual({ ok: false, reason: 'reserved' });
      expect(() => t.set('pan', [parseGestureChord(s)])).toThrow();
    }
    for (const id of ['nope', 'toString', '__proto__', 'constructor']) {
      expect(t.check(id, mk())).toEqual({ ok: false, reason: 'unknown-gesture' });
      expect(() => t.set(id, [mk()])).toThrow();
      expect(() => t.reset(id)).toThrow();
    }
    for (const s of ['Middle', 'Shift+Left', 'Alt+Right', 'Ctrl+Alt+Shift+Meta+Left']) {
      expect(t.check('pan', parseGestureChord(s))).toEqual({ ok: true });
    }
  });
  it('failed set leaves state unchanged', () => {
    const t = table();
    expect(() =>
      t.set('pan', [parseGestureChord('Alt+Right'), parseGestureChord('Left')]),
    ).toThrow();
    expect(t.overrides()).toEqual({});
    expect(t.forGesture('pan').map(formatGestureChord)).toEqual(['Middle']);
  });
  it('nothing reserved without isReserved', () => {
    const t = new GestureTable({ gestures: ['pan'], defaults: {} });
    expect(t.check('pan', parseGestureChord('Left'))).toEqual({ ok: true });
    t.set('pan', [parseGestureChord('Right')]);
    expect(t.overrides()).toEqual({ pan: ['Right'] });
  });
  it('constructor validation', () => {
    const base = { gestures: ['pan'], defaults: {} as Record<string, string[]> };
    expect(
      () =>
        new GestureTable({
          ...base,
          defaults: { pan: ['Left'] },
          isReserved: plainButtons('left'),
        }),
    ).toThrow();
    expect(() => new GestureTable({ ...base, defaults: { zap: ['Middle'] } })).toThrow();
    expect(() => new GestureTable({ ...base, overrides: { zap: [] } })).toThrow();
    expect(
      () =>
        new GestureTable({
          ...base,
          overrides: { pan: ['Right'] },
          isReserved: plainButtons('right'),
        }),
    ).toThrow();
    expect(() => new GestureTable({ gestures: ['a', 'a'], defaults: {} })).toThrow();
    expect(() => new GestureTable({ gestures: [''], defaults: {} })).toThrow();
  });
  it('copies inputs and outputs', () => {
    const t = table();
    const input = [parseGestureChord('Alt+Right')];
    t.set('pan', input);
    input[0]!.button = 'middle';
    input.push(mk());
    expect(t.forGesture('pan').map(formatGestureChord)).toEqual(['Alt+Right']);
    t.forGesture('pan')[0]!.shift = true;
    t.all()[0]!.chord.ctrl = true;
    const o = t.overrides();
    o.pan!.push('Ctrl+Left');
    delete o.pan;
    expect(t.overrides()).toEqual({ pan: ['Alt+Right'] });
    expect(t.forGesture('pan').map(formatGestureChord)).toEqual(['Alt+Right']);
    const ov = { pan: ['Alt+Right'] };
    const t2 = table({ overrides: ov });
    ov.pan.push('Shift+Right');
    expect(t2.overrides()).toEqual({ pan: ['Alt+Right'] });
  });
  it('all() follows gesture order', () => {
    expect(
      table()
        .all()
        .map((b) => b.gesture),
    ).toEqual(['pan', 'orbit', 'zoom']);
  });
});

describe('AC4 conflicts', () => {
  it('reports a chord on two gestures, ignores same gesture twice', () => {
    const c = parseGestureChord('Middle');
    const r = findGestureConflicts([
      { gesture: 'pan', chord: c },
      { gesture: 'orbit', chord: parseGestureChord('middle') },
      { gesture: 'zoom', chord: parseGestureChord('Ctrl+Middle') },
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]!.gestures.sort()).toEqual(['orbit', 'pan']);
    expect(formatGestureChord(r[0]!.chord)).toBe('Middle');
    expect(
      findGestureConflicts([
        { gesture: 'pan', chord: c },
        { gesture: 'pan', chord: c },
      ]),
    ).toEqual([]);
    expect(findGestureConflicts([])).toEqual([]);
  });
  it('does not alias input chords in the output', () => {
    const c = parseGestureChord('Middle');
    const r = findGestureConflicts([
      { gesture: 'a', chord: c },
      { gesture: 'b', chord: c },
    ]);
    r[0]!.chord.shift = true;
    expect(c.shift).toBe(false);
  });
});

describe('AC5 overrides parser', () => {
  it('accepts and canonicalises', () => {
    expect(parseGestureOverrides({ pan: ['alt+right'], zoom: [] }, ['pan', 'zoom'])).toEqual({
      pan: ['Alt+Right'],
      zoom: [],
    });
  });
  it.each([null, [], 'x', 5, undefined])('rejects non-object %j', (v) => {
    expect(() => parseGestureOverrides(v, ['pan'])).toThrow(/object/i);
  });
  it('rejects unknown gesture (incl. inherited names), non-array, non-string, invalid chord', () => {
    expect(() => parseGestureOverrides({ zap: [] }, ['pan'])).toThrow(/zap/);
    expect(() => parseGestureOverrides(JSON.parse('{"__proto__":[]}'), ['pan'])).toThrow();
    expect(() => parseGestureOverrides({ toString: [] }, ['pan'])).toThrow();
    expect(() => parseGestureOverrides({ pan: 'Middle' }, ['pan'])).toThrow(/array/i);
    expect(() => parseGestureOverrides({ pan: [5] }, ['pan'])).toThrow(/string/i);
    expect(() => parseGestureOverrides({ pan: ['Wheel'] }, ['pan'])).toThrow(/pan/);
  });
  it('returns a fresh object', () => {
    const input = { pan: ['Alt+Right'] };
    const out = parseGestureOverrides(input, ['pan']);
    out.pan!.push('x');
    expect(input.pan).toEqual(['Alt+Right']);
  });
});
