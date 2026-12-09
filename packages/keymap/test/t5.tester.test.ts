// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BindingTable,
  KeymapFormatError,
  attachKeymap,
  createLocalStorageStore,
  createMatcher,
  createRecorder,
  parseOverrides,
  parseSequence,
  serializeOverrides,
  chordFromEvent,
} from '../src/index.js';
import * as api from '../src/index.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const rd = (rel: string): string =>
  readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

const table = new BindingTable([
  { command: 'edit.undo', keys: parseSequence('Ctrl+Z') },
  { command: 'view.sr', keys: parseSequence('s r') },
]);
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((c) => c());
  document.body.innerHTML = '';
});
function setup(
  target: Document | Element = document,
  opts: Parameters<typeof attachKeymap>[3] = {},
) {
  const matcher = createMatcher(() => table.all());
  const h = { onRun: vi.fn(), onPending: vi.fn(), onEnd: vi.fn() };
  cleanups.push(attachKeymap(target, matcher, h, opts));
  return { matcher, ...h };
}
function press(el: EventTarget, init: KeyboardEventInit) {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  el.dispatchEvent(e);
  return e;
}
const undo = { code: 'KeyZ', key: 'z', ctrlKey: true };

describe('T5 AC1 DOM adapter', () => {
  it.each(['input', 'textarea', 'select'])('%s swallows shortcuts', (tag) => {
    const { onRun } = setup();
    const el = document.body.appendChild(document.createElement(tag));
    const e = press(el, undo);
    expect(onRun).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(false);
  });
  it('contenteditable swallows shortcuts; checkbox and button do not', () => {
    const { onRun } = setup();
    const ce = document.body.appendChild(document.createElement('div'));
    ce.setAttribute('contenteditable', 'true');
    press(ce, undo);
    expect(onRun).not.toHaveBeenCalled();
    const cb = document.body.appendChild(document.createElement('input'));
    cb.type = 'checkbox';
    const e = press(cb, undo);
    expect(onRun).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented).toBe(true);
    press(document.body.appendChild(document.createElement('button')), undo);
    expect(onRun).toHaveBeenCalledTimes(2);
  });
  it('Esc in an input blurs it and runs nothing else', () => {
    const { onRun, onEnd } = setup();
    const el = document.body.appendChild(document.createElement('input'));
    el.focus();
    expect(document.activeElement).toBe(el);
    const e = press(el, { key: 'Escape' });
    expect(document.activeElement).not.toBe(el);
    expect(e.defaultPrevented).toBe(true);
    expect(onRun).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });
  it('enabled() false blocks everything, including the Esc blur', () => {
    let on = false;
    const { onRun } = setup(document, { enabled: () => on });
    expect(press(document.body, undo).defaultPrevented).toBe(false);
    const el = document.body.appendChild(document.createElement('input'));
    el.focus();
    press(el, { key: 'Escape' });
    expect(document.activeElement).toBe(el);
    expect(onRun).not.toHaveBeenCalled();
    on = true;
    press(document.body, undo);
    expect(onRun).toHaveBeenCalledTimes(1);
  });
  it('unmatched keys are not prevented; bare modifiers do not throw or prevent', () => {
    const { onRun } = setup();
    expect(press(document.body, { key: 'ArrowLeft', code: 'ArrowLeft' }).defaultPrevented).toBe(
      false,
    );
    expect(
      press(document.body, { key: 'Shift', code: 'ShiftLeft', shiftKey: true }).defaultPrevented,
    ).toBe(false);
    expect(onRun).not.toHaveBeenCalled();
  });
  it('a bare modifier in the middle of a combo does not break it', () => {
    const { onRun } = setup();
    press(document.body, { key: 's', code: 'KeyS' });
    press(document.body, { key: 'Shift', code: 'ShiftLeft', shiftKey: true });
    press(document.body, { key: 'r', code: 'KeyR' });
    expect(onRun).toHaveBeenCalledTimes(1);
  });
  it('IME events are ignored (isComposing and keyCode 229)', () => {
    const { onRun } = setup();
    expect(press(document.body, { ...undo, isComposing: true }).defaultPrevented).toBe(false);
    expect(press(document.body, { ...undo, keyCode: 229 }).defaultPrevented).toBe(false);
    expect(onRun).not.toHaveBeenCalled();
  });
  it('detach removes the listener (twice is fine); attaching to an element only hears that element', () => {
    const root = document.body.appendChild(document.createElement('div'));
    const other = document.body.appendChild(document.createElement('div'));
    const matcher = createMatcher(() => table.all());
    const onRun = vi.fn();
    const detach = attachKeymap(root, matcher, { onRun });
    press(other, undo);
    expect(onRun).not.toHaveBeenCalled();
    press(root, undo);
    expect(onRun).toHaveBeenCalledTimes(1);
    detach();
    detach();
    press(root, undo);
    expect(onRun).toHaveBeenCalledTimes(1);
  });
  it('a pending combo is cancelled once when focus enters a field', () => {
    const { onEnd, onRun } = setup();
    press(document.body, { key: 's', code: 'KeyS' });
    const el = document.body.appendChild(document.createElement('textarea'));
    press(el, { key: 'r', code: 'KeyR' });
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd.mock.calls[0]![0]).toMatchObject({ reason: 'cancelled' });
    press(document.body, { key: 'r', code: 'KeyR' });
    expect(onRun).not.toHaveBeenCalled();
  });
  it('chordFromEvent is usable from the public API', () => {
    expect(chordFromEvent(new KeyboardEvent('keydown', { ...undo }))).toMatchObject({
      key: 'z',
      ctrl: true,
    });
  });
});

