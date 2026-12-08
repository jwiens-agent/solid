import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Command, RunEvent } from './command';
import { createContext } from './context';
import * as history from './history';
import { createRegistry } from './registry';
import { createInitialState } from './state';
import { getState, initStore } from './store';

function cmd(id: string, extra: Partial<Command> = {}): Command {
  return {
    id,
    name: id,
    description: `Test command ${id}.`,
    category: 'Test',
    isEnabled: () => true,
    run: () => {},
    ...extra,
  };
}

const previewMode = () => ({
  kind: 'pastePreview' as const,
  session: {
    strategy: 'adjacent',
    payload: {
      format: 'solid-clipboard' as const,
      version: 1 as const,
      rooms: [],
      bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
    },
    state: null,
  },
});

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
});

describe('registry basics (R2.1, R2.4)', () => {
  it('throws when an id is registered twice', () => {
    const r = createRegistry();
    r.register(cmd('a.b'));
    expect(() => r.register(cmd('a.b'))).toThrow(/already registered/);
  });

  it('list() returns id, name, description, category and key context, with defaults', () => {
    const r = createRegistry();
    r.register(cmd('a.one'));
    r.register(cmd('a.two', { keyContext: 'pastePreview', modes: ['idle', 'pastePreview'] }));
    const list = r.list();
    expect(list.map((c) => c.id)).toEqual(['a.one', 'a.two']);
    expect(list[0]).toMatchObject({
      id: 'a.one',
      name: 'a.one',
      description: 'Test command a.one.',
      category: 'Test',
      keyContext: 'global',
      modes: ['idle'],
    });
    expect(list[1]?.keyContext).toBe('pastePreview');
    expect(r.get('a.two')?.modes).toEqual(['idle', 'pastePreview']);
    expect(r.get('missing')).toBeUndefined();
  });

  it('returns ran: false with reason unknown for an unknown id', () => {
    const r = createRegistry();
    expect(r.run('nope.nothing')).toEqual({ ran: false, reason: 'unknown' });
    expect(r.isEnabled('nope.nothing')).toBe(false);
  });

  it('returns ran: false with reason disabled and does not run', () => {
    const r = createRegistry();
    const run = vi.fn();
    r.register(cmd('a.off', { isEnabled: () => false, run }));
    expect(r.run('a.off')).toEqual({ ran: false, reason: 'disabled' });
    expect(run).not.toHaveBeenCalled();
    expect(r.isEnabled('a.off')).toBe(false);
  });

  it('runs an enabled command and passes parsed args', () => {
    const r = createRegistry();
    const run = vi.fn();
    r.register<{ n: number }>({
      ...cmd('a.num'),
      parseArgs: (raw) => {
        const n = (raw as { n?: unknown }).n;
        if (typeof n !== 'number') throw new Error('n must be a number');
        return { n };
      },
      run,
    } as Command<{ n: number }>);
    expect(r.run('a.num', { n: 3 })).toEqual({ ran: true });
    expect(run).toHaveBeenCalledWith(expect.anything(), { n: 3 });
  });

  it('returns bad-args with a message when parseArgs throws, and does not run', () => {
    const r = createRegistry();
    const run = vi.fn();
    r.register({
      ...cmd('a.num'),
      parseArgs: () => {
        throw new Error('n must be a number');
      },
      run,
    });
    expect(r.run('a.num', { n: 'x' })).toEqual({
      ran: false,
      reason: 'bad-args',
      message: 'n must be a number',
    });
    expect(run).not.toHaveBeenCalled();
  });

  it('does not call parseArgs when there are no arguments (no-argument rule)', () => {
    const r = createRegistry();
    const parseArgs = vi.fn();
    r.register({ ...cmd('a.opt'), parseArgs });
    expect(r.run('a.opt').ran).toBe(true);
    expect(parseArgs).not.toHaveBeenCalled();
  });

  it('onRun reports id, args, source and ran, also for failures, and can unsubscribe', () => {
    const r = createRegistry();
    r.register(cmd('a.ok'));
    r.register(cmd('a.off', { isEnabled: () => false }));
    const events: RunEvent[] = [];
    const off = r.onRun((e) => events.push(e));
    r.run('a.ok', { x: 1 }, 'toolbar');
    r.run('a.off', undefined, 'keyboard');
    r.run('zzz');
    expect(events).toEqual([
      { id: 'a.ok', args: { x: 1 }, source: 'toolbar', ran: true, reason: undefined },
      { id: 'a.off', args: undefined, source: 'keyboard', ran: false, reason: 'disabled' },
      { id: 'zzz', args: undefined, source: 'test', ran: false, reason: 'unknown' },
    ]);
    off();
    r.run('a.ok');
    expect(events).toHaveLength(3);
  });

  it('logs a rejected async run instead of leaving it unhandled', async () => {
    const r = createRegistry();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    r.register(cmd('a.async', { run: () => Promise.reject(new Error('boom')) }));
    expect(r.run('a.async').ran).toBe(true);
    await new Promise((res) => setTimeout(res, 0));
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('mode guard (D23)', () => {
  it('blocks a default command in pastePreview mode and isEnabled is false', () => {
    const r = createRegistry();
    const run = vi.fn();
    r.register(cmd('a.default', { run }));
    expect(r.run('a.default').ran).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);

    createContext().setMode(previewMode());
    expect(r.isEnabled('a.default')).toBe(false);
    expect(r.run('a.default')).toEqual({ ran: false, reason: 'mode' });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('runs a command with modes idle and pastePreview in both', () => {
    const r = createRegistry();
    const run = vi.fn();
    r.register(cmd('view.any', { modes: ['idle', 'pastePreview'], run }));
    expect(r.run('view.any').ran).toBe(true);
    createContext().setMode(previewMode());
    expect(r.isEnabled('view.any')).toBe(true);
    expect(r.run('view.any').ran).toBe(true);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('runs a preview-only command only in the preview', () => {
    const r = createRegistry();
    r.register(cmd('paste.cancel', { modes: ['pastePreview'], keyContext: 'pastePreview' }));
    expect(r.run('paste.cancel')).toEqual({ ran: false, reason: 'mode' });
    createContext().setMode(previewMode());
    expect(r.run('paste.cancel').ran).toBe(true);
  });

  it('setMode adds no undo step and changes only the mode', () => {
    const ctx = createContext();
    const before = getState();
    ctx.setMode(previewMode());
    expect(history.canUndo()).toBe(false);
    expect(getState().mode.kind).toBe('pastePreview');
    expect(getState().project).toBe(before.project);
    ctx.setMode({ kind: 'idle' });
    expect(getState().mode).toEqual({ kind: 'idle' });
    expect(history.canUndo()).toBe(false);
  });
});
