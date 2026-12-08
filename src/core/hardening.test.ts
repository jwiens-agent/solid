import { act, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Command } from './command';
import { createContext, redo, undo } from './context';
import * as history from './history';
import { createRegistry } from './registry';
import { createInitialState } from './state';
import { getState, initStore, replaceState, subscribe, useAppState } from './store';

const base: Pick<Command, 'name' | 'description' | 'category' | 'isEnabled' | 'run'> = {
  name: 't',
  description: 't',
  category: 'Test',
  isEnabled: () => true,
  run: () => {},
};

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useAppState with an allocating selector', () => {
  it('renders, logs no console.error, and updates after a store change', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    function Probe() {
      const v = useAppState((s) => ({ tool: s.tool }));
      return createElement('span', { 'data-testid': 'tool' }, v.tool);
    }
    render(createElement(Probe));
    expect(screen.getByTestId('tool').textContent).toBe('select');
    act(() => createContext().setTool('drawBox'));
    expect(screen.getByTestId('tool').textContent).toBe('drawBox');
    expect(errors).not.toHaveBeenCalled();
  });

  it('returns the same derived object until the state changes', () => {
    const seen: object[] = [];
    function Probe() {
      seen.push(useAppState((s) => ({ tool: s.tool })));
      return null;
    }
    const { rerender } = render(createElement(Probe));
    rerender(createElement(Probe));
    expect(seen[1]).toBe(seen[0]);
    act(() => createContext().setTool('drawBox'));
    expect(seen[seen.length - 1]).not.toBe(seen[0]);
  });
});

describe('published state is deeply frozen', () => {
  const north = (a: number) => (m: ReturnType<typeof getState>['project']['model']) => ({
    ...m,
    northAngle: a,
  });

  it('an in-place write in transact throws and changes nothing', () => {
    const ctx = createContext();
    const store = vi.fn();
    const hist = vi.fn();
    subscribe(store);
    history.onHistoryChange(hist);
    const before = getState();
    expect(() =>
      ctx.transact('bad', (m) => {
        m.northAngle = 33;
        return m;
      }),
    ).toThrow(TypeError);
    expect(getState()).toBe(before);
    expect(getState().project.model.northAngle).toBe(0);
    expect(history.undoDepth()).toBe(0);
    expect(store).not.toHaveBeenCalled();
    expect(hist).not.toHaveBeenCalled();
  });

  it('writes to nested state and selection throw', () => {
    expect(() => {
      getState().project.model.site.name = 'x';
    }).toThrow(TypeError);
    createContext().setSelection([{ kind: 'room', roomId: 'a' }]);
    expect(() => {
      getState().selection.push({ kind: 'room', roomId: 'b' });
    }).toThrow(TypeError);
    expect(() => {
      (getState().selection[0] as { roomId: string }).roomId = 'z';
    }).toThrow(TypeError);
  });

  it('undo then redo return the same frozen model object', () => {
    const ctx = createContext();
    const original = getState().project.model;
    ctx.transact('n', north(42));
    const changed = getState().project.model;
    expect(Object.isFrozen(changed)).toBe(true);
    undo();
    expect(getState().project.model).toBe(original);
    redo();
    expect(getState().project.model).toBe(changed);
  });

  it('replaceState and initStore freeze what they publish', () => {
    replaceState({ ...getState(), selection: [{ kind: 'room', roomId: 'q' }] });
    expect(Object.isFrozen(getState().selection[0])).toBe(true);
  });
});

describe('commit before notify', () => {
  const north = (a: number) => (m: ReturnType<typeof getState>['project']['model']) => ({
    ...m,
    northAngle: a,
  });
  const snap = () => [getState().project.model.northAngle, history.canUndo(), history.canRedo()];

  it('history listeners see a coherent state on transact, undo and redo', () => {
    const seen: unknown[] = [];
    history.onHistoryChange(() => seen.push(snap()));
    createContext().transact('n', north(42));
    undo();
    redo();
    expect(seen).toEqual([
      [42, true, false],
      [0, false, true],
      [42, true, false],
    ]);
  });

  it('store listeners see the stacks already updated', () => {
    const seen: unknown[] = [];
    subscribe(() => seen.push(snap()));
    createContext().transact('n', north(42));
    undo();
    redo();
    expect(seen).toEqual([
      [42, true, false],
      [0, false, true],
      [42, true, false],
    ]);
  });

  it('a throwing history listener during undo leaves state and stacks consistent', () => {
    createContext().transact('n', north(42));
    const off = history.onHistoryChange(() => {
      throw new Error('boom');
    });
    expect(() => undo()).toThrow('boom');
    off();
    expect(getState().project.model.northAngle).toBe(0);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(true);
  });
});

describe('predicates are read-only', () => {
  it('a predicate that writes throws naming the command, from isEnabled and run', () => {
    const reg = createRegistry();
    reg.register({
      ...base,
      id: 'bad.pred',
      isEnabled: (ctx) => {
        ctx.setTool('drawBox');
        return true;
      },
    });
    expect(() => reg.isEnabled('bad.pred')).toThrow(/bad\.pred/);
    expect(() => reg.run('bad.pred')).toThrow(/bad\.pred/);
    expect(getState().tool).toBe('select');
  });

  it('every write method throws, while state and ui stay readable', () => {
    const reg = createRegistry();
    const names = [
      'transact',
      'setSelection',
      'setTool',
      'setMode',
      'setProjectSettings',
      'setPrefs',
      'setClipboard',
    ] as const;
    const thrown: string[] = [];
    reg.register({
      ...base,
      id: 'ro.all',
      isEnabled: (ctx) => {
        expect(ctx.state).toBe(getState());
        expect(ctx.ui).toBeDefined();
        for (const n of names) {
          try {
            (ctx[n] as (...a: unknown[]) => void)();
          } catch (e) {
            if ((e as Error).message.includes('ro.all')) thrown.push(n);
          }
        }
        return true;
      },
    });
    expect(reg.isEnabled('ro.all')).toBe(true);
    expect(thrown).toEqual([...names]);
  });

  it('run still gets a writable context', () => {
    const reg = createRegistry();
    reg.register({ ...base, id: 'ok.run', run: (ctx) => ctx.setTool('drawBox') });
    expect(reg.run('ok.run')).toEqual({ ran: true });
    expect(getState().tool).toBe('drawBox');
  });
});

describe('shared argument preparation', () => {
  const reg = createRegistry();
  const seen: unknown[] = [];
  reg.register({
    ...base,
    id: 't.n',
    parseArgs: (raw: unknown) => {
      if (typeof raw !== 'string' || Number.isNaN(Number(raw))) throw new Error('not a number');
      return { n: Number(raw) };
    },
    isEnabled: (_ctx, args) => (args as { n: number } | undefined)?.n === 42,
    run: (_ctx, args) => {
      seen.push(args);
    },
  } as Command);

  it('parsed args agree in isEnabled and run', () => {
    expect(reg.isEnabled('t.n', '42')).toBe(true);
    expect(reg.run('t.n', '42')).toEqual({ ran: true });
    expect(seen).toEqual([{ n: 42 }]);
  });

  it('invalid args: isEnabled false, run bad-args with the message', () => {
    expect(reg.isEnabled('t.n', 'abc')).toBe(false);
    expect(reg.run('t.n', 'abc')).toEqual({
      ran: false,
      reason: 'bad-args',
      message: 'not a number',
    });
  });

  it('omitted args skip parsing in both', () => {
    expect(reg.isEnabled('t.n')).toBe(false);
    expect(reg.run('t.n')).toEqual({ ran: false, reason: 'disabled' });
  });
});
