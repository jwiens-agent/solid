// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BindingTable,
  attachKeymap,
  createLocalStorageStore,
  createMatcher,
  parseSequence,
} from '../src/index.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const rd = (rel: string): string =>
  readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

const table = new BindingTable([
  { command: 'edit.undo', keys: parseSequence('Ctrl+Z') },
  { command: 'view.sr', keys: parseSequence('s r') },
  { command: 'nudge.right', keys: parseSequence('ArrowRight') },
  { command: 'nudge.down', keys: parseSequence('ArrowDown') },
]);
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((c) => c());
  document.body.innerHTML = '';
});
function setup(opts: Parameters<typeof attachKeymap>[3] = {}) {
  const matcher = createMatcher(() => table.all());
  const h = { onRun: vi.fn(), onPending: vi.fn(), onEnd: vi.fn() };
  const detach = attachKeymap(document, matcher, h, opts);
  cleanups.push(detach);
  return { matcher, detach, ...h };
}
function press(el: EventTarget, init: KeyboardEventInit) {
  const k = init.key ?? '';
  const e = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    composed: true,
    code: k.length === 1 ? 'Key' + k.toUpperCase() : k,
    ...init,
  });
  el.dispatchEvent(e);
  return e;
}
const input = (type: string) => {
  const i = document.createElement('input');
  i.type = type;
  document.body.append(i);
  i.focus();
  return i;
};

describe('R1 AC2 range/radio editable, others not', () => {
  it('range + ArrowRight: nothing runs, not prevented', () => {
    const h = setup();
    const e = press(input('range'), { key: 'ArrowRight' });
    expect(h.onRun).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(false);
  });
  it('radio + ArrowDown: nothing runs, not prevented', () => {
    const h = setup();
    const e = press(input('radio'), { key: 'ArrowDown' });
    expect(h.onRun).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(false);
  });
  it.each(['button', 'checkbox', 'submit', 'reset', 'image', 'file', 'color'])(
    '%s stays non-editable: ArrowRight runs',
    (t) => {
      const h = setup();
      const e = press(input(t), { key: 'ArrowRight' });
      expect(h.onRun).toHaveBeenCalledTimes(1);
      expect(e.defaultPrevented).toBe(true);
    },
  );
});

describe('R1 AC3 pending combo lifecycle', () => {
  it('a: s, focusin input, focusout, r -> nothing runs, cancelled once', () => {
    const h = setup();
    press(document.body, { key: 's' });
    const i = input('text');
    i.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    i.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
    i.blur();
    press(document.body, { key: 'r' });
    expect(h.onRun).not.toHaveBeenCalled();
    const cancelled = h.onEnd.mock.calls.filter((c) => c[0].reason === 'cancelled');
    expect(cancelled).toHaveLength(1);
  });
  it('focusin on a non-editable element keeps the combo', () => {
    const h = setup();
    press(document.body, { key: 's' });
    const b = input('button');
    b.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    press(document.body, { key: 'r' });
    expect(h.onRun).toHaveBeenCalledTimes(1);
  });
  it('b: s, disabled + matcher.cancel(), enabled, r -> nothing runs', () => {
    let on = true;
    const h = setup({ enabled: () => on });
    press(document.body, { key: 's' });
    on = false;
    h.matcher.cancel();
    on = true;
    press(document.body, { key: 'r' });
    expect(h.onRun).not.toHaveBeenCalled();
  });
  it('disabled with pending: next keydown cancels once', () => {
    let on = true;
    const h = setup({ enabled: () => on });
    press(document.body, { key: 's' });
    on = false;
    press(document.body, { key: 'x' });
    expect(h.onEnd.mock.calls.filter((c) => c[0].reason === 'cancelled')).toHaveLength(1);
  });
  it('c: after detach, focusin does nothing', () => {
    const h = setup();
    press(document.body, { key: 's' });
    h.detach();
    input('text').dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    expect(h.onEnd).not.toHaveBeenCalled();
    expect(h.matcher.pending()).not.toBeNull();
  });
  it('detach removes both listeners from the target', () => {
    const t = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
    const d = attachKeymap(
      t,
      createMatcher(() => table.all()),
      { onRun: vi.fn() },
    );
    expect(typeof d).toBe('function');
    d();
    const added = t.addEventListener.mock.calls.map((c) => [c[0], c[1]]);
    const removed = t.removeEventListener.mock.calls.map((c) => [c[0], c[1]]);
    expect(added.map((a) => a[0]).sort()).toEqual(['focusin', 'keydown']);
    expect(removed).toEqual(expect.arrayContaining(added));
  });
});

