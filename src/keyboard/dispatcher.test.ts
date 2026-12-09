import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PasteSession } from '../clipboard/types';
import * as history from '../core/history';
import { registry } from '../core/registry';
import { createInitialState, type AppState } from '../core/state';
import { getState, initStore } from '../core/store';
import { createBindingsStore, type BindingsStore } from './bindings';
import { registerAll } from '../core/registerAll';

registerAll();
import { startDispatcher } from './dispatcher';
import { MODE_MESSAGE, getFeedback, resetFeedback, setFeedback } from './feedback';
import { createAppUiPort } from '../core/appUiPort';
import { createNullUiPort, installUiPort } from '../core/context';
import { startPrefsSaver } from '../prefs/storage';
import { subscribe } from '../core/store';

// Test-only commands. `ran` records what ran, in order.
const ran: string[] = [];
let disabled = true;
const cmd = (
  id: string,
  extra: {
    defaultKeys?: string[];
    keyContext?: string;
    modes?: ('idle' | 'pastePreview')[];
    enabled?: () => boolean;
  },
) =>
  registry.register({
    id,
    name: `Name ${id}`,
    description: 'test',
    category: 'Test',
    defaultKeys: extra.defaultKeys,
    keyContext: extra.keyContext,
    modes: extra.modes,
    isEnabled: extra.enabled ?? (() => true),
    run: () => {
      ran.push(id);
    },
  });

cmd('test.globalUp', { defaultKeys: ['ArrowUp'] });
cmd('test.previewUp', {
  defaultKeys: ['ArrowUp'],
  keyContext: 'pastePreview',
  modes: ['pastePreview'],
});
cmd('test.idleOnly', { defaultKeys: ['Alt+k'] });
cmd('test.anyMode', { defaultKeys: ['Alt+l'], modes: ['idle', 'pastePreview'] });
cmd('test.disabled', { defaultKeys: ['Alt+d'], enabled: () => !disabled });
cmd('test.combo', { defaultKeys: ['q w'] });
cmd('test.comboLong', { defaultKeys: ['q w e'] });
cmd('test.previewOnly', { keyContext: 'pastePreview', modes: ['pastePreview'] });
cmd('test.altJ', { defaultKeys: ['Alt+j'] });

const session = {} as PasteSession;
const previewState = (): AppState => ({
  ...createInitialState(),
  mode: { kind: 'pastePreview', session },
});

