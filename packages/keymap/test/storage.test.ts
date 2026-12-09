// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  KeymapFormatError,
  createLocalStorageStore,
  parseOverrides,
  serializeOverrides,
  type StorageLike,
} from '../src/index.js';

const sample = {
  'edit.undo': ['Ctrl+u'],
  'edit.redo': ['Ctrl+y', 'Ctrl+Shift+z'],
  'view.sr': ['s r'],
  none: [],
};
const file = (o: object) => JSON.stringify({ format: 'keymap', version: 1, ...o });

function failure(fn: () => unknown): KeymapFormatError {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(KeymapFormatError);
    return e as KeymapFormatError;
  }
  throw new Error('expected a throw');
}

describe('serializeOverrides / parseOverrides', () => {
  it('writes the documented JSON', () => {
    expect(JSON.parse(serializeOverrides({ 'edit.undo': ['Ctrl+u'] }))).toEqual({
      format: 'keymap',
      version: 1,
      overrides: { 'edit.undo': ['Ctrl+u'] },
    });
  });

  it('round-trips, including [] (unbound) and empty overrides', () => {
    expect(parseOverrides(serializeOverrides(sample))).toEqual(sample);
    expect(parseOverrides(serializeOverrides({}))).toEqual({});
  });

  it('writes canonical text', () => {
    expect(parseOverrides(file({ overrides: { a: ['shift+ctrl+Z'] } }))).toEqual({
      a: ['Ctrl+Shift+z'],
    });
  });

  it('rejects text that is not JSON', () => {
    const e = failure(() => parseOverrides('{nope'));
    expect(e.reason).toBe('corrupt');
    expect(e.message).toMatch(/not valid JSON/i);
    expect(failure(() => parseOverrides('')).reason).toBe('corrupt');
  });

  it.each([
    ['a wrong format', file({ overrides: {} }).replace('"keymap"', '"other"')],
    ['a missing format', JSON.stringify({ version: 1, overrides: {} })],
    ['JSON that is not an object', '[1]'],
    ['null', 'null'],
  ])('rejects %s', (_n, json) => {
    const e = failure(() => parseOverrides(json));
    expect(e.reason).toBe('format');
    expect(e.message).toMatch(/format/);
  });

  it.each([
    ['an unknown version', JSON.stringify({ format: 'keymap', version: 2, overrides: {} })],
    ['an old version', JSON.stringify({ format: 'keymap', version: 0, overrides: {} })],
    ['a string version', JSON.stringify({ format: 'keymap', version: '1', overrides: {} })],
    ['a missing version', JSON.stringify({ format: 'keymap', overrides: {} })],
  ])('rejects %s', (_n, json) => {
    const e = failure(() => parseOverrides(json));
    expect(e.reason).toBe('version');
    expect(e.message).toMatch(/version/);
  });

  it('rejects a non-string sequence, naming the command', () => {
    const e = failure(() => parseOverrides(file({ overrides: { 'edit.undo': [5] } })));
    expect(e.reason).toBe('invalid');
    expect(e.message).toMatch(/edit\.undo/);
    expect(e.message).toMatch(/string/);
    expect(
      failure(() => parseOverrides(file({ overrides: { a: ['Ctrl+z', null] } }))).message,
    ).toMatch(/Shortcut 2/);
  });

  it('rejects an invalid sequence, naming the command and the shortcut', () => {
    const e = failure(() => parseOverrides(file({ overrides: { 'edit.undo': ['Ctrl+Shift+'] } })));
    expect(e.reason).toBe('invalid');
    expect(e.message).toMatch(/edit\.undo/);
    expect(failure(() => parseOverrides(file({ overrides: { a: ['s Ctrl+r'] } }))).reason).toBe(
      'invalid',
    );
    expect(failure(() => parseOverrides(file({ overrides: { a: [''] } }))).reason).toBe('invalid');
  });

  it('rejects overrides that are not an object, a value that is not a list, and an empty id', () => {
    expect(failure(() => parseOverrides(file({}))).reason).toBe('invalid');
    expect(failure(() => parseOverrides(file({ overrides: [] }))).reason).toBe('invalid');
    expect(failure(() => parseOverrides(file({ overrides: 'x' }))).reason).toBe('invalid');
    expect(failure(() => parseOverrides(file({ overrides: { a: 'Ctrl+z' } }))).message).toMatch(
      /list/,
    );
    expect(failure(() => parseOverrides(file({ overrides: { '': [] } }))).reason).toBe('invalid');
  });

  it('keeps "__proto__" and "constructor" as plain command ids', () => {
    const o = parseOverrides(
      '{"format":"keymap","version":1,"overrides":{"__proto__":["Ctrl+u"],"constructor":[]}}',
    );
    expect(Object.keys(o).sort()).toEqual(['__proto__', 'constructor']);
    expect(Object.getPrototypeOf(o)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>)['x']).toBeUndefined();
    expect(parseOverrides(serializeOverrides(o))).toEqual(o);
  });

  it('serialize rejects invalid overrides and does not read through inherited keys', () => {
    expect(failure(() => serializeOverrides({ a: ['not a key combo!!'] })).reason).toBe('invalid');
    expect(failure(() => serializeOverrides({ a: [5 as unknown as string] })).reason).toBe(
      'invalid',
    );
    expect(failure(() => serializeOverrides(null as never)).reason).toBe('invalid');
    // an object with a custom prototype is not plain data: its inherited entries are never read
    const inherited = Object.create({ 'edit.undo': ['Ctrl+u'] }) as Record<string, string[]>;
    expect(failure(() => serializeOverrides(inherited)).reason).toBe('invalid');
  });

  it('returns a copy: changing the result does not change the input', () => {
    const input = { a: ['Ctrl+u'] };
    const out = parseOverrides(serializeOverrides(input));
    out['a']!.push('x');
    expect(input).toEqual({ a: ['Ctrl+u'] });
  });
});

