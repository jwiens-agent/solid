import { describe, expect, it } from 'vitest';
import { classify, formatSequence, parseSequence, sequenceEquals } from '../src/index.js';

const kind = (t: string) => classify(parseSequence(t));

describe('classify', () => {
  it('accepts the §3.3 examples', () => {
    expect(kind('Ctrl+Z')).toEqual({ kind: 'modifier' });
    expect(kind('Alt+N')).toEqual({ kind: 'modifier' });
    expect(kind('Shift+1')).toEqual({ kind: 'modifier' });
    expect(kind('s r')).toEqual({ kind: 'combo' });
    expect(kind('b')).toEqual({ kind: 'combo' });
    expect(kind('Delete')).toEqual({ kind: 'single' });
    expect(kind('ArrowUp')).toEqual({ kind: 'single' });
    expect(kind('Shift+ArrowUp')).toEqual({ kind: 'single' });
    expect(kind('F2')).toEqual({ kind: 'single' });
    expect(kind('PageUp')).toEqual({ kind: 'single' });
  });
  const c = (key: string, m: Partial<Record<'ctrl' | 'alt' | 'shift' | 'meta', boolean>> = {}) => ({
    key,
    ctrl: false,
    alt: false,
    shift: false,
    meta: false,
    ...m,
  });
  it('rejects invalid shapes', () => {
    expect(classify([])).toHaveProperty('error');
    expect(classify([c('a', { ctrl: true }), c('b')])).toHaveProperty('error'); // modifier in combo
    expect(classify([c('a'), c('b', { shift: true })])).toHaveProperty('error');
    expect(classify([c(',')])).toHaveProperty('error'); // punctuation
    expect(classify([c(',', { ctrl: true })])).toHaveProperty('error');
    expect(classify([c('Shift', { shift: true })])).toHaveProperty('error'); // Shift alone
    expect(classify([c('a'), c('Enter')])).toHaveProperty('error'); // named key in combo
  });
  it('parseSequence throws for them', () => {
    for (const t of [
      '',
      '   ',
      'Ctrl+a b',
      'a Shift+b',
      'Ctrl+,',
      'Shift',
      'a Enter',
      'Ctrl+Shift',
    ]) {
      expect(() => parseSequence(t), t).toThrow();
    }
  });
});

describe('parse / format', () => {
  it('round-trips every kind', () => {
    for (const t of [
      'Ctrl+Shift+z',
      's r',
      'b',
      'Shift+ArrowUp',
      'Delete',
      'F2',
      'Ctrl+Alt+Shift+Meta+k',
      '1 2 3',
      'Space',
    ]) {
      expect(formatSequence(parseSequence(t))).toBe(t);
      const s = parseSequence(t);
      expect(sequenceEquals(parseSequence(formatSequence(s)), s)).toBe(true);
    }
  });
  it('is case-insensitive and canonical', () => {
    expect(formatSequence(parseSequence('shift+ctrl+Z'))).toBe('Ctrl+Shift+z');
    expect(formatSequence(parseSequence('meta+alt+ctrl+shift+K'))).toBe('Ctrl+Alt+Shift+Meta+k');
    expect(formatSequence(parseSequence('S  R'))).toBe('s r');
    expect(formatSequence(parseSequence('shift+arrowup'))).toBe('Shift+ArrowUp');
    expect(formatSequence(parseSequence('ESCAPE'))).toBe('Escape');
  });
  it('sequenceEquals', () => {
    expect(sequenceEquals(parseSequence('s r'), parseSequence('S R'))).toBe(true);
    expect(sequenceEquals(parseSequence('s'), parseSequence('s r'))).toBe(false);
    expect(sequenceEquals(parseSequence('Ctrl+s'), parseSequence('s'))).toBe(false);
  });
});
