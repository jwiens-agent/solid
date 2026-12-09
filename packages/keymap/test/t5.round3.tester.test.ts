// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BindingTable, attachKeymap, createMatcher, parseSequence } from '../src/index.js';

const table = new BindingTable([{ command: 'view.sr', keys: parseSequence('s r') }]);
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((c) => c());
  document.body.innerHTML = '';
});
function key(el: EventTarget, k: string) {
  el.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: k,
      code: 'Key' + k.toUpperCase(),
      bubbles: true,
      cancelable: true,
      composed: true,
    }),
  );
}
function attach(target: Document | Element) {
  const h = { onRun: vi.fn(), onPending: vi.fn(), onEnd: vi.fn() };
  const d = attachKeymap(
    target,
    createMatcher(() => table.all()),
    h,
  );
  cleanups.push(d);
  return { h, d };
}
function shadowFixture() {
  const host = document.createElement('div');
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  const section = document.createElement('section');
  const b1 = document.createElement('button');
  const inner = document.createElement('input');
  const b2 = document.createElement('button');
  section.append(b1, inner, b2);
  const sibling = document.createElement('input');
  root.append(section, sibling);
  return { section, b1, inner, b2, sibling };
}

describe('round 3: A11 package self-containment', () => {
  it('no test under packages/keymap/test reads outside the package', () => {
    const dir = fileURLToPath(import.meta.url).replace(/[^/]*$/, '');
    const bad: string[] = [];
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
      const src = readFileSync(dir + f, 'utf8');
      if (
        /OWNER_GUIDE|TEST_HANDOFF|TEST_REPORT|docs\/tasks|\.\.\/\.\.\/\.\.\//.test(
          src.replace(/t5\.round3\.tester/g, ''),
        ) &&
        f !== 't5.round3.tester.test.ts'
      )
        bad.push(f);
    }
    expect(bad).toEqual([]);
  });
});

describe('round 3: attach scope', () => {
  it('shadow section: sibling input outside scope neither cancels nor breaks the combo', () => {
    const { section, b1, b2, sibling } = shadowFixture();
    const { h } = attach(section);
    b1.focus();
    key(b1, 's');
    sibling.focus();
    expect(h.onEnd).not.toHaveBeenCalled();
    b2.focus();
    key(b2, 'r');
    expect(h.onRun).toHaveBeenCalledTimes(1);
  });
  it('shadow section: input inside the section cancels exactly once', () => {
    const { section, b1, inner } = shadowFixture();
    const { h } = attach(section);
    b1.focus();
    key(b1, 's');
    inner.focus();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });
  it('light DOM element target: sibling input outside gives no cancel', () => {
    const section = document.createElement('section');
    const b = document.createElement('button');
    section.append(b);
    const out = document.createElement('input');
    document.body.append(section, out);
    const { h } = attach(section);
    b.focus();
    key(b, 's');
    out.focus();
    expect(h.onEnd).not.toHaveBeenCalled();
  });
  it('document attachment still cancels on a shadow-root input', () => {
    const { b1, sibling } = shadowFixture();
    const { h } = attach(document);
    b1.focus();
    key(b1, 's');
    sibling.focus();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });
  it('after detach, focusing in the root does nothing', () => {
    const { section, b1, inner } = shadowFixture();
    const { h, d } = attach(section);
    b1.focus();
    d();
    inner.focus();
    expect(h.onEnd).not.toHaveBeenCalled();
  });
});