describe('createLocalStorageStore (jsdom localStorage)', () => {
  beforeEach(() => localStorage.clear());

  it('saves, loads and clears under the given key', () => {
    const store = createLocalStorageStore('solid.keymap.v1');
    expect(store.load()).toBeNull();
    expect(store.save(sample)).toEqual({ ok: true });
    expect(localStorage.getItem('solid.keymap.v1')).toBe(serializeOverrides(sample));
    expect(store.load()).toEqual(sample);
    expect(store.clear()).toEqual({ ok: true });
    expect(localStorage.getItem('solid.keymap.v1')).toBeNull();
    expect(store.load()).toBeNull();
  });

  it('reports a missing value', () => {
    expect(createLocalStorageStore('k').read()).toMatchObject({
      loaded: false,
      reason: 'missing',
      overrides: {},
    });
  });

  it('reports corrupt data, a wrong format, an old version and invalid shortcuts, and keeps the data', () => {
    const store = createLocalStorageStore('k');
    const cases: [string, string][] = [
      ['{broken', 'corrupt'],
      ['"just a string"', 'format'],
      [JSON.stringify({ format: 'keymap', version: 0, overrides: {} }), 'version'],
      [JSON.stringify({ format: 'keymap', version: 1, overrides: { a: ['zzz+'] } }), 'invalid'],
    ];
    for (const [text, reason] of cases) {
      localStorage.setItem('k', text);
      const r = store.read();
      expect(r).toMatchObject({ loaded: false, reason, overrides: {} });
      expect(r.message).toBeTruthy();
      expect(store.load()).toBeNull();
      expect(localStorage.getItem('k')).toBe(text);
    }
  });

  it('keys do not leak between stores', () => {
    createLocalStorageStore('a').save({ x: ['F2'] });
    expect(createLocalStorageStore('b').load()).toBeNull();
  });

  it('does not store invalid overrides and keeps the old value', () => {
    const store = createLocalStorageStore('k');
    store.save({ x: ['F2'] });
    const r = store.save({ x: ['bogus+'] });
    expect(r.ok).toBe(false);
    expect(store.load()).toEqual({ x: ['F2'] });
  });

  it('a storage that throws on every call never crashes and says why', () => {
    const boom: StorageLike = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('quota');
      },
      removeItem() {
        throw new Error('denied');
      },
    };
    const store = createLocalStorageStore('k', { storage: boom });
    expect(store.load()).toBeNull();
    expect(store.read()).toMatchObject({
      loaded: false,
      reason: 'unavailable',
      message: 'denied',
      overrides: {},
    });
    expect(store.save({})).toEqual({ ok: false, message: 'quota' });
    expect(store.clear()).toEqual({ ok: false, message: 'denied' });
  });

  it('a throwing non-Error is reported as text', () => {
    const store = createLocalStorageStore('k', {
      storage: {
        getItem() {
          throw 'plain';
        },
        setItem() {},
        removeItem() {},
      },
    });
    expect(store.read().message).toBe('plain');
  });

  it('a storage that throws an object String() cannot convert never makes the store throw', () => {
    const bad = (): never => {
      throw Object.create(null);
    };
    const store = createLocalStorageStore('k', {
      storage: { getItem: bad, setItem: bad, removeItem: bad },
    });
    expect(store.read().message).toBe('storage error');
    expect(store.load()).toBeNull();
    expect(store.save({})).toEqual({ ok: false, message: 'storage error' });
    expect(store.clear()).toEqual({ ok: false, message: 'storage error' });
  });

  it('survives a localStorage getter that throws (blocked cookies) and a missing localStorage', () => {
    const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    try {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        get() {
          throw new Error('SecurityError');
        },
      });
      const store = createLocalStorageStore('k');
      expect(store.read().reason).toBe('unavailable');
      expect(store.save({}).ok).toBe(false);
      expect(store.clear().ok).toBe(false);
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: undefined });
      expect(store.read()).toMatchObject({
        reason: 'unavailable',
        message: expect.stringMatching(/not available/),
      });
    } finally {
      if (real) Object.defineProperty(globalThis, 'localStorage', real);
    }
    expect(createLocalStorageStore('k').save({}).ok).toBe(true);
  });

  it('copies: later changes to the saved object do not change what was stored', () => {
    const store = createLocalStorageStore('k');
    const o = { a: ['F2'] };
    store.save(o);
    o.a.push('F3');
    expect(store.load()).toEqual({ a: ['F2'] });
  });
});
