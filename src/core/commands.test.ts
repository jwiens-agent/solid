import { beforeEach, describe, expect, it } from 'vitest';
import { registerAll } from './registerAll';
import { registry } from './registry';
import { createInitialState } from './state';
import { getState, initStore, subscribe } from './store';
import * as history from './history';
import { createContext } from './context';
import { installTestHook } from '../testing/hook';

registerAll();

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
});

describe('registered commands', () => {
  it('registerAll loads the feature command files', () => {
    expect(registerAll()).toBeGreaterThanOrEqual(1);
    expect(registry.get('edit.undo')).toBeDefined();
    expect(registry.get('edit.redo')).toBeDefined();
  });

  it('every registered command has the metadata R2.1 needs', () => {
    for (const c of registry.list()) {
      expect(c.id).toMatch(/^[a-z][A-Za-z0-9]*\.[a-z][A-Za-z0-9.]*$/);
      expect(c.name).not.toBe('');
      expect(c.description).not.toBe('');
      expect(c.category).not.toBe('');
      expect(c.keyContext).not.toBe('');
      expect(c.modes.length).toBeGreaterThan(0);
    }
  });

  it('runs every registered command with no arguments against the initial state without throwing', () => {
    for (const c of registry.list()) {
      initStore(createInitialState());
      history.clear();
      expect(() => registry.run(c.id, undefined, 'test'), c.id).not.toThrow();
    }
  });

  it('edit.undo and edit.redo have their default keys', () => {
    expect(registry.get('edit.undo')?.defaultKeys).toEqual(['Ctrl+Z']);
    expect(registry.get('edit.redo')?.defaultKeys).toEqual(['Ctrl+Y', 'Ctrl+Shift+Z']);
  });

  it('edit.undo and edit.redo undo and redo a model change', () => {
    expect(registry.isEnabled('edit.undo')).toBe(false);
    expect(registry.run('edit.undo')).toEqual({ ran: false, reason: 'disabled' });
    createContext().transact('North', (m) => ({ ...m, northAngle: 45 }));
    expect(registry.isEnabled('edit.undo')).toBe(true);
    expect(registry.run('edit.undo', undefined, 'keyboard').ran).toBe(true);
    expect(getState().project.model.northAngle).toBe(0);
    expect(registry.isEnabled('edit.redo')).toBe(true);
    expect(registry.run('edit.redo').ran).toBe(true);
    expect(getState().project.model.northAngle).toBe(45);
    expect(registry.run('edit.redo').reason).toBe('disabled');
  });
});

describe('store', () => {
  it('notifies subscribers on change and stops after unsubscribe', () => {
    let n = 0;
    const off = subscribe(() => n++);
    createContext().setTool('drawBox');
    expect(n).toBe(1);
    expect(getState().tool).toBe('drawBox');
    off();
    createContext().setTool('select');
    expect(n).toBe(1);
  });

  it('keeps state immutable: a change makes a new state object', () => {
    const before = getState();
    createContext().setSelection([{ kind: 'room', roomId: 'a' }]);
    expect(getState()).not.toBe(before);
    expect(before.selection).toEqual([]);
  });
});

describe('test hook', () => {
  it('exposes run, state, commands and log on window.__solid', () => {
    const hook = installTestHook();
    expect(window.__solid).toBe(hook);
    expect(hook.state()).toBe(getState());
    const ids = hook.commands().map((c) => c.id);
    expect(ids).toContain('edit.undo');
    expect(hook.commands().find((c) => c.id === 'edit.undo')).toMatchObject({
      keyContext: 'global',
      modes: ['idle'],
      defaultKeys: ['Ctrl+Z'],
    });
    expect(hook.run('edit.undo')).toEqual({ ran: false, reason: 'disabled' });
    expect(hook.log().at(-1)).toMatchObject({ id: 'edit.undo', source: 'test', ran: false });
  });
});
