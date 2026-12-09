// T7 AC 7-9: surfaces, partners and overlaps stay correct through every operation (R5.13, A13.1).
import { beforeEach, describe, expect, it } from 'vitest';
import type { Command } from '../core/command';
import { redo, undo } from '../core/context';
import { createRegistry } from '../core/registry';
import { createInitialState } from '../core/state';
import { getState, initStore } from '../core/store';
import * as history from '../core/history';
import { polygonBounds } from './geometry';
import { checkSurfaceInvariants } from './invariants';
import {
  addRoom,
  deleteRooms,
  duplicateRooms,
  addRooms,
  moveRooms,
  pushFace,
  setRoomProps,
} from './ops';
import { deriveSurfaces } from './surfaces';
import { fixtures } from './testFixtures';
import type { FaceKey, Model, Room } from './types';
import { FACE_ORDER } from './room';

const room = (m: Model, id: string): Room => {
  const r = m.rooms.find((x) => x.id === id);
  if (!r) throw new Error(id);
  return r;
};
const surf = (m: Model, id: string) => {
  const s = deriveSurfaces(m).get(id);
  if (!s) throw new Error(id);
  return s;
};

describe('scripted cases on the §3.13 fixtures (AC 7)', () => {
  it('F1, moveRooms([B], {x: 1}): A:east and B:west lose their partners and become outdoors', () => {
    const m = moveRooms(fixtures.F1(), ['B'], { x: 1 });
    for (const id of ['A:east', 'B:west']) {
      const s = surf(m, id);
      expect(s.partners, id).toEqual([]);
      expect(s.type.effective, id).toBe('externalWall');
      expect(s.boundary, id).toBe('outdoors');
    }
    expect(checkSurfaceInvariants(m)).toEqual([]);
  });

  it('P1, pushFace(A, north, +1): the overlap grows from y 1-3 to y 1-4 (area 9), on both sides', () => {
    const p1 = fixtures.P1();
    const before = surf(p1, 'A:east').partners[0]!;
    expect(before.area).toBe(6);
    expect(polygonBounds(before.overlap).min.y).toBe(1);
    expect(polygonBounds(before.overlap).max.y).toBe(3);

    const m = pushFace(p1, 'A', 'north', 1, 1);
    const a = surf(m, 'A:east').partners[0]!;
    const b = surf(m, 'B:west').partners[0]!;
    for (const p of [a, b]) {
      expect(p.area).toBe(9);
      const bounds = polygonBounds(p.overlap);
      expect([bounds.min.y, bounds.max.y]).toEqual([1, 4]);
      expect([bounds.min.z, bounds.max.z]).toEqual([0, 3]);
    }
    expect(a.surfaceId).toBe('B:west');
    expect(b.surfaceId).toBe('A:east');
    expect(checkSurfaceInvariants(m)).toEqual([]);
  });

  it('F1, pushing A:east by +1 moves B:west too and the partner link stays full', () => {
    const m = pushFace(fixtures.F1(), 'A', 'east', 1, 1);
    expect(surf(m, 'A:east').partners).toHaveLength(1);
    expect(surf(m, 'A:east').partners[0]!.full).toBe(true);
    expect(surf(m, 'B:west').partners[0]!.full).toBe(true);
    expect(surf(m, 'A:east').boundary).toBe('surface');
    expect(room(m, 'B').x).toBe(5);
    expect(checkSurfaceInvariants(m)).toEqual([]);
  });

  it('R3, deleteRooms([B]): A:east and C:west become outdoors', () => {
    const m = deleteRooms(fixtures.R3(), ['B']);
    for (const id of ['A:east', 'C:west']) {
      expect(surf(m, id).boundary, id).toBe('outdoors');
      expect(surf(m, id).type.effective, id).toBe('externalWall');
      expect(surf(m, id).partners, id).toEqual([]);
    }
    expect(deriveSurfaces(m).ofRoom('B')).toEqual([]);
    expect(checkSurfaceInvariants(m)).toEqual([]);
  });

  it("F1, duplicateRooms([B], {x: 4}): B:east partners the copy's west wall", () => {
    const f1 = fixtures.F1();
    const [copy] = duplicateRooms([room(f1, 'B')], { x: 4 });
    const m = addRooms(f1, [copy!]);
    const east = surf(m, 'B:east');
    expect(east.partners.map((p) => p.surfaceId)).toEqual([`${copy!.id}:west`]);
    expect(east.type.effective).toBe('internalWall');
    expect(surf(m, `${copy!.id}:west`).partners[0]!.surfaceId).toBe('B:east');
    expect(checkSurfaceInvariants(m)).toEqual([]);
  });

  it('ST1, setRoomProps(U, {base: 3.5}): A:top becomes a roof and U:bottom outdoors', () => {
    const m = setRoomProps(fixtures.ST1(), 'U', { base: 3.5 });
    expect(surf(m, 'A:top').type.effective).toBe('roof');
    expect(surf(m, 'A:top').boundary).toBe('outdoors');
    expect(surf(m, 'U:bottom').boundary).toBe('outdoors');
    expect(surf(m, 'U:bottom').partners).toEqual([]);
    expect(checkSurfaceInvariants(m)).toEqual([]);
  });

  it('ST1, setRoomProps(A, {base: 1}) makes A:bottom outdoors (above grade)', () => {
    const st1 = fixtures.ST1();
    expect(surf(st1, 'A:bottom').boundary).toBe('ground');
    const m = setRoomProps(st1, 'A', { base: 1 });
    expect(surf(m, 'A:bottom').boundary).toBe('outdoors');
    expect(surf(m, 'A:bottom').type.effective).toBe('floor');
    expect(checkSurfaceInvariants(m)).toEqual([]);
  });

  it('a wall overridden to internal with no partner moves alone when pushed', () => {
    let m = fixtures.F1();
    m = setRoomProps(m, 'B', { base: 5 }); // B no longer meets A
    const over = {
      ...m,
      rooms: m.rooms.map((r) =>
        r.id === 'A' ? { ...r, typeOverrides: { east: 'internalWall' as const } } : r,
      ),
    };
    expect(surf(over, 'A:east').type.effective).toBe('internalWall');
    expect(surf(over, 'A:east').partners).toEqual([]);
    expect(surf(over, 'A:east').boundary).toBe('outdoors');
    const out = pushFace(over, 'A', 'east', 1, 1);
    expect(room(out, 'A').width).toBe(5);
    expect(room(out, 'B')).toBe(room(over, 'B'));
  });

  it('a wall overridden to external that has a partner still moves its partner', () => {
    const f1 = fixtures.F1();
    const over = {
      ...f1,
      rooms: f1.rooms.map((r) =>
        r.id === 'A' ? { ...r, typeOverrides: { east: 'externalWall' as const } } : r,
      ),
    };
    expect(surf(over, 'A:east').type.effective).toBe('externalWall');
    expect(surf(over, 'A:east').boundary).toBe('surface');
    const out = pushFace(over, 'A', 'east', 1, 1);
    expect(room(out, 'B').x).toBe(5);
    expect(surf(out, 'A:east').partners[0]!.full).toBe(true);
  });

  it('addRoom next to a room makes both walls internal', () => {
    const m = addRoom(fixtures.S1(), {
      id: 'N',
      name: 'N',
      x: 4,
      y: 0,
      width: 2,
      depth: 3,
      base: 0,
      height: 3,
    });
    expect(surf(m, 'A:east').type.effective).toBe('internalWall');
    expect(surf(m, 'N:west').boundary).toBe('surface');
  });

  it('every changing operation returns a new rooms array, so the memo cannot go stale', () => {
    const m = fixtures.F1();
    const first = deriveSurfaces(m);
    expect(deriveSurfaces(m)).toBe(first);
    const out = pushFace(m, 'A', 'east', 1, 1);
    expect(deriveSurfaces(out)).not.toBe(first);
    expect(deriveSurfaces(out).get('B:west')!.vertices[0]!.x).toBe(5);
  });
});

