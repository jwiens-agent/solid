// T32 round 2, tester: the architect's three table cases plus the three round-0 cases through the
// registered selection.snapToGrid command, in every selection order. Planes, partners, notice, undo.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createContext, createNullUiPort, installUiPort } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { checkSurfaceInvariants } from '../../model/invariants';
import { addRoom } from '../../model/ops';
import { deriveSurfaces } from '../../model/surfaces';

registerAll();
const notify = vi.fn();
type Rm = { id: string; x: number; y: number; width: number; depth: number };
const mk = (id: string, x: number, width: number, y = 0, depth = 3) => ({
  id,
  name: id,
  x,
  y,
  width,
  depth,
  base: 0,
  height: 3,
});
function perms<T>(a: T[]): T[][] {
  if (a.length <= 1) return [a];
  return a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
}
const run = (rooms: ReturnType<typeof mk>[], g: number, order: string[]) => {
  const base = createInitialState();
  initStore({
    ...base,
    project: { ...base.project, settings: { units: 'SI', gridSize: g, snap: true } },
  });
  createContext().transact('t', (m) => rooms.reduce((acc, r) => addRoom(acc, r), m));
  history.clear();
  notify.mockClear();
  installUiPort({ ...createNullUiPort(), notify });
  createContext().setSelection(order.map((roomId) => ({ kind: 'room' as const, roomId })));
  const res = registry.run('selection.snapToGrid', undefined, 'test');
  const model = getState().project.model;
  const planes = Object.fromEntries(
    model.rooms.map((r: Rm) => [
      r.id,
      `x[${r.x},${+(r.x + r.width).toFixed(6)}] y[${r.y},${+(r.y + r.depth).toFixed(6)}]`,
    ]),
  );
  const partners = [...deriveSurfaces(model).all]
    .filter((s) => s.partners.length)
    .map((s) => `${s.id}->${s.partners.map((p) => p.surfaceId).join('+')}`)
    .sort();
  const undo = history.undoDepth();
  const notices = notify.mock.calls.map((c) => String(c[0]));
  const before = getState().project.model;
  registry.run('selection.snapToGrid', undefined, 'test');
  const noop = getState().project.model === before && history.undoDepth() === undo;
  return {
    res,
    planes,
    partners,
    notices,
    undo,
    noop,
    inv: checkSurfaceInvariants(model),
  };
};
beforeEach(() => localStorage.clear());

interface Case {
  name: string;
  rooms: ReturnType<typeof mk>[];
  g: number;
  sel: string[];
  planes: Record<string, string>;
  partners: string[];
  notice: string[];
}
const THIN =
  'Snap to grid: Thin stopped a face short of its grid line (a room keeps at least one grid step).';
const cases: Case[] = [
  {
    name: 'F1',
    rooms: [mk('A', 0.6, 2, 0, 4.4), mk('C', 2.7, 1.3, 4.4, 2)],
    g: 1,
    sel: ['A'],
    planes: { A: 'x[1,3] y[0,4]', C: 'x[2.7,4] y[4.4,6.4]' },
    partners: [],
    notice: [],
  },
  {
    name: 'Q25',
    rooms: [mk('A', 0, 4.6), mk('B', 4.6, 1), mk('Thin', 5.6, 1.2)],
    g: 1,
    sel: ['A', 'B'],
    planes: { A: 'x[0,4.8] y[0,3]', B: 'x[4.8,5.8] y[0,3]', Thin: 'x[5.8,6.8] y[0,3]' },
    partners: ['A:east->B:west', 'B:east->Thin:west', 'B:west->A:east', 'Thin:west->B:east'],
    notice: [THIN],
  },
  {
    name: 'thin room',
    rooms: [mk('A', 0.1, 0.2), mk('B', 0.3, 1.8)],
    g: 1,
    sel: ['A', 'B'],
    planes: { A: 'x[0,1] y[0,3]', B: 'x[1,2] y[0,3]' },
    partners: ['A:east->B:west', 'B:west->A:east'],
    notice: [],
  },
  {
    name: 'r0 chain',
    rooms: [mk('A', 0, 4.6), mk('B', 4.6, 1), mk('C', 5.6, 1)],
    g: 1,
    sel: ['A', 'B', 'C'],
    planes: { A: 'x[0,5] y[0,3]', B: 'x[5,6] y[0,3]', C: 'x[6,7] y[0,3]' },
    partners: ['A:east->B:west', 'B:east->C:west', 'B:west->A:east', 'C:west->B:east'],
    notice: [],
  },
  {
    name: 'r0 overlap',
    rooms: [mk('A', 0, 4.6, 0.6, 2), mk('B', 4.6, 1.2, 0.7, 0.2)],
    g: 1,
    sel: ['A', 'B'],
    planes: { A: 'x[0,5] y[1,3]', B: 'x[5,6] y[1,2]' },
    partners: ['A:east->B:west', 'B:west->A:east'],
    notice: [],
  },
  {
    name: 'r0 closet',
    rooms: [mk('A', 0.1, 3.1), mk('B', 3.2, 0.5), mk('C', 3.7, 3)],
    g: 0.5,
    sel: ['A', 'B', 'C'],
    planes: { A: 'x[0,3] y[0,3]', B: 'x[3,3.5] y[0,3]', C: 'x[3.5,6.5] y[0,3]' },
    partners: ['A:east->B:west', 'B:east->C:west', 'B:west->A:east', 'C:west->B:east'],
    notice: [],
  },
];

describe('T32 round 2 tester: table cases, every selection order', () => {
  for (const c of cases) {
    for (const order of perms(c.sel)) {
      it(`${c.name} order ${order.join(',')}`, () => {
        const r = run(c.rooms, c.g, order);
        console.log(
          `TABLE|${c.name}|${order.join(',')}|${JSON.stringify(r.planes)}|${r.partners.join(' ')}|${JSON.stringify(r.notices)}|undo=${r.undo}|noop=${r.noop}`,
        );
        expect(r.res).toEqual({ ran: true });
        expect(r.planes).toEqual(c.planes);
        expect(r.partners).toEqual(c.partners);
        expect(r.notices).toEqual(c.notice);
        expect(r.undo).toBe(1);
        expect(r.noop).toBe(true);
        expect(r.inv).toEqual([]);
      });
    }
  }
});
