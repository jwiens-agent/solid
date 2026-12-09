// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BindingTable, attachKeymap, createMatcher, parseSequence } from '../src/index.js';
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
function setup(attach = true) {
  const matcher = createMatcher(() => table.all());
  const h = { onRun: vi.fn(), onPending: vi.fn(), onEnd: vi.fn() };
  const state = { detach: () => {} };
  const doAttach = () => {
    state.detach = attachKeymap(document, matcher, h);
    cleanups.push(state.detach);
  };
  if (attach) doAttach();
  return { matcher, h, state, doAttach };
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
const cancelled = (h: { onEnd: ReturnType<typeof vi.fn> }) =>
  h.onEnd.mock.calls.filter((c) => c[0].reason === 'cancelled').length;

function rootWith(hostAttrs: Record<string, string>, html: string) {
  const host = document.createElement('div');
  for (const [k, v] of Object.entries(hostAttrs)) host.setAttribute(k, v);
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = html;
  return { host, root };
}

describe('R2 item 1: editable resolution across shadow boundaries', () => {
  it('1(a) role=textbox host, inner div without role: Ctrl+Z inert, Esc blurs inner', () => {
    const { h } = setup();
    const { root } = rootWith({ role: 'textbox' }, '<div tabindex="0" id="in"></div>');
    const inner = root.getElementById('in') as HTMLElement;
    inner.focus();
    expect(root.activeElement).toBe(inner);
    const z = press(inner, { key: 'z', ctrlKey: true });
    expect(h.onRun).not.toHaveBeenCalled();
    expect(z.defaultPrevented).toBe(false);
    const esc = press(inner, { key: 'Escape' });
    expect(root.activeElement).toBeNull();
    expect(esc.defaultPrevented).toBe(true);
    expect(h.onRun).not.toHaveBeenCalled();
  });
  it('1(b) plain host, inner button: Ctrl+Z runs', () => {
    const { h } = setup();
    const { root } = rootWith({}, '<button id="b">x</button>');
    const b = root.getElementById('b') as HTMLElement;
    b.focus();
    const z = press(b, { key: 'z', ctrlKey: true });
    expect(h.onRun).toHaveBeenCalledTimes(1);
    expect(z.defaultPrevented).toBe(true);
  });
  it('inner native input in shadow root stays editable', () => {
    const { h } = setup();
    const { root } = rootWith({}, '<input id="i">');
    const i = root.getElementById('i') as HTMLElement;
    i.focus();
    const z = press(i, { key: 'z', ctrlKey: true });
    expect(h.onRun).not.toHaveBeenCalled();
    expect(z.defaultPrevented).toBe(false);
  });
  it('light-DOM role=textbox ancestor of a button: not editable, Ctrl+Z runs', () => {
    const { h } = setup();
    const d = document.createElement('div');
    d.setAttribute('role', 'textbox');
    d.innerHTML = '<button id="b">x</button>';
    document.body.append(d);
    press(d.querySelector('button')!, { key: 'z', ctrlKey: true });
    expect(h.onRun).toHaveBeenCalledTimes(1);
  });
  it('nested roots: editable outer host makes an inner plain root editable', () => {
    const { h } = setup();
    const { root } = rootWith({ role: 'textbox' }, '<div id="mid"></div>');
    const mid = root.getElementById('mid') as HTMLElement;
    const inner = mid.attachShadow({ mode: 'open' });
    inner.innerHTML = '<button id="b">x</button>';
    const b = inner.getElementById('b') as HTMLElement;
    const z = press(b, { key: 'z', ctrlKey: true });
    expect(h.onRun).not.toHaveBeenCalled();
    expect(z.defaultPrevented).toBe(false);
  });
  it('custom isEditable is consulted for the host', () => {
    const matcher = createMatcher(() => table.all());
    const onRun = vi.fn();
    const seen: unknown[] = [];
    cleanups.push(
      attachKeymap(
        document,
        matcher,
        { onRun },
        {
          isEditable: (t) => {
            seen.push(t);
            return (t as Element).id === 'host';
          },
        },
      ),
    );
    const { host, root } = rootWith({ id: 'host' }, '<button id="b">x</button>');
    press(root.getElementById('b')!, { key: 'z', ctrlKey: true });
    expect(onRun).not.toHaveBeenCalled();
    expect(seen).toContain(host);
  });
});

describe('R2 item 2: focus moves inside open shadow roots', () => {
  const html = '<button id="b1"></button><input id="i"><button id="b2"></button>';
  const get = (root: ShadowRoot, id: string) => root.getElementById(id) as HTMLElement;
  it('2(a) s, focus input, focus button2, r: nothing runs, cancelled once', () => {
    const { h } = setup();
    const { root } = rootWith({}, html);
    get(root, 'b1').focus();
    press(get(root, 'b1'), { key: 's' });
    expect(h.onPending).toHaveBeenCalled();
    get(root, 'i').focus();
    get(root, 'b2').focus();
    press(get(root, 'b2'), { key: 'r' });
    expect(h.onRun).not.toHaveBeenCalled();
    expect(cancelled(h)).toBe(1);
  });
  it('2(b) first focus into root before attach', () => {
    const { h, doAttach } = setup(false);
    const { root } = rootWith({}, html);
    get(root, 'b1').focus();
    doAttach();
    press(get(root, 'b1'), { key: 's' });
    get(root, 'i').focus();
    get(root, 'b2').focus();
    press(get(root, 'b2'), { key: 'r' });
    expect(h.onRun).not.toHaveBeenCalled();
    expect(cancelled(h)).toBe(1);
  });
  it('2(c) after detach, focus moves in an observed root do nothing', () => {
    const { h, matcher, state } = setup();
    const { root } = rootWith({}, html);
    get(root, 'b1').focus();
    press(get(root, 'b1'), { key: 's' });
    state.detach();
    h.onEnd.mockClear();
    get(root, 'i').focus();
    expect(h.onEnd).not.toHaveBeenCalled();
    expect(matcher.pending()).not.toBeNull();
  });
  it('2(c) detach removes listeners from every observed root', () => {
    const { state, h } = setup();
    const a = rootWith({}, html);
    const b = rootWith({}, html);
    const spies = [a.root, b.root].map((r) => vi.spyOn(r, 'removeEventListener'));
    press(get(a.root, 'b1'), { key: 'x' });
    press(get(b.root, 'b1'), { key: 'x' });
    state.detach();
    spies.forEach((s) => expect(s.mock.calls.some((c) => c[0] === 'focusin')).toBe(true));
    expect(h.onEnd).toBeDefined();
  });
  it('listener added once per root despite many events', () => {
    setup();
    const { root } = rootWith({}, html);
    const spy = vi.spyOn(root, 'addEventListener');
    for (let n = 0; n < 5; n++) press(get(root, 'b1'), { key: 'x' });
    get(root, 'i').focus();
    get(root, 'b2').focus();
    expect(spy.mock.calls.filter((c) => c[0] === 'focusin').length).toBeLessThanOrEqual(1);
  });
  it('2(d) entering root from outside cancels once, not twice', () => {
    const { h } = setup();
    const outside = document.createElement('button');
    document.body.append(outside);
    const { root } = rootWith({}, html);
    outside.focus();
    press(outside, { key: 's' });
    get(root, 'i').focus();
    expect(cancelled(h)).toBe(1);
    get(root, 'b1').focus();
    expect(cancelled(h)).toBe(1);
  });
  it('detach is idempotent and returns void-function', () => {
    const { state } = setup();
    expect(typeof state.detach).toBe('function');
    state.detach();
    state.detach();
  });
});

describe('R2 item 3: docs', () => {
  const readme = rd('../README.md');
  it('README mentions open roots observed after an event, closed roots, matcher.cancel()', () => {
    expect(readme).toMatch(/open shadow roots?/i);
    expect(readme).toMatch(/closed/i);
    expect(readme).toMatch(/matcher\.cancel\(\)/);
  });
  it('README API entry: target needs keydown and focusin add/removeEventListener', () => {
    expect(readme).toMatch(/focusin/);
    expect(readme).toMatch(/removeEventListener/);
  });
  const guide = rd('../../../docs/tasks/t_af0452c7/OWNER_GUIDE.md');
  it('OWNER_GUIDE says caller clears its own indicator and tester does not run AC6', () => {
    expect(guide).toMatch(/onEnd/);
    expect(guide).toMatch(/matcher\.cancel\(\)/);
    expect(guide).not.toMatch(/tester (runs|will run) AC6/i);
  });
  it('TEST_HANDOFF asks for a Chromium re-run', () => {
    expect(rd('../../../docs/tasks/t_af0452c7/TEST_HANDOFF.md')).toMatch(/Chromium/);
  });
  it('package stays standalone: no dependencies', () => {
    const pkg = JSON.parse(rd('../package.json'));
    expect(pkg.dependencies).toBeUndefined();
  });
});
