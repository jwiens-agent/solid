import { describe, expect, it } from 'vitest';
import { chordFromEvent, formatChord, parseChord } from '../src/index.js';

const f = (e: Parameters<typeof chordFromEvent>[0]) => {
  const c = chordFromEvent(e);
  return c ? formatChord(c) : null;
};

describe('chordFromEvent', () => {
  it('uses code for letters, ignoring Option-changed key', () => {
    expect(f({ code: 'KeyS', key: 'ß', altKey: true })).toBe('Alt+s');
  });
  it('keeps Shift as a modifier and lowercases the letter', () => {
    expect(f({ code: 'KeyZ', key: 'Z', ctrlKey: true, shiftKey: true })).toBe('Ctrl+Shift+z');
  });
  it('maps Digit and Numpad digits to the digit', () => {
    expect(f({ code: 'Digit1', key: '1' })).toBe('1');
    expect(f({ code: 'Numpad1', key: '1' })).toBe('1');
    expect(f({ code: 'Digit1', key: '!', shiftKey: true })).toBe('Shift+1');
  });
  it('returns null for bare modifiers', () => {
    expect(chordFromEvent({ code: 'ShiftLeft', key: 'Shift', shiftKey: true })).toBeNull();
    expect(chordFromEvent({ code: 'ControlLeft', key: 'Control', ctrlKey: true })).toBeNull();
    expect(chordFromEvent({ code: 'AltRight', key: 'Alt', altKey: true })).toBeNull();
    expect(chordFromEvent({ code: 'MetaLeft', key: 'Meta', metaKey: true })).toBeNull();
  });
  it('keeps named keys', () => {
    expect(f({ code: 'ArrowUp', key: 'ArrowUp', shiftKey: true })).toBe('Shift+ArrowUp');
    expect(f({ code: 'Escape', key: 'Escape' })).toBe('Escape');
    expect(f({ code: 'Space', key: ' ' })).toBe('Space');
    expect(f({ code: 'F2', key: 'F2' })).toBe('F2');
    expect(f({ code: 'PageDown', key: 'PageDown' })).toBe('PageDown');
    expect(f({ code: 'Delete', key: 'Delete' })).toBe('Delete');
  });
  it('returns null for unsupported keys', () => {
    expect(chordFromEvent({ code: 'Comma', key: ',' })).toBeNull();
    expect(chordFromEvent({ code: 'F13', key: 'F13' })).toBeNull();
    expect(chordFromEvent({})).toBeNull();
  });
  it('sets meta', () => {
    expect(f({ code: 'KeyK', key: 'k', metaKey: true })).toBe('Meta+k');
  });
});

describe('parseChord', () => {
  it('rejects bad text', () => {
    for (const t of ['', 'Ctrl+', 'Ctrl', '+a', 'Ctrl+Ctrl+a', 'Foo+a', 'Ctrl+,', 'F13']) {
      expect(() => parseChord(t), t).toThrow();
    }
  });
});