describe('T5 AC2 recorder', () => {
  const k = (key: string, m: Partial<Record<'ctrl' | 'alt' | 'shift' | 'meta', boolean>> = {}) => ({
    key,
    ctrl: false,
    alt: false,
    shift: false,
    meta: false,
    ...m,
  });
  it('Ctrl+Shift+z completes at once', () => {
    const r = createRecorder();
    const s = r.feed(k('z', { ctrl: true, shift: true }));
    expect(s.status).toBe('done');
    expect(s.keys).toHaveLength(1);
  });
  it('s r Enter completes; Backspace edits; Esc cancels; ArrowUp completes', () => {
    const r = createRecorder();
    r.feed(k('s'));
    r.feed(k('r'));
    expect(r.feed(k('Enter')).status).toBe('done');
    expect(r.keys().map((c) => c.key)).toEqual(['s', 'r']);
    const e = createRecorder();
    e.feed(k('s'));
    e.feed(k('x'));
    expect(e.feed(k('Backspace')).keys.map((c) => c.key)).toEqual(['s']);
    expect(e.feed(k('Backspace')).status).toBe('idle');
    e.feed(k('a'));
    expect(e.feed(k('Escape')).status).toBe('cancelled');
    expect(e.feed(k('b')).status).toBe('cancelled');
    e.reset();
    expect(e.feed(k('ArrowUp')).status).toBe('done');
  });
  it('outputs are copies', () => {
    const r = createRecorder();
    const s = r.feed(k('z', { ctrl: true }));
    s.keys[0]!.key = 'HACKED';
    r.keys()[0]!.key = 'HACKED';
    expect(r.keys()[0]!.key).toBe('z');
    const input = k('z', { ctrl: true });
    const r2 = createRecorder();
    r2.feed(input);
    input.key = 'q';
    expect(r2.keys()[0]!.key).toBe('z');
  });
  it('refused key keeps the state and sets error', () => {
    const r = createRecorder();
    r.feed(k('s'));
    const s = r.feed(k('ArrowUp'));
    expect(s.error).toBeTruthy();
    expect(s.status).toBe('recording');
    expect(s.keys).toHaveLength(1);
  });
});

