// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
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
function hs() {
  return { onRun: vi.fn(), onPending: vi.fn(), onEnd: vi.fn() };
}
function attach(target: EventTarget, h: ReturnType<typeof hs>) {
  cleanups.push(
    attachKeymap(
      target,
      createMatcher(() => table.all()),
      h,
    ),
  );
}

describe('round 4 tester: attach scope on supplemental root listeners', () => {
  it('document target: a same-root move cancels once', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    const b = document.createElement('button');
    const i = document.createElement('input');
    root.append(b, i);
    const h = hs();
    attach(document, h);
    b.focus();
    key(b, 's');
    i.focus();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it('root outside the section from the start is never observed and never cancels', () => {
    const section = document.createElement('section');
    const host = document.createElement('div');
    document.body.append(section, host);
    const root = host.attachShadow({ mode: 'open' });
    const b = document.createElement('button');
    const i = document.createElement('input');
    root.append(b, i);
    const h = hs();
    attach(section, h);
    key(section, 's');
    b.focus();
    i.focus();
    expect(h.onEnd).not.toHaveBeenCalled();
    key(section, 'r');
    expect(h.onRun).toHaveBeenCalledTimes(1);
  });

  it('nested root: outer host moved out of the section stops cancelling in the inner root', () => {
    const section = document.createElement('section');
    const outside = document.createElement('div');
    document.body.append(section, outside);
    const oh = document.createElement('div');
    section.append(oh);
    const or = oh.attachShadow({ mode: 'open' });
    const ih = document.createElement('div');
    or.append(ih);
    const ir = ih.attachShadow({ mode: 'open' });
    const b = document.createElement('button');
    const i = document.createElement('input');
    ir.append(b, i);
    const h = hs();
    attach(section, h);
    b.focus();
    outside.append(oh);
    b.focus();
    key(section, 's');
    i.focus();
    expect(h.onEnd).not.toHaveBeenCalled();
    key(section, 'r');
    expect(h.onRun).toHaveBeenCalledTimes(1);
  });

  it('after detach, a root listener no longer cancels', () => {
    const section = document.createElement('section');
    document.body.append(section);
    const host = document.createElement('div');
    section.append(host);
    const root = host.attachShadow({ mode: 'open' });
    const b = document.createElement('button');
    const i = document.createElement('input');
    root.append(b, i);
    const h = hs();
    const m = createMatcher(() => table.all());
    const off = attachKeymap(section, m, h);
    b.focus();
    key(section, 's');
    expect(m.pending()).not.toBeNull();
    off();
    i.focus();
    expect(h.onEnd).not.toHaveBeenCalled();
    expect(m.pending()).not.toBeNull();
  });
});
