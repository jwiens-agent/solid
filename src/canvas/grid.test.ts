import { describe, expect, it, vi } from 'vitest';
import { HALF_STEPS, MAJOR_EVERY, createGrid, snapPoint, snapValue } from './grid';
import type { BufferGeometry, LineSegments } from 'three';

describe('snapping (R4.1, AC5)', () => {
  const on = { gridSize: 0.5, snap: true };
  const off = { gridSize: 0.5, snap: false };

  it('rounds to the nearest grid line when snap is on', () => {
    expect(snapValue(0.74, on)).toBe(0.5);
    expect(snapValue(0.76, on)).toBe(1);
    expect(snapValue(-0.26, on)).toBe(-0.5);
    expect(snapValue(0, on)).toBe(0);
  });

  it('leaves the value alone when snap is off', () => {
    expect(snapValue(0.74, off)).toBe(0.74);
    expect(snapPoint({ x: 0.1, y: 0.3 }, off)).toEqual({ x: 0.1, y: 0.3 });
  });

  it('follows the grid size', () => {
    expect(snapValue(0.74, { gridSize: 0.3048, snap: true })).toBe(0.6096);
    expect(snapValue(0.74, { gridSize: 2, snap: true })).toBe(0);
  });

  it('does not accumulate float error', () => {
    expect(snapValue(0.3, { gridSize: 0.1, snap: true })).toBe(0.3);
    expect(snapValue(7 * 0.3048, { gridSize: 0.3048, snap: true })).toBe(2.1336);
  });

  it('returns the value unchanged for a bad grid size or a non-finite value', () => {
    expect(snapValue(1.23, { gridSize: 0, snap: true })).toBe(1.23);
    expect(snapValue(1.23, { gridSize: -1, snap: true })).toBe(1.23);
    expect(snapValue(1.23, { gridSize: Number.NaN, snap: true })).toBe(1.23);
    expect(Number.isNaN(snapValue(Number.NaN, on))).toBe(true);
  });

  it('snapPoint returns a new point and does not change its input', () => {
    const input = Object.freeze({ x: 0.74, y: 1.1 });
    const out = snapPoint(input, on);
    expect(out).toEqual({ x: 0.5, y: 1 });
    expect(out).not.toBe(input);
    expect(input).toEqual({ x: 0.74, y: 1.1 });
  });
});

describe('the grid object (R4.1, AC5)', () => {
  function positions(g: ReturnType<typeof createGrid>): number[] {
    const geometry = (g.object as LineSegments).geometry as BufferGeometry;
    return Array.from(geometry.getAttribute('position').array);
  }
  function majors(g: ReturnType<typeof createGrid>): number[] {
    const geometry = (g.object as LineSegments).geometry as BufferGeometry;
    return Array.from(geometry.getAttribute('major').array);
  }

  it('has lines exactly one grid size apart, on the ground plane', () => {
    const g = createGrid(0.5);
    const p = positions(g);
    const xs = new Set<number>();
    for (let i = 0; i < p.length; i += 3) {
      expect(p[i + 2]).toBe(0);
    }
    // Lines of the first family run along y at fixed x: both ends of a segment share x.
    for (let i = 0; i < p.length; i += 12) xs.add(p[i] as number);
    const sorted = [...xs].sort((a, b) => a - b);
    expect(sorted).toHaveLength(2 * HALF_STEPS + 1);
    for (let i = 1; i < sorted.length; i++) {
      expect((sorted[i] as number) - (sorted[i - 1] as number)).toBeCloseTo(0.5, 9);
    }
    g.dispose();
  });

  it('a different size gives a different spacing', () => {
    const a = createGrid(0.3048);
    const b = createGrid(2);
    expect(a.size).toBe(0.3048);
    expect(Math.max(...positions(b))).toBeCloseTo(HALF_STEPS * 2, 9);
    expect(Math.max(...positions(a))).toBeCloseTo(HALF_STEPS * 0.3048, 4);
    a.dispose();
    b.dispose();
  });

  it('marks every tenth line as heavy', () => {
    const g = createGrid(1);
    const p = positions(g);
    const m = majors(g);
    const heavyXs = new Set<number>();
    const lightXs = new Set<number>();
    for (let i = 0; i < p.length / 3; i += 4) {
      const x = p[i * 3] as number;
      (m[i] === 1 ? heavyXs : lightXs).add(x);
    }
    for (const x of heavyXs) expect(Math.abs(Math.round(x) % MAJOR_EVERY)).toBe(0);
    for (const x of lightXs) expect(Math.round(x) % MAJOR_EVERY).not.toBe(0);
    expect(heavyXs.has(0)).toBe(true);
    g.dispose();
  });

  it('rejects a bad size before building anything', () => {
    expect(() => createGrid(0)).toThrow(RangeError);
    expect(() => createGrid(-1)).toThrow(RangeError);
    expect(() => createGrid(Number.NaN)).toThrow(RangeError);
    expect(() => createGrid(Infinity)).toThrow(RangeError);
  });

  it('dispose frees the geometry and the material', () => {
    const g = createGrid(1);
    const line = g.object as LineSegments;
    const geo = vi.fn();
    const mat = vi.fn();
    line.geometry.addEventListener('dispose', geo);
    (line.material as { addEventListener(t: string, f: () => void): void }).addEventListener(
      'dispose',
      mat,
    );
    g.dispose();
    expect(geo).toHaveBeenCalledTimes(1);
    expect(mat).toHaveBeenCalledTimes(1);
  });
});
