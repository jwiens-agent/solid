// T32 round 3: surface Snap uses the same planner as room Snap. The architect's S1, S2, S3 cases
// through the registered selection.snapToGrid command, in every selection order: planes,
// partners, notice, undo depth, and a second run that does nothing.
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
import type { FaceKey } from '../../model/types';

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
type Sel = [string, FaceKey];
const run = (rooms: ReturnType<typeof mk>[], g: number, order: Sel[]) => {
  const base = createInitialState();
  initStore({
    ...base,
    project: { ...base.project, settings: { units: 'SI', gridSize: g, snap: true } },
  });
  createContext().transact('t', (m) => rooms.reduce((acc, r) => addRoom(acc, r), m));
  history.clear();
  notify.mockClear();
  installUiPort({ ...createNullUiPort(), notify });
  const before0 = getState().project.model;
  createContext().setSelection(
    order.map(([roomId, face]) => ({ kind: 'surface' as const, roomId, face })),
  );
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
    before0,
    model,
  };
};
beforeEach(() => localStorage.clear());

const THIN =
  'Snap to grid: Thin stopped a face short of its grid line (a room keeps at least one grid step).';

interface Case {
  name: string;
  rooms: ReturnType<typeof mk>[];
  g: number;
  sel: Sel[];
  planes: Record<string, string>;
  partners: string[];
  notice: string[];
  undo: number;
}
const cases: Case[] = [
  {
    name: 'S1 (F1)',
    rooms: [mk('A', 0.6, 2, 0, 4.4), mk('C', 2.7, 1.3, 4.4, 2)],
    g: 1,
    sel: [
      ['A', 'east'],
      ['A', 'north'],
    ],
    planes: { A: 'x[0.6,3] y[0,4]', C: 'x[2.7,4] y[4.4,6.4]' },
    partners: [],
    notice: [],
    undo: 1,
  },
  {
    name: 'S2 (Q25, one face)',
    rooms: [mk('A', 3.6, 1), mk('Thin', 4.6, 1)],
    g: 1,
    sel: [['A', 'east']],
    planes: { A: 'x[3.6,4.6] y[0,3]', Thin: 'x[4.6,5.6] y[0,3]' },
    partners: ['A:east->Thin:west', 'Thin:west->A:east'],
    notice: [THIN],
    undo: 0,
  },
  {
    name: 'S3 (Q25, two faces)',
    rooms: [mk('A', 0, 4.6), mk('B', 4.6, 1), mk('Thin', 5.6, 1.2)],
    g: 1,
    sel: [
      ['A', 'east'],
      ['B', 'east'],
    ],
    planes: { A: 'x[0,4.8] y[0,3]', B: 'x[4.8,5.8] y[0,3]', Thin: 'x[5.8,6.8] y[0,3]' },
    partners: ['A:east->B:west', 'B:east->Thin:west', 'B:west->A:east', 'Thin:west->B:east'],
    notice: [THIN],
    undo: 1,
  },
];

describe('T32 round 3: surface Snap, every selection order', () => {
  for (const c of cases) {
    for (const order of perms(c.sel)) {
      it(`${c.name} order ${order.map((o) => o.join(':')).join(',')}`, () => {
        const r = run(c.rooms, c.g, order);
        console.log(
          `TABLE|${c.name}|${order.map((o) => o.join(':')).join(',')}|${JSON.stringify(r.planes)}|${r.partners.join(' ')}|${JSON.stringify(r.notices)}|undo=${r.undo}|noop=${r.noop}`,
        );
        expect(r.res).toEqual({ ran: true });
        expect(r.planes).toEqual(c.planes);
        expect(r.partners).toEqual(c.partners);
        expect(r.notices).toEqual(c.notice);
        expect(r.undo).toBe(c.undo);
        expect(r.noop).toBe(true);
        expect(r.inv).toEqual([]);
      });
    }
  }

  it('S1: C is the same object as before', () => {
    const s1 = cases[0]!;
    const r = run(s1.rooms, 1, s1.sel);
    const c0 = r.before0.rooms.find((x) => x.id === 'C');
    const c1 = r.model.rooms.find((x) => x.id === 'C');
    expect(c1).toEqual(c0);
  });
});
