import { describe, expect, it } from 'vitest';
import { makePayload, parsePayload, serializePayload } from './format';
import { box, modelOf } from '../model/testFixtures';

const two = () =>
  modelOf(
    box(0, 0, 4, 3, 0, 3, 'A', { north: 'internalWall', top: 'roof' }),
    box(10, 2, 2, 2, 1, 2, 'B'),
  );

describe('clipboard format (AC1)', () => {
  it('round-trips a two-room payload with overrides', () => {
    const p = makePayload(two(), ['A', 'B']);
    const back = parsePayload(JSON.parse(serializePayload(p)));
    expect(back).toEqual(p);
    expect('error' in back).toBe(false);
    expect(p.rooms[0]!.typeOverrides).toEqual({ north: 'internalWall', top: 'roof' });
    expect(p.bounds).toEqual({ min: { x: 0, y: 0, z: 0 }, max: { x: 12, y: 4, z: 3 } });
  });

  it('is a copy by value: model edits do not change it', () => {
    const m = two();
    const p = makePayload(m, ['A']);
    expect(p.rooms[0]).not.toBe(m.rooms[0]);
    expect(p.rooms[0]!.typeOverrides).not.toBe(m.rooms[0]!.typeOverrides);
    const edited = { ...m.rooms[0]!, x: 99 };
    expect(edited.x).toBe(99);
    expect(p.rooms[0]!.x).toBe(0);
  });

  it('refuses a wrong format, each with its message', () => {
    const good = JSON.parse(serializePayload(makePayload(two(), ['A'])));
    for (const bad of [null, 'x', [], {}, { ...good, format: 'solid-project' }]) {
      expect(parsePayload(bad)).toEqual({ error: 'not solid clipboard data (wrong format)' });
    }
  });

  it('refuses version 2 as made by a newer version', () => {
    const good = JSON.parse(serializePayload(makePayload(two(), ['A'])));
    const r = parsePayload({ ...good, version: 2 });
    expect(r).toEqual({ error: expect.stringContaining('made by a newer version of solid') });
    expect(parsePayload({ ...good, version: 0 })).toHaveProperty('error');
    expect(parsePayload({ ...good, version: '1' })).toHaveProperty('error');
  });

  it('refuses a bad room, naming the room and the field', () => {
    const good = JSON.parse(serializePayload(makePayload(two(), ['A', 'B'])));
    good.rooms[1].width = 0;
    expect(parsePayload(good)).toEqual({ error: 'room 2: width must be greater than zero' });
    good.rooms[1] = 5;
    expect(parsePayload(good)).toEqual({ error: 'room 2: a room must be an object' });
    expect(parsePayload({ ...good, rooms: [] })).toEqual({ error: 'the clipboard has no rooms' });
  });

  it('refuses bad bounds', () => {
    const good = JSON.parse(serializePayload(makePayload(two(), ['A'])));
    expect(parsePayload({ ...good, bounds: undefined })).toHaveProperty('error');
    good.bounds.max.z = 'a';
    expect(parsePayload(good)).toEqual({ error: 'bounds.max.z must be a finite number' });
  });

  it('refuses bounds that do not enclose the rooms or are inverted (D1)', () => {
    const good = JSON.parse(serializePayload(makePayload(two(), ['A', 'B'])));
    const small = { ...good, bounds: { min: good.bounds.min, max: { x: 5, y: 4, z: 3 } } };
    expect(parsePayload(small)).toEqual({ error: 'the bounds do not match the rooms' });
    const inverted = { ...good, bounds: { min: good.bounds.max, max: good.bounds.min } };
    expect(parsePayload(inverted)).toHaveProperty('error');
  });

  it('makePayload refuses an empty selection', () => {
    expect(() => makePayload(two(), ['nope'])).toThrow(RangeError);
  });
});
