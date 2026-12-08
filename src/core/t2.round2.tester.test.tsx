// Independent tester cases for T2 round 2 (architect required changes 1-6).
import { ESLint } from 'eslint';
import fs from 'node:fs';
import path from 'node:path';
import { useState } from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createContext } from './context';
import * as history from './history';
import { createInitialState } from './state';
import { getState, initStore, shallowEqual, useAppState } from './store';

const root = path.resolve(import.meta.dirname, '../..');

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
});
afterEach(() => vi.restoreAllMocks());

describe('1 useAppState equality-aware selection', () => {
  it('(a) selector closing over local state follows the local state and the store', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    let setKey!: (k: 'dialog' | 'tool') => void;
    function C() {
      const [key, set] = useState<'dialog' | 'tool'>('tool');
      setKey = set;
      const v = useAppState((s) => s[key]);
      return <span data-testid="v">{String(v)}</span>;
    }
    const { getByTestId } = render(<C />);
    expect(getByTestId('v').textContent).toBe('select');
    act(() => setKey('dialog'));
    expect(getByTestId('v').textContent).toBe('null');
    act(() => setKey('tool'));
    expect(getByTestId('v').textContent).toBe('select');
    expect(err).not.toHaveBeenCalled();
  });

  it('(b) primitive selector: no extra renders for unrelated writes, one for tool change', () => {
    let renders = 0;
    const sel = (s: ReturnType<typeof getState>) => s.tool;
    function C() {
      renders++;
      return <span data-testid="t">{useAppState(sel)}</span>;
    }
    const { getByTestId } = render(<C />);
    const base = renders;
    const ctx = createContext();
    act(() => ctx.setSelection([]));
    act(() => ctx.setPrefs({}));
    expect(renders).toBe(base);
    act(() => ctx.setTool('drawBox'));
    expect(renders).toBe(base + 1);
    expect(getByTestId('t').textContent).toBe('drawBox');
  });

  it('(c) shallowEqual object selector skips unrelated writes', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    let renders = 0;
    const sel = (s: ReturnType<typeof getState>) => ({ tool: s.tool });
    function C() {
      renders++;
      return <span data-testid="t">{useAppState(sel, shallowEqual).tool}</span>;
    }
    const { container } = render(<C />);
    const base = renders;
    const ctx = createContext();
    act(() => ctx.setSelection([]));
    expect(renders).toBe(base);
    act(() => ctx.setTool('drawBox'));
    expect(container.textContent).toBe('drawBox');
    expect(renders).toBeGreaterThan(base);
    expect(err).not.toHaveBeenCalled();
  });

  it('(d) object selector without isEqual: no loop, no console.error', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sel = (s: ReturnType<typeof getState>) => ({ tool: s.tool });
    function C() {
      return <span>{useAppState(sel).tool}</span>;
    }
    const { container } = render(<C />);
    act(() => createContext().setTool('drawBox'));
    expect(container.textContent).toBe('drawBox');
    expect(err).not.toHaveBeenCalled();
  });

  it('shallowEqual semantics', () => {
    expect(shallowEqual({ a: 1 }, { a: 1 })).toBe(true);
    expect(shallowEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(shallowEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(shallowEqual({ a: undefined }, { b: undefined })).toBe(false);
    expect(shallowEqual({ a: {} }, { a: {} })).toBe(false);
    expect(shallowEqual([1, 2], [1, 2])).toBe(true);
    expect(shallowEqual([1, 2], [1, 3])).toBe(false);
    expect(shallowEqual([], {})).toBe(false);
    expect(shallowEqual(null, {})).toBe(false);
    expect(shallowEqual(NaN, NaN)).toBe(true);
  });
});

describe('2 dead history API removed', () => {
  it('push, takeUndo and takeRedo are not exported', () => {
    const h = history as Record<string, unknown>;
    expect(h.push).toBeUndefined();
    expect(h.takeUndo).toBeUndefined();
    expect(h.takeRedo).toBeUndefined();
    expect(typeof h.record).toBe('function');
  });
});

describe('3 freeze before record', () => {
  it('Float32Array result throws; a following valid transact still works as step 1', () => {
    const ctx = createContext();
    const hist = vi.fn();
    history.onHistoryChange(hist);
    const before = getState();
    expect(() =>
      ctx.transact('bad', (m) => ({ ...m, x: new Float32Array(2) }) as typeof m),
    ).toThrow(TypeError);
    expect(getState()).toBe(before);
    expect(history.undoDepth()).toBe(0);
    expect(history.canUndo()).toBe(false);
    expect(hist).not.toHaveBeenCalled();
    ctx.transact('ok', (m) => ({ ...m, northAngle: 7 }));
    expect(history.undoDepth()).toBe(1);
    expect(getState().project.model.northAngle).toBe(7);
  });

  it('JSDoc documents plain-data state and freeze-in-place', () => {
    const state = fs.readFileSync(path.join(root, 'src/core/state.ts'), 'utf8');
    const context = fs.readFileSync(path.join(root, 'src/core/command.ts'), 'utf8');
    expect(state).toMatch(/typed array/i);
    expect(state).toMatch(/Map/);
    expect(context).toMatch(/frozen in place/i);
  });
});

describe('4 rule B dynamic import', () => {
  const eslint = new ESLint({ cwd: root });
  const ids = async (code: string, file: string) => {
    const [r] = await eslint.lintText(code, { filePath: path.join(root, file) });
    return r?.messages.map((m) => m.ruleId) ?? [];
  };
  for (const mod of ['store', 'history', 'context', 'context.ts', 'store.js']) {
    it(`import('../core/${mod}') in src/ui and src/canvas is rejected`, async () => {
      const code = `export async function f() {\n  return await import('../core/${mod}');\n}\n`;
      expect(await ids(code, 'src/ui/Z.tsx')).toContain('no-restricted-syntax');
      expect(await ids(code, 'src/canvas/Z.ts')).toContain('no-restricted-syntax');
    });
  }
  it('lazy loading other modules and static allowed imports still pass', async () => {
    const ok = "export async function f() {\n  return await import('../core/registry');\n}\n";
    expect(await ids(ok, 'src/ui/Z.tsx')).not.toContain('no-restricted-syntax');
    const ok2 = "import { getState } from '../core/store';\nvoid getState;\n";
    expect(await ids(ok2, 'src/ui/Z.tsx')).toEqual([]);
  });
  it('feature commands.ts may still import() the internals', async () => {
    const code = "export async function f() {\n  return await import('../../core/context');\n}\n";
    expect(await ids(code, 'src/features/x/commands.ts')).not.toContain('no-restricted-syntax');
  });
});

describe('5 owner guide check 6', () => {
  it('no longer promises a TypeError; checks value and Object.isFrozen', () => {
    const g = fs.readFileSync(path.join(root, 'docs/tasks/t_2885824d/OWNER_GUIDE.md'), 'utf8');
    expect(g).toMatch(/Object\.isFrozen/);
    expect(g).toMatch(/northAngle = 5/);
  });
});

describe('6 tester file names', () => {
  it('tester files end in .tester.test.ts(x); no old names', () => {
    const files = fs.readdirSync(path.join(root, 'src/core'));
    expect(files).toContain('t2.tester.test.ts');
    expect(files).toContain('t2.round1.tester.test.tsx');
    expect(files.filter((f) => /^tester\./.test(f))).toEqual([]);
  });
});