describe('R1 AC4 shadow DOM', () => {
  it('Ctrl+Z in an inner input runs nothing; Esc blurs it', () => {
    const h = setup();
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    const inner = document.createElement('input');
    root.append(inner);
    inner.focus();
    expect(root.activeElement).toBe(inner);
    const z = press(inner, { key: 'z', ctrlKey: true });
    expect(h.onRun).not.toHaveBeenCalled();
    expect(z.defaultPrevented).toBe(false);
    const esc = press(inner, { key: 'Escape' });
    expect(root.activeElement).toBeNull();
    expect(esc.defaultPrevented).toBe(true);
  });
  it('focusin from inside a shadow root cancels a pending combo', () => {
    const h = setup();
    press(document.body, { key: 's' });
    const host = document.createElement('div');
    document.body.append(host);
    const inner = document.createElement('input');
    host.attachShadow({ mode: 'open' }).append(inner);
    inner.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });
  it('Ctrl+Z outside a shadow input still runs (control)', () => {
    const h = setup();
    press(document.body, { key: 'z', ctrlKey: true });
    expect(h.onRun).toHaveBeenCalledTimes(1);
  });
});

describe('R1 AC5 storage never throws on exotic errors', () => {
  it('Object.create(null) thrown from every method', () => {
    const thrower = (): never => {
      throw Object.create(null);
    };
    const store = createLocalStorageStore('k', {
      storage: { getItem: thrower, setItem: thrower, removeItem: thrower },
    });
    const r = store.read();
    const l = store.load();
    const s = store.save({});
    const c = store.clear();
    expect(r).toBeDefined();
    expect(l).toBeDefined();
    expect(s.ok).toBe(false);
    expect(c.ok).toBe(false);
    expect(JSON.stringify([r, l, s, c])).toContain('storage error');
  });
  it('ordinary Error keeps its message', () => {
    const boom = (): never => {
      throw new Error('boom');
    };
    const store = createLocalStorageStore('k', {
      storage: { getItem: boom, setItem: boom, removeItem: boom },
    });
    expect(JSON.stringify(store.save({}))).toContain('boom');
  });
});

describe('R1 AC1/AC6 docs', () => {
  it('README: tarball only, no github: or git+ in any shell fence; list and sentence present', () => {
    const md = rd('../README.md');
    const fences = [...md.matchAll(/```(?:sh|bash|shell)\n([\s\S]*?)```/g)].map((m) => m[1]);
    expect(fences.join('\n')).toContain('npm pack -w @solid/keymap');
    expect(fences.join('\n')).toContain('solid-keymap-0.0.0.tgz');
    for (const f of fences) {
      expect(f).not.toMatch(/npm install github:/);
      expect(f).not.toMatch(/git\+/);
    }
    expect(md).toMatch(/subfolder/);
    expect(md).toMatch(/unbound named key such as `ArrowLeft` is not prevented/);
    expect(md).toMatch(/unbound plain letter starts combo mode, ends `no-match`, and is prevented/);
    expect(md).toMatch(/matcher\.cancel\(\)/);
  });
  it('package has no dependencies (A11)', () => {
    expect(JSON.parse(rd('../package.json')).dependencies).toBeUndefined();
  });
});
