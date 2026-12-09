import { describe, expect, it } from 'vitest';
import { createRecorder, formatSequence, parseChord, type Chord } from '../src/index.js';

const c = (t: string): Chord => parseChord(t);
const text = (r: { keys: Chord[] }): string => formatSequence(r.keys);

describe('createRecorder', () => {
  it('Ctrl+Shift+z completes at once', () => {
    const r = createRecorder();
    const s = r.feed(c('Ctrl+Shift+z'));
    expect(s.status).toBe('done');
    expect(text(s)).toBe('Ctrl+Shift+z');
  });

  it('s, r, Enter completes "s r"', () => {
    const r = createRecorder();
    expect(r.feed(c('s')).status).toBe('recording');
    expect(r.feed(c('r')).status).toBe('recording');
    expect(text({ keys: r.keys() })).toBe('s r');
    const s = r.feed(c('Enter'));
    expect(s.status).toBe('done');
    expect(text(s)).toBe('s r');
  });

  it('a single letter then Enter completes "s"', () => {
    const r = createRecorder();
    r.feed(c('b'));
    expect(text(r.feed(c('Enter')))).toBe('b');
  });

  it('ArrowUp completes at once, with or without a modifier', () => {
    expect(text(createRecorder().feed(c('ArrowUp')))).toBe('ArrowUp');
    expect(text(createRecorder().feed(c('Shift+ArrowUp')))).toBe('Shift+ArrowUp');
  });

  it('Enter and Backspace as a first chord are shortcuts, not edits', () => {
    expect(text(createRecorder().feed(c('Backspace')))).toBe('Backspace');
    expect(text(createRecorder().feed(c('Enter')))).toBe('Enter');
  });

  it('Backspace removes the last key, and returns to idle when empty', () => {
    const r = createRecorder();
    r.feed(c('s'));
    r.feed(c('r'));
    expect(text(r.feed(c('Backspace')))).toBe('s');
    const s = r.feed(c('Backspace'));
    expect(s.status).toBe('idle');
    expect(s.keys).toEqual([]);
    // idle again: a modifier chord completes
    expect(r.feed(c('Ctrl+a')).status).toBe('done');
  });

  it('Esc cancels, while idle and while recording', () => {
    const r = createRecorder();
    expect(r.feed(c('Escape')).status).toBe('cancelled');
    const r2 = createRecorder();
    r2.feed(c('s'));
    const s = r2.feed(c('Escape'));
    expect(s.status).toBe('cancelled');
    expect(s.keys).toEqual([]);
  });

  it('Shift+Escape is a shortcut, not a cancel', () => {
    expect(createRecorder().feed(c('Shift+Escape')).status).toBe('done');
  });

  it('refuses a key that cannot extend a combo, and keeps the state', () => {
    const r = createRecorder();
    r.feed(c('s'));
    for (const t of ['ArrowUp', 'Ctrl+r', 'Shift+r', 'Tab']) {
      const s = r.feed(c(t));
      expect(s.status).toBe('recording');
      expect(s.error).toMatch(/letters and digits/);
      expect(text(s)).toBe('s');
    }
  });

  it('ignores null (bare modifier) chords', () => {
    const r = createRecorder();
    expect(r.feed(null).status).toBe('idle');
    r.feed(c('s'));
    expect(r.feed(null).status).toBe('recording');
    expect(text({ keys: r.keys() })).toBe('s');
  });

  it('ignores keys after done or cancelled until reset()', () => {
    const r = createRecorder();
    r.feed(c('Ctrl+z'));
    expect(text(r.feed(c('Ctrl+y')))).toBe('Ctrl+z');
    expect(r.feed(c('Escape')).status).toBe('done');
    r.reset();
    expect(r.keys()).toEqual([]);
    expect(text(r.feed(c('Ctrl+y')))).toBe('Ctrl+y');
    const r2 = createRecorder();
    r2.feed(c('Escape'));
    expect(r2.feed(c('a')).status).toBe('cancelled');
    r2.reset();
    expect(r2.feed(c('a')).status).toBe('recording');
  });

  it('copies: changing a returned state or the input chord does not change the recorder', () => {
    const r = createRecorder();
    const input = c('s');
    const s = r.feed(input);
    s.keys[0]!.key = 'q';
    input.key = 'z';
    r.keys()[0]!.ctrl = true;
    expect(text({ keys: r.keys() })).toBe('s');
    expect(text(r.feed(c('r')))).toBe('s r');
  });
});
