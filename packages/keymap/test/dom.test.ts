// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BindingTable,
  attachKeymap,
  createMatcher,
  defaultIsEditable,
  parseSequence,
} from '../src/index.js';

const table = new BindingTable([
  { command: 'edit.undo', keys: parseSequence('Ctrl+Z') },
  { command: 'edit.delete', keys: parseSequence('Delete') },
  { command: 'view.sr', keys: parseSequence('s r') },
  { command: 'view.s', keys: parseSequence('b') },
]);

function setup(opts: Parameters<typeof attachKeymap>[3] = {}) {
  const matcher = createMatcher(() => table.all());
  const onRun = vi.fn();
  const onPending = vi.fn();
  const onEnd = vi.fn();
  const detach = attachKeymap(document, matcher, { onRun, onPending, onEnd }, opts);
  return { matcher, onRun, onPending, onEnd, detach };
}

function press(el: Element | Document, init: KeyboardEventInit): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  el.dispatchEvent(e);
  return e;
}

const undo = { code: 'KeyZ', key: 'z', ctrlKey: true };
let detachers: (() => void)[] = [];
function track<T extends { detach: () => void }>(s: T): T {
  detachers.push(s.detach);
  return s;
}
afterEach(() => {
  detachers.forEach((d) => d());
  detachers = [];
  document.body.innerHTML = '';
});

