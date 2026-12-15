// T32 F1: the reference plane of a partner set does not depend on the selection order. A
// x[0,4.4998] and B x[4.5002,7.5002] share a wall (0.4 mm apart) straddling the 4.5 midpoint on a
// 1 m grid; all four runs (rooms / shared surfaces, both orders) go through selection.snapToGrid.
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
beforeEach(() => localStorage.clear());

const mk = (id: string, x: number, width: number) => ({
  id,
  name: id,
  x,
  y: 0,
  width,
  depth: 3,
  base: 0,
  height: 3,
});

type Sel = { kind: 'room'; roomId: string } | { kind: 'surface'; roomId: string; face: FaceKey };

function run(selection: Sel[]) {
  const base = createInitialState();
  initStore({
    ...base,
    project: { ...base.project, settings: { units: 'SI', gridSize: 1, snap: true } },
  });
  createContext().transact('t', (m) =>
    [mk('A', 0, 4.4998), mk('B', 4.5002, 3)].reduce((acc, r) => addRoom(acc, r), m),
  );
  history.clear();
  installUiPort({ ...createNullUiPort(), notify: vi.fn() });
  createContext().setSelection(selection);
  registry.run('selection.snapToGrid', undefined, 'test');
  const model = getState().project.model;
  const undo = history.undoDepth();
  registry.run('selection.snapToGrid', undefined, 'test');
  return {
    final: model.rooms.map((r) => [r.id, r.x, +(r.x + r.width).toFixed(6)]),
    partners: [...deriveSurfaces(model).all]
      .filter((s) => s.partners.length)
      .map((s) => `${s.id}->${s.partners.map((p) => p.surfaceId).join('+')}`)
      .sort(),
    undo,
    noop: getState().project.model === model && history.undoDepth() === undo,
    inv: checkSurfaceInvariants(model),
  };
}

const rooms = (ids: string[]): Sel[] => ids.map((roomId) => ({ kind: 'room', roomId }));
const wall = (ids: string[]): Sel[] =>
  ids.map((roomId) => ({ kind: 'surface', roomId, face: roomId === 'A' ? 'east' : 'west' }));

describe('T32 F1: order-independent reference plane', () => {
  const runs = {
    'rooms A,B': () => run(rooms(['A', 'B'])),
    'rooms B,A': () => run(rooms(['B', 'A'])),
    'surfaces A,B': () => run(wall(['A', 'B'])),
    'surfaces B,A': () => run(wall(['B', 'A'])),
  };
  const results = Object.entries(runs).map(([name, f]) => [name, f()] as const);

  it.each(results)('%s: shared wall stays shared, one undo step, second run no-op', (_n, r) => {
    expect(r.partners).toEqual(['A:east->B:west', 'B:west->A:east']);
    expect(r.undo).toBe(1);
    expect(r.noop).toBe(true);
    expect(r.inv).toEqual([]);
  });

  it('both orders end in the identical model, in each selection mode', () => {
    expect(results[1]![1].final).toEqual(results[0]![1].final);
    expect(results[3]![1].final).toEqual(results[2]![1].final);
  });

  it('snaps the set to the line nearest its lowest member plane (4, not 5)', () => {
    // Rooms mode also snaps B's far wall; surfaces mode moves only the shared set. The 0.4 mm
    // gap between the two member planes is kept, so the walls stay shared (tolerance-linked).
    expect(results[0]![1].final).toEqual([
      ['A', 0, 4],
      ['B', 4.0004, 8],
    ]);
    expect(results[2]![1].final).toEqual([
      ['A', 0, 4],
      ['B', 4.0004, 7.5002],
    ]);
  });
});
