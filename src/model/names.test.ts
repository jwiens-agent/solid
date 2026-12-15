// Generic surface names (PLAN T31, D55, P2-R5): AC1 and AC2.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createNullUiPort, installUiPort } from '../core/context';
import * as history from '../core/history';
import { registerAll } from '../core/registerAll';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import { getState, initStore } from '../core/store';
import { surfaceName, surfaceOrdinal } from './names';
import { FACE_ORDER, createRoom } from './room';
import { deriveSurfaces } from './surfaces';
import type { FaceKey, SurfaceType } from './types';

const room = { id: 'r' };

describe('surfaceName (D55)', () => {
  it('names the bottom Floor 1', () => {
    expect(surfaceName(room, 'bottom', 'floor')).toBe('Floor 1');
  });

  it('names the top Roof 1 for a roof and Ceiling 1 for a ceiling', () => {
    expect(surfaceName(room, 'top', 'roof')).toBe('Roof 1');
    expect(surfaceName(room, 'top', 'ceiling')).toBe('Ceiling 1');
  });

  it('numbers the walls counter-clockwise from the south: south, east, north, west = 1 to 4', () => {
    const walls: FaceKey[] = ['south', 'east', 'north', 'west'];
    expect(walls.map((f) => surfaceName(room, f, 'externalWall'))).toEqual([
      'Wall 1',
      'Wall 2',
      'Wall 3',
      'Wall 4',
    ]);
  });

  it('retyping the top changes only the word, never the number', () => {
    expect(surfaceOrdinal(room, 'top')).toBe(1);
    expect(surfaceName(room, 'top', 'roof').split(' ')[1]).toBe('1');
    expect(surfaceName(room, 'top', 'ceiling').split(' ')[1]).toBe('1');
    expect(surfaceName(room, 'top', 'roof').split(' ')[0]).not.toBe(
      surfaceName(room, 'top', 'ceiling').split(' ')[0],
    );
  });

  it('a wall keeps its name whatever its effective type', () => {
    expect(surfaceName(room, 'east', 'internalWall')).toBe('Wall 2');
    expect(surfaceName(room, 'east', 'externalWall')).toBe('Wall 2');
  });

  it('names every face of a room distinctly', () => {
    const names = FACE_ORDER.map((f) => surfaceName(room, f, 'roof'));
    expect(new Set(names).size).toBe(6);
  });
});

describe('names never change under edits (property test over random edits)', () => {
  registerAll();

  /** The numbers of every surface, from the derived surfaces and their effective types. */
  const numbers = () => {
    const model = getState().project.model;
    const set = deriveSurfaces(model);
    const out: Record<string, number> = {};
    for (const r of model.rooms) {
      for (const f of FACE_ORDER) {
        const s = set.get(`${r.id}:${f}`)!;
        out[s.id] = Number(surfaceName(r, f, s.type.effective).split(' ')[1]);
      }
    }
    return out;
  };

  it('move, resize, retype and undo keep every number (seeded random edits)', () => {
    let seed = 12345;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const s = createInitialState();
    initStore({
      ...s,
      project: {
        settings: s.project.settings,
        model: {
          ...s.project.model,
          rooms: [
            createRoom({ id: 'a', name: 'A', x: 0, y: 0, width: 4, depth: 3, base: 0, height: 3 }),
            createRoom({ id: 'b', name: 'B', x: 4, y: 0, width: 4, depth: 3, base: 0, height: 3 }),
          ],
        },
      },
    });
    history.clear();
    installUiPort(createNullUiPort());
    const before = numbers();
    let changed = 0;
    let last = JSON.stringify(getState().project.model);
    const types: SurfaceType[] = ['roof', 'ceiling', 'externalWall', 'internalWall'];
    const moves = ['nudge.up', 'nudge.down', 'nudge.left', 'nudge.right'];
    for (let i = 0; i < 200; i++) {
      const roomId = rnd() < 0.5 ? 'a' : 'b';
      const k = Math.floor(rnd() * 5);
      try {
        if (k === 0) {
          initStore({ ...getState(), selection: [{ kind: 'room', roomId }] });
          registry.run(moves[Math.floor(rnd() * 4)]!);
        } else if (k === 1) {
          registry.run('room.setSize', {
            roomId,
            width: 1 + Math.floor(rnd() * 6),
            depth: 1 + Math.floor(rnd() * 6),
          });
        } else if (k === 2) {
          registry.run('surface.setType', {
            roomId,
            face: FACE_ORDER[Math.floor(rnd() * 6)]!,
            type: types[Math.floor(rnd() * 4)]!,
          });
        } else if (k === 3) registry.run('edit.undo');
        else registry.run('edit.redo');
      } catch {
        // A refused edit (a disabled command) changes nothing; the names must still agree.
      }
      expect(numbers()).toEqual(before);
      const now = JSON.stringify(getState().project.model);
      if (now !== last) changed++;
      last = now;
    }
    expect(changed).toBeGreaterThan(50); // the edits really happen
  }, 30_000);
});

describe('no compass names in UI strings (D55, AC 2)', () => {
  const root = join(__dirname, '..');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir)) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(e) && !/\.test\.|\.tester\./.test(e)) files.push(p);
    }
  };
  walk(join(root, 'ui'));
  walk(join(root, 'features'));

  // A string literal saying "north wall", "East face" and so on, or an old "(west)" side label.
  const BAD =
    /(['"`])[^'"`\n]*\b(north|south|east|west)\s+(wall|face|surface)\b[^'"`\n]*\1|\((north|south|east|west)\)/i;

  it('scans the UI and feature sources', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('no string literal names a surface by compass point', () => {
    const hits: string[] = [];
    for (const f of files) {
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
          if (BAD.test(line)) hits.push(`${f}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(hits).toEqual([]);
  });

  it('the paste side labels carry axis words only', () => {
    const src = readFileSync(join(root, 'features/paste/commands.ts'), 'utf8');
    const sides = src.slice(src.indexOf('const SIDE_KEYS'), src.indexOf('/** Moves the ghost'));
    expect(sides).not.toMatch(/\b(north|south|east|west)\b/i);
    expect(sides).toContain("name: 'left (−x)'");
  });
});
