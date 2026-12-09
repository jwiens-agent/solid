// Tester cases for T16 keymap.apply (card t_d58c789d). Independent of the developer's tests.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { initStore } from '../../core/store';
import { formatSequence } from '@solid/keymap';
import { bindings } from '../../keyboard/bindings';

const keysOf = (id: string) =>
  bindings
    .bindings()
    .filter((b) => b.command === id)
    .map((b) => formatSequence(b.keys));

describe('keymap.apply', () => {
  beforeAll(() => registerAll());
  beforeEach(() => {
    initStore(createInitialState());
    bindings.apply({});
  });

  it('applies valid overrides', () => {
    const r = registry.run('keymap.apply', { overrides: { 'edit.undo': ['u n'] } }, 'test');
    expect(r.ran).toBe(true);
    expect(keysOf('edit.undo')).toEqual(['u n']);
  });

  it('refuses bad key text, names the command, changes nothing', () => {
    bindings.apply({ 'edit.undo': ['u n'] });
    const r = registry.run('keymap.apply', { overrides: { 'edit.redo': ['Ctrl+??'] } }, 'test');
    expect(r.ran).toBe(false);
    expect(r).toMatchObject({ reason: 'bad-args' });
    expect(JSON.stringify(r)).toContain('edit.redo');
    expect(keysOf('edit.undo')).toEqual(['u n']);
    expect(keysOf('edit.redo')).not.toContain('Ctrl+??');
  });

  it('is disabled without arguments and rejects unknown fields and non-objects', () => {
    expect(registry.run('keymap.apply', undefined, 'test')).toMatchObject({
      ran: false,
      reason: 'disabled',
    });
    expect(registry.run('keymap.apply', { overrides: {}, extra: 1 }, 'test').ran).toBe(false);
    expect(registry.run('keymap.apply', { overrides: [] }, 'test').ran).toBe(false);
    expect(registry.run('keymap.apply', 'x', 'test').ran).toBe(false);
  });

  it('an empty override list unbinds a command; empty overrides restore defaults', () => {
    registry.run('keymap.apply', { overrides: { 'edit.undo': [] } }, 'test');
    expect(keysOf('edit.undo')).toEqual([]);
    registry.run('keymap.apply', { overrides: {} }, 'test');
    expect(keysOf('edit.undo')).toEqual(['Ctrl+z']);
  });
});