describe('attachKeymap', () => {
  it('runs a matched shortcut and prevents the default', () => {
    const s = track(setup());
    const e = press(document.body, undo);
    expect(s.onRun).toHaveBeenCalledTimes(1);
    expect(s.onRun.mock.calls[0]![0]).toMatchObject({ type: 'run', command: 'edit.undo' });
    expect(e.defaultPrevented).toBe(true);
  });

  it('does not prevent the default of an unmatched key (none)', () => {
    const s = track(setup());
    const e = press(document.body, {
      code: 'KeyZ',
      key: 'z',
      ctrlKey: true,
      shiftKey: true,
      altKey: true,
    });
    expect(e.defaultPrevented).toBe(false);
    const f = press(document.body, { code: 'ArrowLeft', key: 'ArrowLeft' });
    expect(f.defaultPrevented).toBe(false);
    expect(s.onRun).not.toHaveBeenCalled();
    expect(s.onPending).not.toHaveBeenCalled();
    expect(s.onEnd).not.toHaveBeenCalled();
  });

  it('reports a combo in progress, then runs it', () => {
    const s = track(setup());
    const e1 = press(document.body, { code: 'KeyS', key: 's' });
    expect(e1.defaultPrevented).toBe(true);
    expect(s.onPending).toHaveBeenCalledTimes(1);
    expect(s.onPending.mock.calls[0]![0].keys).toHaveLength(1);
    press(document.body, { code: 'KeyR', key: 'r' });
    expect(s.onRun.mock.calls[0]![0]).toMatchObject({ command: 'view.sr' });
  });

  it('reports the end of a combo (and prevents the default of the ending key)', () => {
    const s = track(setup());
    press(document.body, { code: 'KeyS', key: 's' });
    const e = press(document.body, { code: 'KeyX', key: 'x' });
    expect(s.onEnd.mock.calls[0]![0]).toEqual({ type: 'end', reason: 'no-match' });
    expect(e.defaultPrevented).toBe(true);
    expect(s.matcher.pending()).toBeNull();
  });

  it.each([
    ['input', () => document.createElement('input')],
    ['input type=search', () => Object.assign(document.createElement('input'), { type: 'search' })],
    ['textarea', () => document.createElement('textarea')],
    ['select', () => document.createElement('select')],
    [
      'contenteditable',
      () => {
        const d = document.createElement('div');
        d.setAttribute('contenteditable', 'true');
        return d;
      },
    ],
    [
      'contenteditable="" (empty value)',
      () => {
        const d = document.createElement('div');
        d.setAttribute('contenteditable', '');
        return d;
      },
    ],
    [
      'role=textbox',
      () => {
        const d = document.createElement('div');
        d.setAttribute('role', 'textbox');
        return d;
      },
    ],
  ])('runs nothing for a keydown in %s', (_name, make) => {
    const s = track(setup());
    const el = make();
    document.body.append(el);
    const e = press(el, undo);
    const d = press(el, { code: 'Delete', key: 'Delete' });
    const letter = press(el, { code: 'KeyS', key: 's' });
    expect(s.onRun).not.toHaveBeenCalled();
    expect(s.onPending).not.toHaveBeenCalled();
    expect(e.defaultPrevented || d.defaultPrevented || letter.defaultPrevented).toBe(false);
  });

  it('treats an element inside a contenteditable as editable, and contenteditable=false as not', () => {
    const s = track(setup());
    const host = document.createElement('div');
    host.setAttribute('contenteditable', 'true');
    const child = document.createElement('span');
    host.append(child);
    const off = document.createElement('div');
    off.setAttribute('contenteditable', 'false');
    host.append(off);
    document.body.append(host);
    press(child, undo);
    expect(s.onRun).not.toHaveBeenCalled();
    press(off, undo);
    expect(s.onRun).toHaveBeenCalledTimes(1);
  });

  it('Esc in an input blurs it and runs nothing else', () => {
    const s = track(setup());
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    expect(document.activeElement).toBe(input);
    const e = press(input, { code: 'Escape', key: 'Escape' });
    expect(document.activeElement).not.toBe(input);
    expect(s.onRun).not.toHaveBeenCalled();
    expect(s.onPending).not.toHaveBeenCalled();
    expect(s.onEnd).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(true);
  });

  it('Esc with a modifier in an input does not blur it', () => {
    track(setup());
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    press(input, { code: 'Escape', key: 'Escape', shiftKey: true });
    expect(document.activeElement).toBe(input);
  });

  it('a pending combo is cancelled when focus is in an input', () => {
    const s = track(setup());
    press(document.body, { code: 'KeyS', key: 's' });
    const input = document.createElement('input');
    document.body.append(input);
    press(input, { code: 'KeyR', key: 'r' });
    expect(s.matcher.pending()).toBeNull();
    expect(s.onEnd).toHaveBeenCalledWith({ type: 'end', reason: 'cancelled' });
    expect(s.onRun).not.toHaveBeenCalled();
  });

  it.each([
    ['checkbox', 'checkbox'],
    ['button', 'button'],
    ['submit', 'submit'],
  ])('an input type=%s is not editable', (_n, type) => {
    const s = track(setup());
    const input = document.createElement('input');
    input.type = type;
    document.body.append(input);
    expect(defaultIsEditable(input)).toBe(false);
    press(input, undo);
    expect(s.onRun).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['range', 'ArrowRight', 'ArrowRight'],
    ['radio', 'ArrowDown', 'ArrowDown'],
  ])('a focused input type=%s keeps %s (editable, nothing runs)', (type, code, key) => {
    const t = new BindingTable([{ command: 'nudge', keys: parseSequence(key) }]);
    const matcher = createMatcher(() => t.all());
    const onRun = vi.fn();
    const detach = attachKeymap(document, matcher, { onRun });
    detachers.push(detach);
    const input = document.createElement('input');
    input.type = type;
    document.body.append(input);
    input.focus();
    expect(defaultIsEditable(input)).toBe(true);
    const e = press(input, { code, key });
    expect(onRun).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(false);
  });

  it.each(['color', 'file', 'image', 'reset'])('an input type=%s is not editable', (type) => {
    const input = document.createElement('input');
    input.type = type;
    expect(defaultIsEditable(input)).toBe(false);
  });

  it('focusin on an input cancels a pending combo once, with no keydown between', () => {
    const s = track(setup());
    press(document.body, { code: 'KeyS', key: 's' });
    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    press(document.body, { code: 'KeyR', key: 'r' });
    expect(s.onRun).not.toHaveBeenCalled();
    expect(s.onEnd.mock.calls.filter(([r]) => r.reason === 'cancelled')).toHaveLength(1);
    expect(s.matcher.pending()).toBeNull();
  });

  it('shortcuts switched off with matcher.cancel() and back on: the old combo is gone', () => {
    let on = true;
    const s = track(setup({ enabled: () => on }));
    press(document.body, { code: 'KeyS', key: 's' });
    on = false;
    s.matcher.cancel();
    on = true;
    press(document.body, { code: 'KeyR', key: 'r' });
    expect(s.onRun).not.toHaveBeenCalled();
  });

  it('after detach, focusin does nothing', () => {
    const s = setup();
    press(document.body, { code: 'KeyS', key: 's' });
    s.detach();
    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(s.onEnd).not.toHaveBeenCalled();
    expect(s.matcher.pending()).not.toBeNull();
  });

  it('sees through an open shadow root: Ctrl+Z runs nothing and Esc blurs the inner input', () => {
    const s = track(setup());
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    const input = document.createElement('input');
    root.append(input);
    input.focus();
    const z = press(input, { ...undo, composed: true });
    expect(s.onRun).not.toHaveBeenCalled();
    expect(z.defaultPrevented).toBe(false);
    const esc = press(input, { code: 'Escape', key: 'Escape', composed: true });
    expect(esc.defaultPrevented).toBe(true);
    expect(root.activeElement).toBeNull();
  });

  it('an open-shadow host with role=textbox makes an inner role-less div editable', () => {
    const s = track(setup());
    const host = document.createElement('div');
    host.setAttribute('role', 'textbox');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    const inner = document.createElement('div');
    inner.tabIndex = 0;
    root.append(inner);
    inner.focus();
    expect(root.activeElement).toBe(inner);
    const z = press(inner, { ...undo, composed: true });
    expect(s.onRun).not.toHaveBeenCalled();
    expect(z.defaultPrevented).toBe(false);
    const esc = press(inner, { code: 'Escape', key: 'Escape', composed: true });
    expect(esc.defaultPrevented).toBe(true);
    expect(root.activeElement).toBeNull();
  });

  it('a plain shadow host with an inner button still runs shortcuts', () => {
    const s = track(setup());
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    const b = document.createElement('button');
    root.append(b);
    b.focus();
    press(b, { ...undo, composed: true });
    expect(s.onRun).toHaveBeenCalledTimes(1);
  });

  it('a button inside a light-DOM role=textbox stays non-editable', () => {
    const s = track(setup());
    const box = document.createElement('div');
    box.setAttribute('role', 'textbox');
    const b = document.createElement('button');
    box.append(b);
    document.body.append(box);
    press(b, undo);
    expect(s.onRun).toHaveBeenCalledTimes(1);
  });

  describe('focus moves inside open shadow roots', () => {
    function build() {
      const host = document.createElement('div');
      document.body.append(host);
      const root = host.attachShadow({ mode: 'open' });
      const b1 = document.createElement('button');
      const input = document.createElement('input');
      const b2 = document.createElement('button');
      root.append(b1, input, b2);
      return { host, root, b1, input, b2 };
    }
    const keyS = { code: 'KeyS', key: 's', composed: true };
    const keyR = { code: 'KeyR', key: 'r', composed: true };

    it('(a) cancels once when focus goes to an input and on to a button in the root', () => {
      const s = track(setup());
      const { b1, input, b2 } = build();
      b1.focus();
      press(b1, keyS);
      expect(s.matcher.pending()).not.toBeNull();
      input.focus();
      b2.focus();
      press(b2, keyR);
      expect(s.onRun).not.toHaveBeenCalled();
      const ends = s.onEnd.mock.calls.map((c) => (c[0] as { reason: string }).reason);
      expect(ends.filter((r) => r === 'cancelled')).toHaveLength(1);
    });

    it('(b) the same when focus entered the root before attach', () => {
      const { b1, input, b2 } = build();
      b1.focus();
      const s = track(setup());
      press(b1, keyS);
      input.focus();
      b2.focus();
      press(b2, keyR);
      expect(s.onRun).not.toHaveBeenCalled();
      const ends = s.onEnd.mock.calls.map((c) => (c[0] as { reason: string }).reason);
      expect(ends.filter((r) => r === 'cancelled')).toHaveLength(1);
    });

    it('(c) after detach, focus moves inside an observed root do nothing', () => {
      const s = setup();
      const { b1, input } = build();
      b1.focus();
      press(b1, keyS);
      s.detach();
      input.focus();
      expect(s.onEnd).not.toHaveBeenCalled();
      expect(s.matcher.pending()).not.toBeNull();
    });

    it('(d) entering the root from outside cancels once', () => {
      const s = track(setup());
      const { b1, input } = build();
      const outside = document.createElement('button');
      document.body.append(outside);
      b1.focus(); // the root is observed first
      outside.focus();
      press(outside, { code: 'KeyS', key: 's' });
      input.focus();
      expect(s.onEnd).toHaveBeenCalledTimes(1);
    });

    describe('attach scope: element target', () => {
      function attachTo(el: Element) {
        const matcher = createMatcher(() => table.all());
        const onRun = vi.fn();
        const onEnd = vi.fn();
        const detach = attachKeymap(el, matcher, { onRun, onEnd });
        detachers.push(detach);
        return { onRun, onEnd, detach };
      }
      function scoped() {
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

      it('shadow: a sibling input outside the section does not cancel; the combo completes', () => {
        const { section, b1, b2, sibling } = scoped();
        const s = attachTo(section);
        b1.focus(); // the root is seen only if it is inside the scope
        press(b1, keyS);
        sibling.focus();
        expect(s.onEnd).not.toHaveBeenCalled();
        b2.focus();
        press(b2, keyR);
        expect(s.onRun).toHaveBeenCalledTimes(1);
      });

      it('shadow: an input inside the section cancels exactly once', () => {
        const { section, b1, inner, b2 } = scoped();
        const s = attachTo(section);
        b1.focus();
        press(b1, keyS);
        inner.focus();
        b2.focus();
        expect(s.onEnd).toHaveBeenCalledTimes(1);
        expect((s.onEnd.mock.calls[0]![0] as { reason: string }).reason).toBe('cancelled');
      });

      it('light DOM: a sibling input outside the element does not cancel', () => {
        const section = document.createElement('section');
        const b1 = document.createElement('button');
        section.append(b1);
        const sibling = document.createElement('input');
        document.body.append(section, sibling);
        const s = attachTo(section);
        press(b1, { code: 'KeyS', key: 's' });
        sibling.focus();
        expect(s.onEnd).not.toHaveBeenCalled();
      });
    });
  });

  it('a <button> and a plain div are not editable', () => {
    expect(defaultIsEditable(document.createElement('button'))).toBe(false);
    expect(defaultIsEditable(document.createElement('div'))).toBe(false);
    expect(defaultIsEditable(null)).toBe(false);
    expect(defaultIsEditable(document)).toBe(false);
    expect(defaultIsEditable('input')).toBe(false);
  });

  it('enabled() === false blocks everything, and it is read on every key', () => {
    let on = false;
    const s = track(setup({ enabled: () => on }));
    const e = press(document.body, undo);
    press(document.body, { code: 'KeyS', key: 's' });
    expect(s.onRun).not.toHaveBeenCalled();
    expect(s.onPending).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(false);
    on = true;
    press(document.body, undo);
    expect(s.onRun).toHaveBeenCalledTimes(1);
  });

  it('a combo pending when a dialog opens is cancelled', () => {
    let on = true;
    const s = track(setup({ enabled: () => on }));
    press(document.body, { code: 'KeyS', key: 's' });
    on = false;
    press(document.body, { code: 'KeyR', key: 'r' });
    on = true;
    expect(s.matcher.pending()).toBeNull();
    expect(s.onEnd).toHaveBeenCalledTimes(1);
    press(document.body, { code: 'KeyR', key: 'r' });
    expect(s.onRun).not.toHaveBeenCalled();
  });

  it('ignores IME composition events', () => {
    const s = track(setup());
    const e = press(document.body, { ...undo, isComposing: true });
    const e2 = press(document.body, { ...undo, keyCode: 229 });
    expect(s.onRun).not.toHaveBeenCalled();
    expect(e.defaultPrevented || e2.defaultPrevented).toBe(false);
  });

  it('a composing key does not disturb a pending combo', () => {
    const s = track(setup());
    press(document.body, { code: 'KeyS', key: 's' });
    press(document.body, { code: 'KeyX', key: 'x', isComposing: true });
    expect(s.matcher.pending()).not.toBeNull();
  });

  it('auto-repeat is passed to the matcher: a held arrow-style key runs again', () => {
    const s = track(setup());
    press(document.body, { code: 'Delete', key: 'Delete' });
    press(document.body, { code: 'Delete', key: 'Delete', repeat: true });
    expect(s.onRun).toHaveBeenCalledTimes(2);
    press(document.body, { code: 'KeyS', key: 's' });
    press(document.body, { code: 'KeyR', key: 'r', repeat: true });
    expect(s.matcher.pending()).not.toBeNull();
  });

  it('the detach function removes the listener (and may be called twice)', () => {
    const s = setup();
    press(document.body, undo);
    expect(s.onRun).toHaveBeenCalledTimes(1);
    s.detach();
    s.detach();
    const e = press(document.body, undo);
    expect(s.onRun).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented).toBe(false);
  });

  it('calls removeEventListener with the same listener it added', () => {
    const add = vi.fn();
    const remove = vi.fn();
    const detach = attachKeymap(
      { addEventListener: add, removeEventListener: remove },
      createMatcher(() => []),
      { onRun: vi.fn() },
    );
    detach();
    expect(add.mock.calls[0]![0]).toBe('keydown');
    expect(remove.mock.calls[0]).toEqual(add.mock.calls[0]);
  });

  it('a custom isEditable replaces the default', () => {
    const s = track(setup({ isEditable: (t) => (t as Element).id === 'mine' }));
    const mine = document.createElement('div');
    mine.id = 'mine';
    document.body.append(mine);
    press(mine, undo);
    expect(s.onRun).not.toHaveBeenCalled();
    const input = document.createElement('input');
    document.body.append(input);
    press(input, undo);
    expect(s.onRun).toHaveBeenCalledTimes(1);
  });

  it('the key is already prevented when onRun throws, and later keys still work', () => {
    const matcher = createMatcher(() => table.all());
    let n = 0;
    const detach = attachKeymap(document, matcher, {
      onRun() {
        n++;
        if (n === 1) throw new Error('boom');
      },
    });
    detachers.push(detach);
    // jsdom reports listener exceptions to the window's error event instead of throwing
    const onError = vi.fn((ev: Event) => ev.preventDefault());
    window.addEventListener('error', onError);
    const e = press(document.body, undo);
    window.removeEventListener('error', onError);
    expect(e.defaultPrevented).toBe(true);
    press(document.body, undo);
    expect(n).toBe(2);
  });

  it('works without onPending and onEnd', () => {
    const matcher = createMatcher(() => table.all());
    const onRun = vi.fn();
    detachers.push(attachKeymap(document, matcher, { onRun }));
    press(document.body, { code: 'KeyS', key: 's' });
    press(document.body, { code: 'KeyX', key: 'x' });
    press(document.body, { code: 'KeyS', key: 's' });
    press(document.body, { code: 'KeyR', key: 'r' });
    expect(onRun).toHaveBeenCalledTimes(1);
  });
});
