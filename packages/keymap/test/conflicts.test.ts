import { describe, expect, it } from 'vitest';
import {
  browserReserved,
  findConflicts,
  formatSequence,
  parseSequence,
  type Binding,
} from '../src/index.js';

const b = (command: string, keys: string, context?: string): Binding => ({
  command,
  keys: parseSequence(keys),
  ...(context ? { context } : {}),
});

describe('findConflicts', () => {
  it('reports the same keys on two commands in one context', () => {
    const r = findConflicts([b('a', 'Ctrl+K'), b('b', 'ctrl+k'), b('c', 'Ctrl+J')]);
    expect(r).toHaveLength(1);
    expect(formatSequence(r[0]!.keys)).toBe('Ctrl+k');
    expect(r[0]).toMatchObject({ context: 'global', commands: ['a', 'b'] });
  });
  it('does not report a prefix', () => {
    expect(findConflicts([b('a', 's'), b('b', 's r')])).toEqual([]);
  });
  it('does not report one command bound twice to the same keys', () => {
    expect(findConflicts([b('a', 'Ctrl+K'), b('a', 'Ctrl+K')])).toEqual([]);
  });
  it('does not report the same keys in different contexts', () => {
    expect(
      findConflicts([
        b('nudge.left', 'ArrowLeft'),
        b('paste.side.left', 'ArrowLeft', 'pastePreview'),
      ]),
    ).toEqual([]);
  });
  it('reports conflicts inside a non-global context', () => {
    const r = findConflicts([b('x', 'Tab', 'pastePreview'), b('y', 'Tab', 'pastePreview')]);
    expect(r[0]).toMatchObject({ context: 'pastePreview', commands: ['x', 'y'] });
  });
  it('treats an omitted context as global', () => {
    expect(findConflicts([b('a', 'b'), b('c', 'b', 'global')])).toHaveLength(1);
  });
});

describe('browserReserved', () => {
  it('flags browser-owned shortcuts', () => {
    for (const t of [
      'Ctrl+W',
      'Ctrl+T',
      'Ctrl+N',
      'Ctrl+Tab',
      'Ctrl+Shift+Tab',
      'Ctrl+Shift+T',
      'Alt+F4',
    ]) {
      expect(browserReserved(parseSequence(t)), t).toBe(true);
    }
  });
  it('does not flag others', () => {
    for (const t of ['Ctrl+Z', 'Alt+N', 'w', 'Ctrl+S', 'n t']) {
      expect(browserReserved(parseSequence(t)), t).toBe(false);
    }
  });
});
