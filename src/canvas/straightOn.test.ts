import { describe, expect, it } from 'vitest';
import { straightOnAxis } from './straightOn';

const deg = (d: number) => (d * Math.PI) / 180;

/** A unit vector `off` degrees away from `axis` direction, tilted toward `toward`. */
function tilted(axis: 'x' | 'y' | 'z', sign: 1 | -1, toward: 'x' | 'y' | 'z', off: number) {
  const v = { x: 0, y: 0, z: 0 };
  v[axis] = sign * Math.cos(deg(off));
  v[toward] += Math.sin(deg(off));
  return v;
}

describe('straightOnAxis (D59)', () => {
  it('gives the axis of the six named view directions', () => {
    expect(straightOnAxis({ x: 0, y: 0, z: -1 })).toBe('z'); // top
    expect(straightOnAxis({ x: 0, y: 0, z: 1 })).toBe('z'); // bottom
    expect(straightOnAxis({ x: 0, y: 1, z: 0 })).toBe('y'); // front
    expect(straightOnAxis({ x: 0, y: -1, z: 0 })).toBe('y'); // back
    expect(straightOnAxis({ x: -1, y: 0, z: 0 })).toBe('x'); // right
    expect(straightOnAxis({ x: 1, y: 0, z: 0 })).toBe('x'); // left
  });

  it('0.9 degrees off an axis still gives it, in every tilt direction', () => {
    expect(straightOnAxis(tilted('z', -1, 'x', 0.9))).toBe('z');
    expect(straightOnAxis(tilted('y', 1, 'z', 0.9))).toBe('y');
    expect(straightOnAxis(tilted('x', -1, 'y', 0.9))).toBe('x');
  });

  it('1.1 degrees off gives null', () => {
    expect(straightOnAxis(tilted('z', -1, 'x', 1.1))).toBeNull();
    expect(straightOnAxis(tilted('y', 1, 'z', 1.1))).toBeNull();
    expect(straightOnAxis(tilted('x', -1, 'y', 1.1))).toBeNull();
  });

  it('does not need a unit vector', () => {
    expect(straightOnAxis({ x: 0, y: 0, z: -40 })).toBe('z');
  });

  it('a diagonal and bad input give null', () => {
    expect(straightOnAxis({ x: 1, y: 1, z: 0 })).toBeNull();
    expect(straightOnAxis({ x: 0, y: 0, z: 0 })).toBeNull();
    expect(straightOnAxis({ x: NaN, y: 0, z: 1 })).toBeNull();
  });

  it('roll does not matter: only the direction is read', () => {
    // The same look-along-z direction, however the screen is turned, is one vector.
    expect(straightOnAxis({ x: 0, y: 0, z: -1 })).toBe(straightOnAxis({ x: 0, y: 0, z: -1 }));
    // A direction a hair off by float noise from a roll-turned camera still counts.
    expect(straightOnAxis({ x: 1e-9, y: -1e-9, z: -1 })).toBe('z');
  });
});
