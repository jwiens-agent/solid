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
function handlers() {
  return { onRun: vi.fn(), onPending: vi.fn(), onEnd: vi.fn() };
}
function setup() {
  const section = document.createElement('section');
  const outside = document.createElement('div');
  document.body.append(section, outside);
  const host = document.createElement('div');
  section.append(host);
  const root = host.attachShadow({ mode: 'open' });
  const b = document.createElement('button');
  const inp = document.createElement('input');
  root.append(b, inp);
  const h = handlers();
  cleanups.push(
    attachKeymap(
      section,
      createMatcher(() => table.all()),
      h,
    ),
  );
  return { section, outside, host, b, inp, h };
}

describe('round 4: root scope is checked when the listener fires', () => {
  it('(a) a root moved out of the section does not cancel; r still runs', () => {
    const { section, outside, host, b, inp, h } = setup();
    b.focus(); // observe the root
    outside.append(host);
    b.focus();
    key(section, 's');
    inp.focus();
    expect(h.onEnd).not.toHaveBeenCalled();
    key(section, 'r');
    expect(h.onRun).toHaveBeenCalledTimes(1);
  });

  it('(b) moved back inside, a same-root move cancels exactly once', () => {
    const { section, outside, host, b, inp, h } = setup();
    b.focus();
    outside.append(host);
    b.focus();
    inp.focus(); // out of scope: listener dropped
    section.append(host);
    b.focus(); // the path passes through target again: root observed again
    key(b, 's');
    inp.focus();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it('(c) nested open root inside another open root in the section still cancels', () => {
    const section = document.createElement('section');
    document.body.append(section);
    const outerHost = document.createElement('div');
    section.append(outerHost);
    const outerRoot = outerHost.attachShadow({ mode: 'open' });
    const innerHost = document.createElement('div');
    outerRoot.append(innerHost);
    const innerRoot = innerHost.attachShadow({ mode: 'open' });
    const b = document.createElement('button');
    const inp = document.createElement('input');
    innerRoot.append(b, inp);
    const h = handlers();
    cleanups.push(
      attachKeymap(
        section,
        createMatcher(() => table.all()),
        h,
      ),
    );
    b.focus();
    key(b, 's');
    inp.focus();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });
});