// ------------------------------------------------------------- random sequences

/** mulberry32: a small seeded PRNG, so a failure can be replayed from its seed. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Op =
  | {
      op: 'addRoom';
      id: string;
      x: number;
      y: number;
      width: number;
      depth: number;
      base: number;
      height: number;
    }
  | { op: 'pushFace'; room: string; face: FaceKey; distance: number }
  | { op: 'moveRooms'; rooms: string[]; x: number; y: number }
  | { op: 'duplicateRooms'; rooms: string[]; ids: string[]; x: number; y: number; z: number }
  | { op: 'deleteRooms'; rooms: string[] }
  | {
      op: 'setRoomProps';
      room: string;
      props: { base?: number; height?: number; width?: number; depth?: number };
    };

const GRID = 1;

function applyOp(m: Model, o: Op): Model {
  switch (o.op) {
    case 'addRoom':
      return addRoom(m, { ...o, name: o.id });
    case 'pushFace':
      return pushFace(m, o.room, o.face, o.distance, GRID);
    case 'moveRooms':
      return moveRooms(m, o.rooms, { x: o.x, y: o.y });
    case 'duplicateRooms': {
      const src = m.rooms.filter((r) => o.rooms.includes(r.id));
      let i = 0;
      return addRooms(
        m,
        duplicateRooms(src, { x: o.x, y: o.y, z: o.z }, { newId: () => o.ids[i++]! }),
      );
    }
    case 'deleteRooms':
      return deleteRooms(m, o.rooms);
    case 'setRoomProps':
      return setRoomProps(m, o.room, o.props, GRID);
  }
}

/** Draw one operation for the current model. Integer metres on a 1 m grid. */
function randomOp(rand: () => number, m: Model, nextId: () => string): Op {
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const pick = <T>(xs: readonly T[]): T => xs[int(0, xs.length - 1)]!;
  const ids = m.rooms.map((r) => r.id);
  const subset = () => ids.filter(() => rand() < 0.4).concat(rand() < 0.5 ? [pick(ids)] : []);
  const kind =
    ids.length === 0
      ? 'addRoom'
      : pick([
          'addRoom',
          'pushFace',
          'pushFace',
          'pushFace',
          'moveRooms',
          'duplicateRooms',
          'deleteRooms',
          'setRoomProps',
        ] as const);
  const nonzero = () => pick([-3, -2, -1, 1, 2, 3, 4]);
  switch (kind) {
    case 'addRoom':
      return {
        op: 'addRoom',
        id: nextId(),
        x: int(0, 8),
        y: int(0, 6),
        width: int(1, 5),
        depth: int(1, 5),
        base: pick([0, 0, 3, 3, 6, 1]),
        height: int(1, 4),
      };
    case 'pushFace':
      return { op: 'pushFace', room: pick(ids), face: pick(FACE_ORDER), distance: nonzero() };
    case 'moveRooms':
      return { op: 'moveRooms', rooms: subset(), x: int(-3, 3), y: int(-3, 3) };
    case 'duplicateRooms': {
      const rooms = subset();
      return {
        op: 'duplicateRooms',
        rooms,
        ids: rooms.map(() => nextId()),
        x: pick([-4, 0, 4, 3]),
        y: pick([-3, 0, 3, 2]),
        z: pick([0, 0, 3, -3, 1]),
      };
    }
    case 'deleteRooms':
      // keep the model from growing without bound
      return {
        op: 'deleteRooms',
        rooms: ids.length > 7 ? subset().concat(ids.slice(0, 2)) : subset().slice(0, 1),
      };
    case 'setRoomProps': {
      const props: { base?: number; height?: number; width?: number; depth?: number } = {};
      if (rand() < 0.5) props.base = pick([0, 1, 3, 3.5, 6, -1]);
      if (rand() < 0.4) props.height = int(0, 5);
      if (rand() < 0.4) props.width = int(0, 6);
      if (rand() < 0.4) props.depth = int(0, 6);
      return { op: 'setRoomProps', room: pick(ids), props };
    }
  }
}

