// Independent tester cases for T2 (PLAN T2 acceptance criteria 1-8).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Model } from '../model/types';
import type { Command, RunEvent } from './command';
import { createContext, redo, undo } from './context';
import * as history from './history';
import { registry as appRegistry, createRegistry } from './registry';
import { registerAll } from './registerAll';
import { createInitialState, emptyModel, type SelectionItem } from './state';
import { getState, initStore } from './store';
import '../features/edit/commands';

const sel = (roomId: string): SelectionItem => ({ kind: 'room', roomId });
const mk = (id: string, extra: Partial<Command> = {}): Command => ({
  id,
  name: id,
  description: `d ${id}`,
  category: 'T',
  isEnabled: () => true,
  run: () => {},
  ...extra,
});
const addRoom = (m: Model, id: string): Model => ({
  ...m,
  rooms: [
    ...m.rooms,
    { id, name: id, x: 0, y: 0, width: 1, depth: 1, base: 0, height: 3, typeOverrides: {} },
  ],
});

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
});

describe('AC1 registry', () => {
  it('duplicate id throws; list has metadata; failures carry reasons; onRun reports', () => {
    const r = createRegistry();
    r.register(mk('a.b', { keyContext: 'preview' }));
    r.register(mk('a.off', { isEnabled: () => false }));
    r.register(
      mk('a.args', {
        parseArgs: (raw) => {
          if (typeof raw !== 'number') throw new Error('nope');
          return raw;
        },
      }),
    );
    expect(() => r.register(mk('a.b'))).toThrow(/already registered/);
    const l = r.list().find((c) => c.id === 'a.b')!;
    expect(l).toMatchObject({
      name: 'a.b',
      description: 'd a.b',
      category: 'T',
      keyContext: 'preview',
    });
    expect(r.list().find((c) => c.id === 'a.off')!.keyContext).toBe('global');
    const events: RunEvent[] = [];
    r.onRun((e) => events.push(e));
    expect(r.run('zzz')).toEqual({ ran: false, reason: 'unknown' });
    expect(r.run('a.off')).toEqual({ ran: false, reason: 'disabled' });
    const bad = r.run('a.args', 'x');
    expect(bad).toMatchObject({ ran: false, reason: 'bad-args', message: 'nope' });
    expect(r.run('a.args', 5, 'toolbar')).toEqual({ ran: true });
    expect(events.at(-1)).toEqual({
      id: 'a.args',
      args: 5,
      source: 'toolbar',
      ran: true,
      reason: undefined,
    });
    expect(events).toHaveLength(4);
  });
});

describe('AC2/AC8 undo history', () => {
  it('step semantics, exact object identity, redo clearing, no-op, cap, clear, northAngle', () => {
    const c = createContext();
    const m0 = getState().project.model;
    c.transact('a', (m) => addRoom(m, 'r1'), { selectionAfter: [sel('r1')] });
    const m1 = getState().project.model;
    c.transact('b', (m) => addRoom(m, 'r2'), { selectionAfter: [sel('r2')] });
    const m2 = getState().project.model;
    expect(history.undoDepth()).toBe(2);
    c.transact('noop', (m) => ({ ...m }));
    expect(history.undoDepth()).toBe(2);
    undo();
    expect(getState().project.model).toBe(m1);
    expect(getState().selection).toEqual([sel('r1')]);
    redo();
    expect(getState().project.model).toBe(m2);
    expect(getState().selection).toEqual([sel('r2')]);
    undo();
    c.transact('c', (m) => addRoom(m, 'r3'));
    expect(history.canRedo()).toBe(false);
    undo();
    undo();
    expect(getState().project.model).toBe(m0);
    history.clear();
    expect(history.canUndo() || history.canRedo()).toBe(false);

    for (let i = 0; i < 510; i++) c.transact(`n${i}`, (m) => ({ ...m, northAngle: i + 1 }));
    expect(history.undoDepth()).toBe(500);
    expect(history.undoLabel()).toBe('n509');
    for (let i = 0; i < 600; i++) undo();
    expect(getState().project.model.northAngle).toBe(10); // oldest 10 steps dropped
  });
  it('northAngle only change is one step and undo restores 0', () => {
    expect(getState().project.model).toEqual(emptyModel());
    createContext().transact('north', (m) => ({ ...m, northAngle: 45 }));
    expect(history.undoDepth()).toBe(1);
    undo();
    expect(getState().project.model.northAngle).toBe(0);
  });
});

describe('AC3 no-argument rule', () => {
  it('every registered command runs with no args without throwing', () => {
    registerAll();
    expect(appRegistry.list().length).toBeGreaterThanOrEqual(2);
    for (const c of appRegistry.list()) {
      initStore(createInitialState());
      expect(() => appRegistry.run(c.id)).not.toThrow();
    }
    const ids = appRegistry.list().map((c) => c.id);
    expect(ids).toContain('edit.undo');
    expect(ids).toContain('edit.redo');
  });
});

describe('AC6 mode guard', () => {
  it('blocks default commands in pastePreview; opt-in runs; setMode is not a step', () => {
    const r = createRegistry();
    const ran = vi.fn();
    r.register(mk('m.def', { run: ran }));
    r.register(mk('m.both', { run: ran, modes: ['idle', 'pastePreview'] }));
    createContext().setMode({
      kind: 'pastePreview',
      session: {} as never,
    });
    expect(history.undoDepth()).toBe(0);
    expect(r.run('m.def')).toEqual({ ran: false, reason: 'mode' });
    expect(r.isEnabled('m.def')).toBe(false);
    expect(r.run('m.both').ran).toBe(true);
    createContext().setMode({ kind: 'idle' });
    expect(r.run('m.def').ran).toBe(true);
    expect(r.run('m.both').ran).toBe(true);
    expect(ran).toHaveBeenCalledTimes(3);
  });
});

describe('AC7 settings/prefs/clipboard', () => {
  it('setProjectSettings writes both; setPrefs only prefs; none add steps', () => {
    const c = createContext();
    c.setProjectSettings({ units: 'SI' });
    expect(getState().project.settings.units).toBe('SI');
    expect(getState().prefs.units).toBe('SI');
    c.setPrefs({ units: 'IP' });
    expect(getState().project.settings.units).toBe('SI');
    expect(getState().prefs.units).toBe('IP');
    c.setClipboard({} as never);
    expect(getState().clipboard).not.toBeNull();
    expect(history.undoDepth()).toBe(0);
  });
  it('DialogId project and UiPort default are usable', () => {
    const c = createContext();
    expect(() => c.ui.openDialog('project')).not.toThrow();
  });
});
