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

describe.each([
  ['window', () => window as EventTarget],
  ['document', () => document as EventTarget],
])('round 5: nested open roots, %s attachment, no pre-observation', (_name, getTarget) => {
  it('cancels exactly once on the move into the inner input, and never runs', () => {
    const oh = document.createElement('div');
    document.body.append(oh);
    const or = oh.attachShadow({ mode: 'open' });
    const ob = document.createElement('button');
    const ih = document.createElement('div');
    or.append(ob, ih);
    const ir = ih.attachShadow({ mode: 'open' });
    const ib = document.createElement('button');
    const ii = document.createElement('input');
    ir.append(ib, ii);
    const h = { onRun: vi.fn(), onPending: vi.fn(), onEnd: vi.fn() };
    const m = createMatcher(() => table.all());
    cleanups.push(attachKeymap(getTarget(), m, h));
    ob.focus();
    key(ob, 's');
    expect(m.pending()).not.toBeNull();
    ib.focus();
    expect(h.onEnd).not.toHaveBeenCalled();
    expect(m.pending()).not.toBeNull();
    ii.focus();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
    expect(h.onEnd.mock.calls[0]![0]).toMatchObject({ reason: 'cancelled' });
    expect(m.pending()).toBeNull();
    ob.focus();
    key(ob, 'r');
    expect(h.onRun).not.toHaveBeenCalled();
  });
});
