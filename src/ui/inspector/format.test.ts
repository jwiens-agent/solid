// Inspector text formats in IP and SI (PLAN T14 AC 9).
import { describe, expect, it } from 'vitest';
import { deriveSurfaces } from '../../model/surfaces';
import { createRoom } from '../../model/room';
import { emptyModel } from '../../core/state';
import {
  boundaryLabel,
  extents,
  normalLabel,
  overlapText,
  partnerName,
  selectionCount,
  typeDisagrees,
  unitSystem,
  vertexText,
} from './format';

const FT = 0.3048;
const size = 10 * FT;
const model = {
  ...emptyModel(),
  rooms: [
    createRoom({
      id: 'a',
      name: 'Room 1',
      x: 0,
      y: 0,
      width: size,
      depth: size,
      base: 0,
      height: size,
    }),
    createRoom({
      id: 'b',
      name: 'Room 2',
      x: size,
      y: 4 * FT,
      width: size,
      depth: size,
      base: 0,
      height: size,
    }),
  ],
};
const set = deriveSurfaces(model);
const east = set.get('a:east')!;

describe('inspector formats', () => {
  it('maps the unit setting', () => {
    expect(unitSystem('IP')).toBe('ip');
    expect(unitSystem('SI')).toBe('si');
  });

  it('labels boundary conditions, normals and partners', () => {
    expect(boundaryLabel('outdoors')).toBe('Outdoors');
    expect(boundaryLabel('ground')).toBe('Ground');
    expect(boundaryLabel('surface')).toBe('Surface (faces another room)');
    expect(normalLabel('east')).toBe('+x');
    expect(normalLabel('north')).toBe('+y');
    expect(normalLabel('top')).toBe('+z, up');
    expect(normalLabel('bottom')).toBe('-z, down');
    expect(partnerName('Room 2', 'west')).toBe('Room 2 · Wall 4');
    expect(partnerName('A', 'top', 'ceiling')).toBe('A · Ceiling 1');
    expect(partnerName('A', 'top', 'roof')).toBe('A · Roof 1');
  });

  it('formats an overlap size and area in IP and SI', () => {
    const p = east.partners[0]!;
    expect(p.full).toBe(false);
    expect(extents(p.overlap)).toEqual([expect.closeTo(6 * FT, 5), expect.closeTo(10 * FT, 5)]);
    expect(overlapText(p, 'ip')).toBe("6' × 10' · 60.00 ft²");
    expect(overlapText(p, 'si')).toBe('1.829 m × 3.048 m · 5.57 m²');
  });

  it('formats vertices', () => {
    expect(vertexText({ x: FT, y: 0, z: 2 * FT }, 'ip')).toBe("(1', 0\", 2')");
    expect(vertexText({ x: 1, y: 0.5, z: 0 }, 'si')).toBe('(1 m, 0.5 m, 0 m)');
  });

  it('flags a type that disagrees with the boundary', () => {
    const s = (effective: string, boundary: string, overridden = true) =>
      typeDisagrees({ type: { auto: 'x', effective, overridden }, boundary } as never);
    expect(s('externalWall', 'surface')).toBe(true);
    expect(s('internalWall', 'outdoors')).toBe(true);
    expect(s('ceiling', 'ground')).toBe(true);
    expect(s('roof', 'surface')).toBe(true);
    expect(s('externalWall', 'outdoors')).toBe(false);
    expect(s('internalWall', 'surface')).toBe(false);
    expect(s('floor', 'outdoors')).toBe(false);
    expect(s('externalWall', 'surface', false)).toBe(false);
  });

  it('counts the selection by kind (D38)', () => {
    expect(selectionCount(0, 0)).toBe('Nothing selected');
    expect(selectionCount(1, 1)).toBe('1 room, 1 surface selected');
    expect(selectionCount(1, 2)).toBe('1 room, 2 surfaces selected');
    expect(selectionCount(0, 2)).toBe('2 surfaces selected');
    expect(selectionCount(3, 0)).toBe('3 rooms selected');
  });
});
