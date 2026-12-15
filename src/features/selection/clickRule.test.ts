import { describe, expect, it } from 'vitest';
import type { SelectionItem } from '../../core/state';
import { clickResult, levelOf, stepUpResult } from './clickRule';

const room = (roomId: string): SelectionItem => ({ kind: 'room', roomId });
const surf = (roomId: string, face: 'north' | 'south' | 'east' | 'top'): SelectionItem => ({
  kind: 'surface',
  roomId,
  face,
});

describe('levelOf (D52)', () => {
  it('is room, surface or none, derived from the selection', () => {
    const sel = [room('A'), surf('B', 'north')];
    expect(levelOf(sel, 'A')).toBe('room');
    expect(levelOf(sel, 'B')).toBe('surface');
    expect(levelOf(sel, 'C')).toBe('none');
  });
  it('room wins when a room has both a room item and surface items', () => {
    expect(levelOf([surf('A', 'north'), room('A')], 'A')).toBe('room');
  });
});

describe('clickResult: plain click (D52 table)', () => {
  it('level none: selects the room only, replacing the selection', () => {
    expect(clickResult([], { roomId: 'A', face: 'north' }, false)).toEqual([room('A')]);
    expect(clickResult([room('B')], { roomId: 'A', face: 'north' }, false)).toEqual([room('A')]);
  });
  it('level room: selects that surface only', () => {
    expect(clickResult([room('A')], { roomId: 'A', face: 'east' }, false)).toEqual([
      surf('A', 'east'),
    ]);
    expect(clickResult([room('A'), room('B')], { roomId: 'A', face: 'east' }, false)).toEqual([
      surf('A', 'east'),
    ]);
  });
  it('level surface: selects that surface only', () => {
    const sel = [surf('A', 'north'), surf('A', 'top')];
    expect(clickResult(sel, { roomId: 'A', face: 'east' }, false)).toEqual([surf('A', 'east')]);
    expect(clickResult(sel, { roomId: 'A', face: 'north' }, false)).toEqual([surf('A', 'north')]);
  });
  it('a click on another room replaces the selection with that room', () => {
    expect(clickResult([surf('A', 'north')], { roomId: 'B', face: 'south' }, false)).toEqual([
      room('B'),
    ]);
    expect(clickResult([room('A')], { roomId: 'B', face: 'south' }, false)).toEqual([room('B')]);
  });
  it('a click on empty space clears', () => {
    expect(clickResult([room('A'), surf('B', 'top')], null, false)).toEqual([]);
  });
});

describe('clickResult: Shift-click (D52 table, Q20)', () => {
  it('level none: adds the room', () => {
    expect(clickResult([], { roomId: 'A', face: 'north' }, true)).toEqual([room('A')]);
    expect(clickResult([room('B')], { roomId: 'A', face: 'north' }, true)).toEqual([
      room('B'),
      room('A'),
    ]);
  });
  it('level room: removes the room, whichever of its surfaces was hit', () => {
    expect(clickResult([room('A'), room('B')], { roomId: 'A', face: 'top' }, true)).toEqual([
      room('B'),
    ]);
    expect(clickResult([room('A')], { roomId: 'A', face: 'top' }, true)).toEqual([]);
  });
  it('level surface: adds a surface that is not selected', () => {
    expect(clickResult([surf('A', 'north')], { roomId: 'A', face: 'east' }, true)).toEqual([
      surf('A', 'north'),
      surf('A', 'east'),
    ]);
  });
  it('level surface: removes a selected surface', () => {
    expect(
      clickResult([surf('A', 'north'), surf('A', 'east')], { roomId: 'A', face: 'north' }, true),
    ).toEqual([surf('A', 'east')]);
  });
  it('level surface: the last surface of a room toggled off unselects the room', () => {
    const out = clickResult([surf('A', 'north'), room('B')], { roomId: 'A', face: 'north' }, true);
    expect(out).toEqual([room('B')]);
    expect(levelOf(out, 'A')).toBe('none');
  });
  it('mixed selection: each room follows its own level', () => {
    const sel = [room('A'), surf('B', 'north')];
    expect(clickResult(sel, { roomId: 'B', face: 'east' }, true)).toEqual([
      room('A'),
      surf('B', 'north'),
      surf('B', 'east'),
    ]);
    expect(clickResult(sel, { roomId: 'A', face: 'east' }, true)).toEqual([surf('B', 'north')]);
    expect(clickResult(sel, { roomId: 'C', face: 'east' }, true)).toEqual([...sel, room('C')]);
  });
  it('empty space keeps the selection', () => {
    const sel = [room('A')];
    expect(clickResult(sel, null, true)).toEqual(sel);
  });
  it('never mutates its input', () => {
    const sel = Object.freeze([Object.freeze(room('A'))]);
    expect(() => clickResult(sel, { roomId: 'A', face: 'top' }, true)).not.toThrow();
  });
});

describe('stepUpResult (D53)', () => {
  it('surfaces of two rooms become those two rooms, each once', () => {
    expect(stepUpResult([surf('A', 'north'), surf('B', 'top'), surf('A', 'east')])).toEqual([
      room('A'),
      room('B'),
    ]);
  });
  it('rooms and surfaces become the rooms', () => {
    expect(stepUpResult([room('C'), surf('A', 'north'), surf('C', 'top')])).toEqual([
      room('C'),
      room('A'),
    ]);
  });
  it('rooms only clear; empty stays empty', () => {
    expect(stepUpResult([room('A'), room('B')])).toEqual([]);
    expect(stepUpResult([])).toEqual([]);
  });
});
