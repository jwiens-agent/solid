import { describe, expect, it } from 'vitest';
import { REGIONS, directionForRegion, regionFromPoint, regionName } from './orbitCube';

describe('T10 tester: orbit cube regions', () => {
  it('has 26 distinct regions: 6 faces, 12 edges, 8 corners', () => {
    expect(REGIONS).toHaveLength(26);
    expect(new Set(REGIONS.map((r) => r.join(','))).size).toBe(26);
    const kinds = REGIONS.map((r) => r.filter((v) => v !== 0).length);
    expect(kinds.filter((k) => k === 1)).toHaveLength(6);
    expect(kinds.filter((k) => k === 2)).toHaveLength(12);
    expect(kinds.filter((k) => k === 3)).toHaveLength(8);
  });
  it('Top face looks straight down, an edge at 45 degrees, a corner isometric', () => {
    const top = directionForRegion([0, 0, 1]);
    expect(top).toEqual({ x: 0, y: 0, z: -1 });
    const edge = directionForRegion([0, -1, 1]);
    expect(Math.abs(edge.z)).toBeCloseTo(Math.SQRT1_2, 6);
    const c = directionForRegion([1, 1, 1]);
    expect(Math.abs(c.x)).toBeCloseTo(1 / Math.sqrt(3), 6);
    expect(Math.abs(c.y)).toBeCloseTo(1 / Math.sqrt(3), 6);
    expect(Math.abs(c.z)).toBeCloseTo(1 / Math.sqrt(3), 6);
  });
  it('every direction is unit length and every point maps to its region', () => {
    for (const r of REGIONS) {
      const d = directionForRegion(r);
      expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 9);
      expect(regionName(r).length).toBeGreaterThan(0);
    }
    expect(regionFromPoint({ x: 0, y: 0, z: 0.5 })).toEqual([0, 0, 1]);
    expect(regionFromPoint({ x: 0.5, y: -0.5, z: 0.5 })).toEqual([1, -1, 1]);
  });
});
