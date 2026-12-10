import { describe, expect, it } from 'vitest';
import { box, modelOf } from '../../model/testFixtures';
import { makePayload } from '../format';
import type { PlacementInput } from '../pipeline';
import { adjacent, adjacentOffset, SIDES } from './adjacent';
import { atCursor } from './atCursor';

// T15b AC 8: strategy offsets, with options and without.

const previewOf = (r: unknown): unknown => (r as { preview?: unknown }).preview;

const payload = () =>
  makePayload(modelOf(box(2, 1, 4, 3, 0, 3, 'A'), box(8, 1, 4, 3, 0, 3, 'B')), ['A', 'B']);

const input = (
  snap: boolean,
  cursor: { x: number; y: number } | null = null,
  gridSize = 1,
): PlacementInput =>
  ({ payload: payload(), settings: { gridSize, snap }, cursor }) as unknown as PlacementInput;

describe('adjacent offsets (bounding box of the group)', () => {
  // The group spans x 2..12 (10), y 1..4 (3), z 0..3 (3).
  const b = () => payload().bounds;
  it.each([
    ['right', { x: 10, y: 0, z: 0 }],
    ['back', { x: 0, y: 3, z: 0 }],
    ['left', { x: -10, y: 0, z: 0 }],
    ['front', { x: 0, y: -3, z: 0 }],
    ['above', { x: 0, y: 0, z: 3 }],
    ['below', { x: 0, y: 0, z: -3 }],
  ] as const)('%s', (side, offset) => {
    expect(adjacentOffset(b(), side)).toEqual(offset);
  });

  it('cycles right, back, left, front, above, below and wraps both ways', () => {
    expect(SIDES).toEqual(['right', 'back', 'left', 'front', 'above', 'below']);
    let s = previewOf(adjacent.start(input(true))) as { side: (typeof SIDES)[number] };
    expect(s.side).toBe('right');
    const seen = [s.side];
    for (let i = 0; i < 6; i++) {
      s = adjacent.act!(s, 'side.next') as typeof s;
      seen.push(s.side);
    }
    expect(seen).toEqual([...SIDES, 'right']);
    s = adjacent.act!(s, 'side.prev') as typeof s;
    expect(s.side).toBe('below');
    expect(() => adjacent.act!(s, 'side.nowhere')).toThrow('Unknown paste action');
  });

  it('with { side } places at once; a bad side throws', () => {
    expect(adjacent.start(input(true), { side: 'above' })).toEqual({
      placement: { offset: { x: 0, y: 0, z: 3 } },
    });
    expect(() => adjacent.parseOptions!({ side: 'diagonal' })).toThrow('needs a side');
    expect(() => adjacent.parseOptions!(undefined)).toThrow('needs a side');
  });
});

describe('atCursor', () => {
  it('puts the south-west corner on the cursor, snapped, z unchanged', () => {
    const s = previewOf(atCursor.start(input(true, { x: 5.4, y: 7.6 }))) as {
      at: { x: number; y: number };
    };
    expect(s.at).toEqual({ x: 5, y: 8 });
    expect(atCursor.place(s, input(true))).toEqual({ offset: { x: 3, y: 7, z: 0 } });
  });

  it('with snap off the cursor is used as is', () => {
    const s = previewOf(atCursor.start(input(false, { x: 5.4, y: 7.6 }))) as {
      at: { x: number; y: number };
    };
    expect(s.at).toEqual({ x: 5.4, y: 7.6 });
    const p = atCursor.place(s, input(false)).offset;
    expect(p.x).toBeCloseTo(3.4);
    expect(p.y).toBeCloseTo(6.6);
  });

  it('with { at } places at once, snapped when snap is on', () => {
    expect(atCursor.start(input(true), { at: { x: 5.4, y: 7.6 } })).toEqual({
      placement: { offset: { x: 3, y: 7, z: 0 } },
    });
  });

  it('without a pointer position it starts on the originals and keeps the old spot off canvas', () => {
    const s = previewOf(atCursor.start(input(true))) as { at: null };
    expect(s.at).toBeNull();
    expect(atCursor.place(s as never, input(true))).toEqual({ offset: { x: 0, y: 0, z: 0 } });
    const moved = atCursor.pointer!({ at: { x: 4, y: 4 } }, input(true, null));
    expect(moved).toEqual({ at: { x: 4, y: 4 } });
  });

  it('refuses bad options', () => {
    expect(() => atCursor.parseOptions!({ at: { x: 'a', y: 1 } })).toThrow('needs at');
    expect(() => atCursor.parseOptions!({ at: { x: Infinity, y: 1 } })).toThrow('needs at');
    expect(() => atCursor.parseOptions!(undefined)).toThrow('needs at');
  });
});