const STARTS = { R3: fixtures.R3, ST1: fixtures.ST1 } as const;
const SEQUENCES = 200;
const STEPS = 20;

function describeOps(ops: Op[]): string {
  return ops.map((o, i) => `${i}: ${JSON.stringify(o)}`).join('\n');
}

describe('random sequences (AC 8, R5.13)', () => {
  for (const [startName, start] of Object.entries(STARTS)) {
    it(`${SEQUENCES} sequences of ${STEPS} operations from ${startName} keep every invariant`, () => {
      for (let seed = 1; seed <= SEQUENCES; seed++) {
        const rand = prng(seed * 7919 + startName.length);
        let counter = 0;
        const nextId = () => `n${++counter}`;
        let m = start();
        const ops: Op[] = [];
        for (let step = 0; step < STEPS; step++) {
          const o = randomOp(rand, m, nextId);
          ops.push(o);
          const before = m;
          const beforeCopy = structuredClone(before);
          m = applyOp(m, o);
          const where = `start ${startName}, seed ${seed}, step ${step}\n${describeOps(ops)}`;
          expect(before, `input mutated\n${where}`).toEqual(beforeCopy);
          if (m === before) continue;
          expect(m.rooms, `changed model kept its rooms array\n${where}`).not.toBe(before.rooms);
          const violations = checkSurfaceInvariants(m);
          expect(violations, `${violations.join('\n')}\n${where}`).toEqual([]);
          // A fresh computation, without the memo, gives the same answer.
          expect(deriveSurfaces(m), `memo differs from a fresh derivation\n${where}`).toEqual(
            deriveSurfaces(structuredClone(m)),
          );
        }
      }
    }, 120_000);
  }

  it('the generator exercises every operation and changes the model most of the time', () => {
    const seen: Record<string, number> = {};
    let changed = 0;
    let total = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const rand = prng(seed);
      let counter = 0;
      let m = fixtures.R3();
      for (let step = 0; step < STEPS; step++) {
        const o = randomOp(rand, m, () => `g${++counter}`);
        seen[o.op] = (seen[o.op] ?? 0) + 1;
        const next = applyOp(m, o);
        total++;
        if (next !== m) changed++;
        m = next;
      }
    }
    expect(Object.keys(seen).sort()).toEqual(
      ['addRoom', 'deleteRooms', 'duplicateRooms', 'moveRooms', 'pushFace', 'setRoomProps'].sort(),
    );
    expect(changed / total).toBeGreaterThan(0.6);
  });
});

