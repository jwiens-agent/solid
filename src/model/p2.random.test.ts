// T32 AC5 / PLAN P2 §5: the random edit, undo and redo test (P2-8, R5.8). Seeded mulberry32, on the
// pattern of T11's random sequences (ops.surfaces.test.ts). Operations: Phase 1's (draw, push, move,
// delete, retype) plus D56 nudges to grid lines, D57 group moves and D58 Snap selection to grid on
// rooms and on surfaces, with snapping on and off and on the IP and SI grids. After every step the
// §3.13 invariants hold; faces that shared a plane before a Snap step still share it; every undo and
// redo gives back the recorded derived sets exactly. T34 extends this file with `room.move`.
//
// More seeds than CI: P2_RANDOM_SEEDS=500 npx vitest run src/model/p2.random.test.ts
import { describe, expect, it, vi } from 'vitest';
import { createContext, createNullUiPort, installUiPort, redo, undo } from '../core/context';
import * as history from '../core/history';
import { registerAll } from '../core/registerAll';
import { registry } from '../core/registry';
import { createInitialState, type SelectionItem } from '../core/state';
import { getState, initStore } from '../core/store';
import { exceedsEps, round6 } from './geometry';
import { isOnGrid, snapGroupDelta } from './gridSnap';
import { checkSurfaceInvariants } from './invariants';
import { addRoom, deleteRooms, moveRooms, pushFace, setRoomProps, setTypeOverride } from './ops';
import { FACE_ORDER, faceBounds } from './room';
import { deriveSurfaces } from './surfaces';
import { fixtures } from './testFixtures';
import type { FaceKey, Model, SurfaceType } from './types';

registerAll();

const SEEDS = Number(process.env.P2_RANDOM_SEEDS ?? 50);
const STEPS = 40;
const CASE_TIMEOUT_MS = 60_000;
const GRIDS = [0.5, 0.3048, 1] as const;
const TYPES: SurfaceType[] = ['floor', 'externalWall', 'internalWall', 'ceiling', 'roof'];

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

type Sel = { room: string } | { room: string; face: FaceKey };
type Step =
  | { op: 'settings'; snap: boolean; grid: number }
  | {
      op: 'draw';
      id: string;
      x: number;
      y: number;
      width: number;
      depth: number;
      base: number;
      height: number;
    }
  | { op: 'push'; room: string; face: FaceKey; distance: number }
  | { op: 'move'; rooms: string[]; x: number; y: number }
  | { op: 'delete'; rooms: string[] }
  | { op: 'props'; room: string; width?: number; depth?: number; height?: number; base?: number }
  | { op: 'retype'; room: string; face: FaceKey; type: SurfaceType }
  | { op: 'nudge'; selection: Sel[]; command: string }
  | { op: 'groupMove'; rooms: string[]; axis: 'x' | 'y'; raw: number }
  | { op: 'roomMove'; rooms: string[]; viewAxis: 'x' | 'y' | 'z'; raw: [number, number, number] }
  | { op: 'snap'; selection: Sel[] };

const NUDGES = ['up', 'down', 'left', 'right'].flatMap((d) => [`nudge.${d}`, `nudge.${d}Large`]);

function toSelection(sel: Sel[]): SelectionItem[] {
  return sel.map((s) =>
    'face' in s
      ? { kind: 'surface', roomId: s.room, face: s.face }
      : { kind: 'room', roomId: s.room },
  );
}