interface Mods {
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
}
/** Sends a keydown the way a browser does: `code` for letters, `key` for named keys. */
function press(name: string, mods: Mods = {}, on: EventTarget = document.body): KeyboardEvent {
  const letter = /^[a-z]$/.test(name);
  const event = new KeyboardEvent('keydown', {
    key: letter ? name : name,
    code: letter ? `Key${name.toUpperCase()}` : name,
    ctrlKey: mods.ctrl,
    altKey: mods.alt,
    shiftKey: mods.shift,
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  on.dispatchEvent(event);
  return event;
}

let stop: () => void;
let store: BindingsStore;

beforeEach(() => {
  ran.length = 0;
  disabled = true;
  localStorage.clear();
  initStore(createInitialState());
  history.clear();
  resetFeedback();
  store = createBindingsStore();
  // Under jsdom the Window in composedPath() is not the global `window` (T5 carry-forward):
  // events are sent from document.body and the adapter is attached to `window`, no identity needed.
  stop = startDispatcher({ bindings: store });
});
afterEach(() => stop());

describe('dispatch (AC1 groundwork)', () => {
  it('runs a matched shortcut with source keyboard and consumes the key', () => {
    const e = press('ArrowUp');
    expect(ran).toEqual(['test.globalUp']);
    expect(e.defaultPrevented).toBe(true);
    expect(getFeedback().last).toMatchObject({
      id: 'test.globalUp',
      source: 'keyboard',
      ran: true,
    });
  });

  it('logs edit.undo with source keyboard for Ctrl+Z', () => {
    const log: { id: string; source: string }[] = [];
    const off = registry.onRun((r) => log.push(r));
    press('z', { ctrl: true });
    off();
    expect(log).toEqual([expect.objectContaining({ id: 'edit.undo', source: 'keyboard' })]);
  });

  it('lets unbound keys through', () => {
    const e = press('ArrowLeft');
    expect(e.defaultPrevented).toBe(false);
    expect(ran).toEqual([]);
  });
});

describe('disabled commands (AC5)', () => {
  it('consumes the shortcut, runs nothing and says "not available"', () => {
    const e = press('d', { alt: true });
    expect(e.defaultPrevented).toBe(true);
    expect(ran).toEqual([]);
    expect(getFeedback().message).toBe('Name test.disabled is not available now');
    expect(getFeedback().last).toMatchObject({
      id: 'test.disabled',
      ran: false,
      reason: 'disabled',
    });
  });

  it('a later successful command leaves the message as it is', () => {
    press('d', { alt: true });
    press('ArrowUp');
    expect(getFeedback().message).toBe('Name test.disabled is not available now');
  });
});

describe('dialogs pause the keyboard (AC5, D16)', () => {
  it('runs nothing and consumes nothing while state.dialog is set', () => {
    initStore({ ...createInitialState(), dialog: 'prefs' });
    const e = press('ArrowUp');
    expect(ran).toEqual([]);
    expect(e.defaultPrevented).toBe(false);
    initStore(createInitialState());
    press('ArrowUp');
    expect(ran).toEqual(['test.globalUp']);
  });

  it('a combo in progress is cancelled when a dialog opens: panel cleared, combo never runs', () => {
    press('q');
    expect(getFeedback().combo?.typed).toBe('q');
    initStore({ ...createInitialState(), dialog: 'shortcuts' });
    expect(getFeedback().combo).toBeNull(); // the app clears its own indicator
    initStore(createInitialState());
    press('w'); // the matcher was cancelled: this starts a new combo, it does not finish "q w"
    press('Enter');
    expect(ran).not.toContain('test.combo');
    expect(getFeedback().combo).toBeNull();
  });

  it('dialog.close needs an open dialog', () => {
    expect(registry.run('dialog.close', undefined, 'dialog')).toEqual({
      ran: false,
      reason: 'disabled',
    });
  });
});

describe('combo feedback (AC2 groundwork)', () => {
  it('shows the typed keys and each candidate with its name', () => {
    press('q');
    const combo = getFeedback().combo;
    expect(combo?.typed).toBe('q');
    expect(combo?.candidates.map((c) => [c.keys, c.name])).toEqual([
      ['q w', 'Name test.combo'],
      ['q w e', 'Name test.comboLong'],
    ]);
    expect(combo?.complete).toBeNull();
  });

  it('a complete match offers Enter, and Enter runs it', () => {
    press('q');
    press('w');
    expect(getFeedback().combo?.complete).toMatchObject({ command: 'test.combo' });
    press('Enter');
    expect(ran).toEqual(['test.combo']);
    expect(getFeedback().combo).toBeNull();
  });

  it('Esc hides the panel, Backspace removes a key', () => {
    press('q');
    press('w');
    press('Backspace');
    expect(getFeedback().combo?.typed).toBe('q');
    press('Escape');
    expect(getFeedback().combo).toBeNull();
    expect(ran).toEqual([]);
  });
});

describe('typing in a text field (AC3)', () => {
  it('runs nothing and starts no combo; Esc leaves the field', () => {
    const input = document.createElement('input');
    input.type = 'text';
    document.body.append(input);
    input.focus();
    for (const k of ['q', 'w', 'u', 't']) expect(press(k, {}, input).defaultPrevented).toBe(false);
    press('ArrowUp', {}, input);
    expect(ran).toEqual([]);
    expect(getFeedback().combo).toBeNull();
    press('Escape', {}, input);
    expect(document.activeElement).not.toBe(input);
    input.remove();
  });
});

describe('contexts and the mode guard (AC6, D22, D23)', () => {
  it('in idle, ArrowUp runs the global command', () => {
    press('ArrowUp');
    expect(ran).toEqual(['test.globalUp']);
  });

  it('with a preview showing, ArrowUp runs only the context command', () => {
    initStore(previewState());
    press('ArrowUp');
    expect(ran).toEqual(['test.previewUp']);
  });

  it('a global shortcut whose command does not allow the mode is consumed and refused', () => {
    initStore(previewState());
    const e = press('k', { alt: true });
    expect(e.defaultPrevented).toBe(true);
    expect(ran).toEqual([]);
    expect(getFeedback().message).toBe(MODE_MESSAGE);
    expect(getFeedback().message).toBe('Finish or cancel the paste first');
    expect(getFeedback().last).toMatchObject({ id: 'test.idleOnly', ran: false, reason: 'mode' });
  });

  it('a global command that allows the mode runs', () => {
    initStore(previewState());
    press('l', { alt: true });
    expect(ran).toEqual(['test.anyMode']);
  });

  it('back in idle, ArrowUp runs the global command again', () => {
    initStore(previewState());
    press('ArrowUp');
    initStore(createInitialState());
    press('ArrowUp');
    expect(ran).toEqual(['test.previewUp', 'test.globalUp']);
    expect(getState().mode.kind).toBe('idle');
  });
});

describe('a command with a context but no defaults (AC8, R3.9)', () => {
  it('Alt+j runs the global command in idle and the preview command in a preview', () => {
    store.apply({ 'test.previewOnly': ['Alt+j'] });
    press('j', { alt: true });
    expect(ran).toEqual(['test.altJ']);
    initStore(previewState());
    press('j', { alt: true });
    expect(ran).toEqual(['test.altJ', 'test.previewOnly']);
  });
});

describe('stopping', () => {
  it('a stopped dispatcher runs nothing', () => {
    stop();
    press('ArrowUp');
    expect(ran).toEqual([]);
    stop = startDispatcher({ bindings: store });
  });
});

describe('notices sent during a run are kept (round 1)', () => {
  beforeEach(() => {
    installUiPort(createAppUiPort({ notify: (message) => setFeedback({ message }) }));
  });
  afterEach(() => {
    installUiPort(createNullUiPort()); // the port the file started with
  });

  it('a command that notifies and succeeds leaves its notice in the feedback', () => {
    registry.register({
      id: 'test.notifies',
      name: 'Notifies',
      description: 'test',
      category: 'Test',
      defaultKeys: ['Alt+m'],
      isEnabled: () => true,
      run: (ctx) => ctx.ui.notify('x'),
    });
    press('m', { alt: true });
    expect(getFeedback().last).toMatchObject({ id: 'test.notifies', ran: true });
    expect(getFeedback().message).toBe('x');
  });

  it('u t keeps the prefs-save notice when localStorage.setItem throws', () => {
    const stopSaver = startPrefsSaver({
      getPrefs: () => getState().prefs,
      subscribe,
      storage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('full');
        },
      },
      notify: (message) => setFeedback({ message }),
    });
    const before = getState().project.settings.units;
    press('u');
    press('t');
    stopSaver();
    expect(getState().project.settings.units).not.toBe(before);
    expect(getFeedback().message).toContain('Preferences could not be saved');
  });
});

describe('bad arguments show the parse error (round 1)', () => {
  it('a command whose parseArgs throws shows "<name>: <error text>"', () => {
    registry.register({
      id: 'test.badArgs',
      name: 'Bad args',
      description: 'test',
      category: 'Test',
      parseArgs: () => {
        throw new Error('count must be positive');
      },
      isEnabled: () => true,
      run: () => {},
    });
    const events: { message?: string }[] = [];
    const off = registry.onRun((e) => events.push(e));
    registry.run('test.badArgs', {}, 'test');
    off();
    expect(events[0]?.message).toBe('count must be positive');
    expect(getFeedback().message).toBe('Bad args: count must be positive');
  });

  it('prefs.setGestures with invalid input shows its error', () => {
    const r = registry.run('prefs.setGestures', { gesture: 'nope', chords: [] }, 'keyboard');
    expect(r.reason).toBe('bad-args');
    expect(getFeedback().message).toBe(`Set mouse gesture: ${r.message}`);
  });
});
