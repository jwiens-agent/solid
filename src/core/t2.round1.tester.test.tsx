// Independent tester cases for T2 round 1 (architect required changes 1-5).
import { ESLint } from 'eslint';
import path from 'node:path';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Command } from './command';
import { createContext, redo, undo } from './context';
import * as history from './history';
import { createRegistry } from './registry';
import { createInitialState } from './state';
import * as store from './store';
import { getState, initStore, useAppState } from './store';

const mk = (id: string, extra: Partial<Command> = {}): Command => ({
  id,
  name: id,
  description: id,
  category: 'T',
  isEnabled: () => true,
  run: () => {},
  ...extra,
});

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
});
afterEach(() => vi.restoreAllMocks());

describe('1 useAppState', () => {
  it('object selector: no console.error, stable between renders, updates on change', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const seen: unknown[] = [];
    let renders = 0;
    // A stable selector identity: an inline selector gets a fresh value per render (round 2 contract).
    const selector = (s: ReturnType<typeof getState>) => ({ tool: s.tool });
    function C() {
      renders++;
      const v = useAppState(selector);
      seen.push(v);
      return <span data-testid="t">{v.tool}</span>;
    }
    const { getByTestId, rerender } = render(<C />);
    rerender(<C />);
    expect(seen[0]).toBe(seen[1]);
    const before = renders;
    act(() => createContext().setTool('drawBox'));
    expect(getByTestId('t').textContent).toBe('drawBox');
    expect(renders).toBeGreaterThan(before);
    expect(err).not.toHaveBeenCalled();
    expect(getState()).toBe(getState());
  });
});

describe('2 deep freeze', () => {
  it('in-place write in transact throws and nothing changes', () => {
    const ctx = createContext();
    const state = getState();
    let storeCalls = 0;
    let histCalls = 0;
    const u1 = store.subscribe(() => storeCalls++);
    const u2 = history.onHistoryChange(() => histCalls++);
    expect(() =>
      ctx.transact('bad', (m) => {
        (m as { northAngle: number }).northAngle = 9;
        return m;
      }),
    ).toThrow(TypeError);
    expect(getState()).toBe(state);
    expect(getState().project.model.northAngle).toBe(0);
    expect(history.undoDepth()).toBe(0);
    expect(storeCalls + histCalls).toBe(0);
    u1();
    u2();
  });

  it('nested writes throw; undo/redo restore identical frozen model', () => {
    const ctx = createContext();
    expect(() => {
      (getState().project.model.site as { name: string | null }).name = 'x';
    }).toThrow(TypeError);
    expect(() => {
      (getState().selection as unknown[]).push(1);
    }).toThrow(TypeError);
    expect(() => {
      (getState() as { tool: string }).tool = 'x';
    }).toThrow(TypeError);
    const m0 = getState().project.model;
    ctx.transact('a', (m) => ({ ...m, northAngle: 5 }));
    const m1 = getState().project.model;
    expect(Object.isFrozen(m1)).toBe(true);
    expect(undo()).toBe(true);
    expect(getState().project.model).toBe(m0);
    expect(redo()).toBe(true);
    expect(getState().project.model).toBe(m1);
    expect(Object.isFrozen(getState().project.model.site)).toBe(true);
  });
});

describe('3b read-only predicates', () => {
  it('write in predicate throws naming the command on both paths; state unchanged', () => {
    const r = createRegistry();
    r.register(
      mk('p.bad', {
        isEnabled: (ctx) => {
          ctx.setTool('drawBox');
          return true;
        },
      }),
    );
    expect(() => r.isEnabled('p.bad')).toThrow(/p\.bad/);
    expect(() => r.run('p.bad')).toThrow(/p\.bad/);
    expect(getState().tool).not.toBe('drawBox');
    r.register(
      mk('p.read', { isEnabled: (ctx) => ctx.state.tool === getState().tool && !!ctx.ui }),
    );
    expect(r.isEnabled('p.read')).toBe(true);
  });
});

describe('4 shared args', () => {
  it('isEnabled false on parse failure, run bad-args; parsed and omitted ok', () => {
    const r = createRegistry();
    const seen: unknown[] = [];
    r.register(
      mk('a.n', {
        parseArgs: (raw: unknown) => {
          const n = Number(raw);
          if (Number.isNaN(n)) throw new Error('not a number');
          return { n };
        },
        isEnabled: (_c, a: unknown) => {
          seen.push(a);
          return true;
        },
        run: (_c, a: unknown) => {
          seen.push(a);
        },
      } as Partial<Command>),
    );
    expect(r.isEnabled('a.n', '42')).toBe(true);
    expect(r.run('a.n', '42')).toMatchObject({ ran: true });
    expect(seen).toEqual([{ n: 42 }, { n: 42 }, { n: 42 }]); // isEnabled, run's predicate check, run
    expect(r.isEnabled('a.n', 'abc')).toBe(false);
    expect(r.run('a.n', 'abc')).toMatchObject({
      ran: false,
      reason: 'bad-args',
      message: 'not a number',
    });
    expect(r.isEnabled('a.n')).toBe(true);
  });
});

describe('5 commit before notify', () => {
  const probe = () => [getState().project.model.northAngle, history.canUndo(), history.canRedo()];
  it('history and store listeners see committed state for transact, undo, redo', () => {
    const ctx = createContext();
    const h: unknown[] = [];
    const s: unknown[] = [];
    const u1 = history.onHistoryChange(() => h.push(probe()));
    const u2 = store.subscribe(() => s.push(probe()));
    ctx.transact('t', (m) => ({ ...m, northAngle: 42 }));
    undo();
    redo();
    const expected = [
      [42, true, false],
      [0, false, true],
      [42, true, false],
    ];
    expect(h).toEqual(expected);
    expect(s).toEqual(expected);
    u1();
    u2();
  });
  it('throwing history listener in undo leaves state and stacks consistent', () => {
    const ctx = createContext();
    ctx.transact('t', (m) => ({ ...m, northAngle: 42 }));
    const u = history.onHistoryChange(() => {
      throw new Error('boom');
    });
    try {
      undo();
    } catch {
      /* listener errors may propagate */
    }
    u();
    expect(getState().project.model.northAngle).toBe(0);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(true);
  });
});

describe('3a rule B lint', () => {
  const root = path.resolve(import.meta.dirname, '../..');
  const eslint = new ESLint({ cwd: root });
  const ids = async (code: string, file: string) => {
    const [r] = await eslint.lintText(code, { filePath: path.join(root, file) });
    return r?.messages.map((m) => m.ruleId) ?? [];
  };
  it('ui cannot import context internals, canvas neither; installUiPort and features ok', async () => {
    expect(
      await ids(
        "import { createContext } from '../core/context';\nvoid createContext;\n",
        'src/ui/Z.ts',
      ),
    ).toContain('no-restricted-imports');
    expect(
      await ids("import { undo } from '../core/context';\nvoid undo;\n", 'src/canvas/Z.ts'),
    ).toContain('no-restricted-imports');
    expect(
      await ids(
        "import { installUiPort } from '../core/context';\nvoid installUiPort;\n",
        'src/ui/Z.ts',
      ),
    ).not.toContain('no-restricted-imports');
    expect(
      await ids(
        "import { createContext, undo } from '../../core/context';\nvoid createContext;\nvoid undo;\n",
        'src/features/x/commands.ts',
      ),
    ).not.toContain('no-restricted-imports');
  });
});