describe('T5 AC3 storage', () => {
  it('round trips, rejects bad input with named reasons', () => {
    const o = { 'a.b': ['ctrl+z', 's r'], empty: [] };
    const back = parseOverrides(serializeOverrides(o));
    expect(back).toEqual({ 'a.b': ['Ctrl+z', 's r'], empty: [] });
    expect(o['a.b']).toEqual(['ctrl+z', 's r']); // input untouched
    const reason = (t: string) => {
      try {
        parseOverrides(t);
      } catch (e) {
        return e instanceof KeymapFormatError ? e.reason : 'other';
      }
      return 'none';
    };
    expect(reason('{')).toBe('corrupt');
    expect(reason('null')).toBe('format');
    expect(reason('[]')).toBe('format');
    expect(reason('{"format":"x","version":1,"overrides":{}}')).toBe('format');
    expect(reason('{"format":"keymap","version":2,"overrides":{}}')).toBe('version');
    expect(reason('{"format":"keymap","version":0,"overrides":{}}')).toBe('version');
    expect(reason('{"format":"keymap","overrides":{}}')).toBe('version');
    expect(reason('{"format":"keymap","version":1,"overrides":{"a":[5]}}')).toBe('invalid');
    expect(reason('{"format":"keymap","version":1,"overrides":{"a":["zzz+"]}}')).toBe('invalid');
    expect(reason('{"format":"keymap","version":1}')).toBe('invalid');
    expect(reason('{"format":"keymap","version":1,"overrides":{"a":"s"}}')).toBe('invalid');
    expect(() =>
      parseOverrides('{"format":"keymap","version":1,"overrides":{"a":["zzz+"]}}'),
    ).toThrow(/"a"/);
    expect(() => serializeOverrides({ a: ['zzz+'] })).toThrow(KeymapFormatError);
  });
  it('__proto__ id stays data and does not pollute', () => {
    const r = parseOverrides(
      '{"format":"keymap","version":1,"overrides":{"__proto__":["Ctrl+Z"]}}',
    );
    expect(Object.keys(r)).toEqual(['__proto__']);
    expect(Object.getPrototypeOf(r)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>)['0']).toBeUndefined();
    expect(Object.getOwnPropertyNames(Object.prototype)).not.toContain('Ctrl+Z');
  });
  it('store on jsdom localStorage', () => {
    localStorage.clear();
    const s = createLocalStorageStore('t5.k');
    expect(s.read()).toMatchObject({ loaded: false, reason: 'missing', overrides: {} });
    expect(s.load()).toBeNull();
    expect(s.save({ x: ['Ctrl+Z'] })).toEqual({ ok: true });
    expect(s.load()).toEqual({ x: ['Ctrl+z'] });
    const bad = '{"format":"keymap","version":9,"overrides":{}}';
    localStorage.setItem('t5.k', bad);
    expect(s.read()).toMatchObject({ loaded: false, reason: 'version' });
    expect(localStorage.getItem('t5.k')).toBe(bad);
    localStorage.setItem('t5.k', 'garbage');
    expect(s.read()).toMatchObject({ reason: 'corrupt', overrides: {} });
    const res = s.save({ x: ['zzz+'] });
    expect(res.ok).toBe(false);
    expect(localStorage.getItem('t5.k')).toBe('garbage');
    expect(s.clear()).toEqual({ ok: true });
    expect(localStorage.getItem('t5.k')).toBeNull();
  });
  it('a throwing or missing storage never throws', () => {
    const boom = () => {
      throw new Error('denied');
    };
    const s = createLocalStorageStore('k', {
      storage: { getItem: boom, setItem: boom, removeItem: boom },
    });
    expect(s.read()).toMatchObject({ loaded: false, reason: 'unavailable', message: 'denied' });
    expect(s.load()).toBeNull();
    expect(s.save({})).toEqual({ ok: false, message: 'denied' });
    expect(s.clear()).toEqual({ ok: false, message: 'denied' });
    const spy = vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(boom);
    const s2 = createLocalStorageStore('k');
    expect(s2.read().reason).toBe('unavailable');
    expect(s2.save({}).ok).toBe(false);
    spy.mockReturnValue(undefined as never);
    expect(createLocalStorageStore('k').read().reason).toBe('unavailable');
    spy.mockRestore();
  });
  it('returned overrides are fresh copies', () => {
    localStorage.clear();
    const s = createLocalStorageStore('t5.c');
    s.save({ a: ['s'] });
    const one = s.load()!;
    one['a']!.push('HACK');
    expect(s.load()).toEqual({ a: ['s'] });
  });
});

describe('T5 AC4/AC5 docs and standalone', () => {
  const readme = rd('../README.md');
  it('every runtime export has a heading', () => {
    const missing = Object.keys(api).filter((n) => !readme.includes('### `' + n + '`'));
    expect(missing).toEqual([]);
  });
  it('BindingTable entry documents contexts (D34)', () => {
    const i = readme.indexOf('### `BindingTable`');
    const section = readme.slice(i, readme.indexOf('\n### ', i + 5));
    expect(section).toMatch(/contexts/);
  });
  it('package has no dependencies and example imports dist', () => {
    const pkg = JSON.parse(rd('../package.json')) as Record<string, unknown>;
    expect(pkg).not.toHaveProperty('dependencies');
    expect(rd('../examples/vanilla.html')).toContain('../dist/index.js');
  });
});