function randomStep(rand: () => number, m: Model, nextId: () => string): Step {
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const pick = <T>(xs: readonly T[]): T => xs[int(0, xs.length - 1)]!;
  const tenths = (lo: number, hi: number) => int(lo * 10, hi * 10) / 10;
  const ids = m.rooms.map((r) => r.id);
  const subset = () => ids.filter(() => rand() < 0.4).concat(rand() < 0.5 ? [pick(ids)] : []);
  const surfaces = (): Sel[] =>
    Array.from({ length: int(1, 3) }, () => ({ room: pick(ids), face: pick(FACE_ORDER) }));
  const kind =
    ids.length === 0
      ? 'draw'
      : pick([
          'settings',
          'draw',
          'push',
          'push',
          'move',
          'delete',
          'props',
          'retype',
          'nudgeSurface',
          'nudgeSurface',
          'nudgeRoom',
          'nudgeRoom',
          'groupMove',
          'roomMove',
          'roomMove',
          'snapRooms',
          'snapRooms',
          'snapSurfaces',
        ] as const);
  switch (kind) {
    case 'settings':
      return { op: 'settings', snap: rand() < 0.7, grid: pick(GRIDS) };
    case 'draw':
      return {
        op: 'draw',
        id: nextId(),
        x: tenths(0, 8),
        y: tenths(0, 6),
        width: tenths(1, 5),
        depth: tenths(1, 5),
        base: pick([0, 0, 3, 3, 6, 0.4]),
        height: tenths(1, 4),
      };
    case 'push':
      return {
        op: 'push',
        room: pick(ids),
        face: pick(FACE_ORDER),
        distance: pick([-0.3, -0.7, -1, 0.2, 0.5, 1.3, 2]),
      };
    case 'move':
      return { op: 'move', rooms: subset(), x: tenths(-2, 2), y: tenths(-2, 2) };
    case 'delete':
      return {
        op: 'delete',
        rooms: ids.length > 7 ? subset().concat(ids.slice(0, 2)) : subset().slice(0, 1),
      };
    case 'props': {
      const o: { width?: number; depth?: number; height?: number; base?: number } = {};
      if (rand() < 0.4) o.width = tenths(0, 6);
      if (rand() < 0.4) o.depth = tenths(0, 6);
      if (rand() < 0.4) o.height = tenths(0, 5);
      if (rand() < 0.4) o.base = pick([0, 0.4, 3, -1]);
      return { op: 'props', room: pick(ids), ...o };
    }
    case 'retype':
      return { op: 'retype', room: pick(ids), face: pick(FACE_ORDER), type: pick(TYPES) };
    case 'nudgeSurface':
      return { op: 'nudge', selection: surfaces(), command: pick(NUDGES) };
    case 'nudgeRoom':
      return {
        op: 'nudge',
        selection: (subset().length ? subset() : [pick(ids)]).map((room) => ({ room })),
        command: pick(NUDGES),
      };
    case 'groupMove':
      return {
        op: 'groupMove',
        rooms: subset().length ? subset() : [pick(ids)],
        axis: pick(['x', 'y'] as const),
        raw: tenths(-3, 3),
      };
    case 'roomMove':
      return {
        op: 'roomMove',
        rooms: subset().length ? subset() : [pick(ids)],
        viewAxis: pick(['x', 'y', 'z'] as const),
        raw: [tenths(-3, 3), tenths(-3, 3), tenths(-3, 3)],
      };
    case 'snapRooms':
      return {
        op: 'snap',
        selection: (subset().length ? subset() : [pick(ids)]).map((room) => ({ room })),
      };
    case 'snapSurfaces':
      return { op: 'snap', selection: surfaces() };
  }
}

/** Planes of every partner pair, with the in-plane extent, read from the derived set. */
function partnerPairs(m: Model): [string, string][] {
  const out: [string, string][] = [];
  for (const s of deriveSurfaces(m).all) {
    for (const p of s.partners) if (s.id < p.surfaceId) out.push([s.id, p.surfaceId]);
  }
  return out;
}

function planeOf(m: Model, id: string): number | null {
  const [roomId, face] = id.split(':') as [string, FaceKey];
  const room = m.rooms.find((r) => r.id === roomId);
  return room ? faceBounds(room, face).plane : null;
}

function overlapsInPlane(m: Model, a: string, b: string): boolean {
  const [ra, fa] = a.split(':') as [string, FaceKey];
  const [rb, fb] = b.split(':') as [string, FaceKey];
  const A = m.rooms.find((r) => r.id === ra);
  const B = m.rooms.find((r) => r.id === rb);
  if (!A || !B) return false;
  const ba = faceBounds(A, fa);
  const bb = faceBounds(B, fb);
  const ov = (p: readonly number[], q: readonly number[]) =>
    exceedsEps(Math.min(p[1]!, q[1]!) - Math.max(p[0]!, q[0]!));
  return ov(ba.u, bb.u) && ov(ba.v, bb.v);
}