// ------------------------------------------------------------ undo and redo

describe('undo and redo restore the derived surfaces (AC 9, R5.13)', () => {
  const local = createRegistry();
  local.register({
    id: 'test.applyOp',
    name: 'Apply op',
    description: 'Test only: runs one model operation as one undo step.',
    category: 'test',
    isEnabled: () => true,
    run: (ctx, o) => ctx.transact('Op', (m) => applyOp(m, o as Op)),
  } as Command<Op>);
  // The same undo and redo that edit.undo and edit.redo run (src/core/context.ts).
  for (const [id, fn] of [
    ['test.undo', undo],
    ['test.redo', redo],
  ] as const) {
    local.register({
      id,
      name: id,
      description: 'Test only.',
      category: 'test',
      isEnabled: () => true,
      run: () => {
        if (!fn()) throw new Error(`${id}: nothing to do`);
      },
    });
  }

  beforeEach(() => {
    history.clear();
  });

  for (const [startName, start] of Object.entries(STARTS)) {
    it(`${SEQUENCES} sequences from ${startName}: undo and redo give the recorded sets`, () => {
      for (let seed = 1; seed <= SEQUENCES; seed++) {
        const rand = prng(seed * 104729 + startName.length);
        let counter = 0;
        const nextId = () => `u${++counter}`;
        initStore({
          ...createInitialState(),
          project: { ...createInitialState().project, model: start() },
        });
        history.clear();

        const ops: Op[] = [];
        const derived = () => structuredClone(deriveSurfaces(getState().project.model));
        // One entry per recorded undo step (operations that change nothing record none).
        const recorded: { before: unknown; after: unknown; model: Model }[] = [];
        for (let step = 0; step < STEPS; step++) {
          const o = randomOp(rand, getState().project.model, nextId);
          ops.push(o);
          const model = getState().project.model;
          const before = derived();
          const depth = history.undoDepth();
          expect(local.run('test.applyOp', o, 'test').ran).toBe(true);
          if (history.undoDepth() === depth) {
            expect(getState().project.model, 'no step recorded but the model changed').toBe(model);
            continue;
          }
          recorded.push({ before, after: derived(), model });
          const now = getState().project.model;
          const where = `start ${startName}, seed ${seed}, step ${step}\n${describeOps(ops)}`;
          expect(checkSurfaceInvariants(now), where).toEqual([]);
        }
        expect(history.undoDepth()).toBe(recorded.length);

        for (let i = recorded.length - 1; i >= 0; i--) {
          const where = `start ${startName}, seed ${seed}, undo of step ${i}\n${describeOps(ops)}`;
          expect(local.run('test.undo', undefined, 'test').ran, where).toBe(true);
          const model = getState().project.model;
          expect(model, `undo restores the same model object\n${where}`).toBe(recorded[i]!.model);
          expect(checkSurfaceInvariants(model), where).toEqual([]);
          expect(derived(), `after undo\n${where}`).toEqual(recorded[i]!.before);
        }
        for (let i = 0; i < recorded.length; i++) {
          const where = `start ${startName}, seed ${seed}, redo of step ${i}\n${describeOps(ops)}`;
          expect(local.run('test.redo', undefined, 'test').ran, where).toBe(true);
          expect(checkSurfaceInvariants(getState().project.model), where).toEqual([]);
          expect(derived(), `after redo\n${where}`).toEqual(recorded[i]!.after);
        }
      }
    }, 120_000);
  }

  it('an operation that changes nothing adds no undo step', () => {
    initStore({
      ...createInitialState(),
      project: { ...createInitialState().project, model: fixtures.F1() },
    });
    history.clear();
    local.run('test.applyOp', { op: 'pushFace', room: 'A', face: 'east', distance: 0 }, 'test');
    local.run('test.applyOp', { op: 'moveRooms', rooms: ['A'], x: 0, y: 0 }, 'test');
    local.run('test.applyOp', { op: 'deleteRooms', rooms: ['nope'] }, 'test');
    expect(history.undoDepth()).toBe(0);
    local.run('test.applyOp', { op: 'pushFace', room: 'A', face: 'east', distance: 1 }, 'test');
    expect(history.undoDepth()).toBe(1);
  });
});
