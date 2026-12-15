// T32 round 1, tester: the architect's three probes through the registered selection.snapToGrid
// command, in every selection order. Written independently of commands.test.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createContext, createNullUiPort, installUiPort } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { snapRoomsToGrid } from '../../model/gridSnap';
import { checkSurfaceInvariants } from '../../model/invariants';
import { addRoom } from '../../model/ops';
import { deriveSurfaces } from '../../model/surfaces';

registerAll();
const notify = vi.fn();
type R = { id: string; x: number; y: number; width: number; depth: number };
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
const snap = (rooms: ReturnType<typeof mk>[], g: number, order: string[]) => {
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
    model.rooms.map((r: R) => [
      r.id,
      `x[${r.x},${+(r.x + r.width).toFixed(6)}] y[${r.y},${+(r.y + r.depth).toFixed(6)}]`,
    ]),
  );
  const partners = [...deriveSurfaces(model).all]
    .filter((s) => s.partners.length)
    .map((s) => `${s.id}->${s.partners.map((p) => p.surfaceId).join('+')}`)
    .sort();
  const depth1 = history.undoDepth();
  const before = getState().project.model;
  registry.run('selection.snapToGrid', undefined, 'test');
  const noop = getState().project.model === before && history.undoDepth() === depth1;
  return {
    res,
    planes,
    partners,
    notices: notify.mock.calls.map((c) => String(c[0])),
    undo: depth1,
    noop,
    inv: checkSurfaceInvariants(model),
  };
};
beforeEach(() => localStorage.clear());

const cases: [string, ReturnType<typeof mk>[], number, string[]][] = [
  ['chain', [mk('A', 0, 4.6), mk('B', 4.6, 1), mk('C', 5.6, 1)], 1, ['A', 'B', 'C']],
  ['overlap', [mk('A', 0, 4.6, 0.6, 2), mk('B', 4.6, 1.2, 0.7, 0.2)], 1, ['A', 'B']],
  ['closet', [mk('A', 0.1, 3.1), mk('B', 3.2, 0.5), mk('C', 3.7, 3)], 0.5, ['A', 'B', 'C']],
];
describe('architect probes, every selection order', () => {
  for (const [name, rooms, g, ids] of cases) {
    const results: string[] = [];
    for (const order of perms(ids)) {
      it(`${name} ${order.join(',')}`, () => {
        const r = snap(rooms, g, order);
        results.push(JSON.stringify({ planes: r.planes, partners: r.partners }));
        console.log(
          `PROBE ${name} order=${order.join(',')} planes=${JSON.stringify(r.planes)} partners=${r.partners.join(' ')} notices=${JSON.stringify(r.notices)} undo=${r.undo} noop=${r.noop}`,
        );
        expect(r.res).toEqual({ ran: true });
        expect(r.notices).toEqual([]);
        expect(r.undo).toBe(1);
        expect(r.noop).toBe(true);
        expect(r.inv).toEqual([]);
        expect(r.partners.length).toBeGreaterThanOrEqual(name === 'overlap' ? 2 : 4);
        // identical to the first order run
        expect(JSON.stringify({ planes: r.planes, partners: r.partners })).toBe(results[0]);
      });
    }
  }
  it('model-level: snapRoomsToGrid result is order independent', () => {
    for (const [, rooms, g, ids] of cases) {
      const base = createInitialState();
      const m0 = rooms.reduce((acc, r) => addRoom(acc, r), base.project.model);
      const outs = perms(ids).map((o) => JSON.stringify(snapRoomsToGrid(m0, o, g)));
      expect(new Set(outs).size).toBe(1);
    }
  });
});