function runStep(step: Step, notify: (msg: string) => void): void {
  const ctx = createContext();
  const grid = getState().project.settings.gridSize;
  switch (step.op) {
    case 'settings':
      ctx.setProjectSettings({ snap: step.snap, gridSize: step.grid });
      return;
    case 'draw':
      ctx.transact('draw', (m) => addRoom(m, { ...step, name: step.id }));
      return;
    case 'push':
      ctx.transact('push', (m) => pushFace(m, step.room, step.face, step.distance, grid));
      return;
    case 'move':
      ctx.transact('move', (m) => moveRooms(m, step.rooms, { x: step.x, y: step.y }));
      return;
    case 'delete':
      ctx.transact('delete', (m) => deleteRooms(m, step.rooms));
      return;
    case 'props':
      ctx.transact('props', (m) =>
        setRoomProps(
          m,
          step.room,
          { width: step.width, depth: step.depth, height: step.height, base: step.base },
          grid,
        ),
      );
      return;
    case 'retype':
      ctx.transact('retype', (m) => setTypeOverride(m, step.room, step.face, step.type));
      return;
    case 'nudge': {
      ctx.setSelection(toSelection(step.selection));
      registry.run(step.command, undefined, 'test');
      return;
    }
    case 'groupMove': {
      const settings = getState().project.settings;
      ctx.transact('group move', (m) => {
        const moved = m.rooms.filter((r) => step.rooms.includes(r.id));
        if (moved.length === 0) return m;
        const d = snapGroupDelta(moved, step.axis, step.raw, settings.gridSize, settings.snap);
        return moveRooms(m, step.rooms, { [step.axis]: d });
      });
      return;
    }
    case 'roomMove': {
      // What the room drag does (T34): no view-axis part, D57 snapping per moved axis, then
      // `room.move` through the registry and the store.
      const settings = getState().project.settings;
      const moved = getState().project.model.rooms.filter((r) => step.rooms.includes(r.id));
      if (moved.length === 0) return;
      const d = { dx: 0, dy: 0, dz: 0 };
      (['x', 'y', 'z'] as const).forEach((axis, i) => {
        if (axis === step.viewAxis) return;
        const v = snapGroupDelta(moved, axis, step.raw[i]!, settings.gridSize, settings.snap);
        d[axis === 'x' ? 'dx' : axis === 'y' ? 'dy' : 'dz'] = v;
      });
      registry.run('room.move', { roomIds: step.rooms, ...d }, 'test');
      return;
    }
    case 'snap':
      ctx.setSelection(toSelection(step.selection));
      installUiPort({ ...createNullUiPort(), notify });
      registry.run('selection.snapToGrid', undefined, 'test');
      return;
  }
}

function fail(label: string, seed: number, steps: Step[], index: number, detail: string): never {
  const list = steps.map((s, i) => `${i}: ${JSON.stringify(s)}`).join('\n');
  throw new Error(`${label} seed ${seed}, step ${index}: ${detail}\nsteps:\n${list}`);
}

const STARTS = { R3: fixtures.R3, ST1: fixtures.ST1 } as const;

