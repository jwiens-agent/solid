import { describe, expect, it } from 'vitest';
import { STRAIGHT_ON_TOLERANCE_DEG, straightOnAxis } from './straightOn';

// Tester cases for AC1 (T34): edges of the 1 degree tolerance (D59), sign, length, bad input.
const rad = (d: number) => (d * Math.PI) / 180;
const tilt = (off: number, scale = 1) => ({
  x: scale * Math.sin(rad(off)),
  y: 0,
  z: -scale * Math.cos(rad(off)),
});

describe('straightOnAxis edges (tester)', () => {
  it('the tolerance constant is 1 degree', () => {
    expect(STRAIGHT_ON_TOLERANCE_DEG).toBe(1);
  });
  it('1.0 degrees is straight-on, 1.01 and 2 are not (so a 2 degree tolerance would fail)', () => {
    expect(straightOnAxis(tilt(1.0))).toBe('z');
    expect(straightOnAxis(tilt(1.01))).toBeNull();
    expect(straightOnAxis(tilt(1.5))).toBeNull();
    expect(straightOnAxis(tilt(2))).toBeNull();
  });
  it('is symmetric in sign and in the tilt direction', () => {
    expect(straightOnAxis(tilt(-0.9))).toBe('z');
    expect(straightOnAxis(tilt(-1.1))).toBeNull();
    expect(straightOnAxis({ x: 0, y: 0.015, z: 1 })).toBe('z'); // 0.86 degrees
    expect(straightOnAxis({ x: 0, y: 0.02, z: 1 })).toBeNull(); // 1.15 degrees
  });
  it('length does not matter', () => {
    expect(straightOnAxis(tilt(0.5, 1000))).toBe('z');
    expect(straightOnAxis(tilt(1.5, 0.001))).toBeNull();
  });
  it('45 degrees, diagonals and an oblique home-like direction are null', () => {
    expect(straightOnAxis({ x: 1, y: 1, z: 0 })).toBeNull();
    expect(straightOnAxis({ x: 0, y: 1, z: -1 })).toBeNull();
    expect(straightOnAxis({ x: -0.5, y: 0.7, z: -0.5 })).toBeNull();
  });
  it('rejects zero, NaN and infinite vectors', () => {
    expect(straightOnAxis({ x: 0, y: 0, z: 0 })).toBeNull();
    expect(straightOnAxis({ x: NaN, y: 0, z: 1 })).toBeNull();
    expect(straightOnAxis({ x: Infinity, y: 0, z: 1 })).toBeNull();
  });
});