function runCase(startName: keyof typeof STARTS, seed: number): void {
  const rand = prng(seed * 7919 + startName.length);
  let counter = 0;
  const nextId = () => `n${++counter}`;
  const base = createInitialState();
  initStore({
    ...base,
    project: {
      ...base.project,
      model: STARTS[startName](),
      settings: { units: 'SI', gridSize: 0.5, snap: true },
    },
  });
  history.clear();
  const label = `start ${startName},`;
  const steps: Step[] = [];
  const notices: string[] = [];
  const recorded: { before: unknown; after: unknown; model: Model }[] = [];
  const derived = () => structuredClone(deriveSurfaces(getState().project.model));

  for (let i = 0; i < STEPS; i++) {
    const step = randomStep(rand, getState().project.model, nextId);
    steps.push(step);
    const model = getState().project.model;
    const before = derived();
    const pairs = partnerPairs(model);
    const depth = history.undoDepth();
    notices.length = 0;
    try {
      runStep(step, (msg) => notices.push(msg));
    } catch (e) {
      fail(label, seed, steps, i, `threw ${(e as Error).message}`);
    }
    const now = getState().project.model;
    // A step that records no undo step must not change the model, but its checks still run below.
    if (history.undoDepth() === depth) {
      if (now !== model) fail(label, seed, steps, i, 'no undo step recorded but the model changed');
    } else {
      if (history.undoDepth() !== depth + 1) fail(label, seed, steps, i, 'more than one undo step');
      recorded.push({ before, after: derived(), model });
    }
    const violations = checkSurfaceInvariants(now);
    if (violations.length > 0) fail(label, seed, steps, i, violations.join('; '));

    if (step.op === 'snap') {
      // R5.8: faces that shared a plane and still overlap after the step still share the plane.
      for (const [a, b] of pairs) {
        if (!overlapsInPlane(now, a, b)) continue;
        const pa = planeOf(now, a);
        const pb = planeOf(now, b);
        if (pa === null || pb === null || round6(pa) !== round6(pb)) {
          fail(label, seed, steps, i, `${a} and ${b} no longer share a plane (${pa} vs ${pb})`);
        }
      }
      // With no clamp message, every face of a selected room is on a grid line.
      const g = getState().project.settings.gridSize;
      const whole = step.selection.every((s) => !('face' in s));
      if (whole && notices.length === 0) {
        for (const s of step.selection) {
          const r = now.rooms.find((x) => x.id === s.room)!;
          for (const f of FACE_ORDER) {
            const p = faceBounds(r, f).plane;
            if (!isOnGrid(p, g))
              fail(label, seed, steps, i, `${r.id}:${f} at ${p} is off the grid`);
          }
        }
      }
    }
    if (step.op === 'nudge' && getState().project.settings.snap) {
      const rooms = step.selection.filter((s) => !('face' in s));
      const moved = new Set(rooms.map((s) => s.room));
      if (rooms.length > 0) {
        const g = getState().project.settings.gridSize;
        // D57: the group's lowest corner is on a line on the axis that moved.
        const axis = step.command.includes('up') || step.command.includes('down') ? 'y' : 'x';
        const lo = Math.min(...now.rooms.filter((r) => moved.has(r.id)).map((r) => r[axis]));
        if (!isOnGrid(lo, g))
          fail(label, seed, steps, i, `group corner ${axis}=${lo} is off the grid`);
      }
    }
  }
  if (history.undoDepth() !== recorded.length) fail(label, seed, steps, STEPS, 'history depth');

  for (let i = recorded.length - 1; i >= 0; i--) {
    if (!undo()) fail(label, seed, steps, i, 'undo had nothing to do');
    const m = getState().project.model;
    if (m !== recorded[i]!.model) fail(label, seed, steps, i, 'undo did not restore the model');
    if (checkSurfaceInvariants(m).length > 0) fail(label, seed, steps, i, 'invariants after undo');
    expect(derived(), `${label} seed ${seed}: derived set after undo of step ${i}`).toEqual(
      recorded[i]!.before,
    );
  }
  for (let i = 0; i < recorded.length; i++) {
    if (!redo()) fail(label, seed, steps, i, 'redo had nothing to do');
    if (checkSurfaceInvariants(getState().project.model).length > 0) {
      fail(label, seed, steps, i, 'invariants after redo');
    }
    expect(derived(), `${label} seed ${seed}: derived set after redo of step ${i}`).toEqual(
      recorded[i]!.after,
    );
  }
}

describe('random edits, nudges, snaps, undo and redo (P2-8, R5.8)', () => {
  for (const startName of Object.keys(STARTS) as (keyof typeof STARTS)[]) {
    for (let seed = 1; seed <= SEEDS; seed++) {
      it(
        `${startName} seed ${seed}: ${STEPS} steps keep every invariant, undo and redo are exact`,
        () => runCase(startName, seed),
        CASE_TIMEOUT_MS,
      );
    }
  }

  it(
    'the generator exercises every step kind and changes the model most of the time',
    () => {
      const seen: Record<string, number> = {};
      const sawSnapOn = { on: 0, off: 0 };
      let changed = 0;
      let total = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const rand = prng(seed);
        let counter = 0;
        const base = createInitialState();
        initStore({ ...base, project: { ...base.project, model: fixtures.R3() } });
        history.clear();
        for (let i = 0; i < STEPS; i++) {
          const step = randomStep(rand, getState().project.model, () => `g${++counter}`);
          seen[step.op] = (seen[step.op] ?? 0) + 1;
          const depth = history.undoDepth();
          runStep(step, vi.fn());
          total++;
          if (history.undoDepth() !== depth) changed++;
          if (step.op === 'settings') sawSnapOn[step.snap ? 'on' : 'off']++;
        }
      }
      expect(Object.keys(seen).sort()).toEqual(
        [
          'delete',
          'draw',
          'groupMove',
          'move',
          'nudge',
          'props',
          'push',
          'retype',
          'roomMove',
          'settings',
          'snap',
        ].sort(),
      );
      expect(sawSnapOn.on).toBeGreaterThan(0);
      expect(sawSnapOn.off).toBeGreaterThan(0);
      expect(changed / total).toBeGreaterThan(0.4);
    },
    CASE_TIMEOUT_MS,
  );
});
