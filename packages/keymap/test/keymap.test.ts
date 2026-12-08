import { describe, expect, it } from 'vitest';
import { BindingTable, formatSequence, parseSequence, type Binding } from '../src/index.js';

const b = (command: string, keys: string, context?: string): Binding => ({
  command,
  keys: parseSequence(keys),
  ...(context ? { context } : {}),
});
const defaults = [
  b('edit.undo', 'Ctrl+Z'),
  b('edit.redo', 'Ctrl+Y'),
  b('edit.redo', 'Ctrl+Shift+Z'),
  b('selection.selectRoom', 's r'),
  b('nudge.left', 'ArrowLeft'),
  b('paste.side.left', 'ArrowLeft', 'pastePreview'),
];
const keys = (t: BindingTable, id: string) => t.forCommand(id).map(formatSequence);

describe('BindingTable', () => {
  it('starts with the defaults', () => {
    const t = new BindingTable(defaults);
    expect(t.all()).toHaveLength(6);
    expect(keys(t, 'edit.redo')).toEqual(['Ctrl+y', 'Ctrl+Shift+z']);
    expect(t.overrides()).toEqual({});
    expect(t.forCommand('nope')).toEqual([]);
  });
  it('set, reset(one), reset()', () => {
    const t = new BindingTable(defaults);
    t.set('edit.undo', [parseSequence('Ctrl+U')]);
    t.set('selection.selectRoom', [parseSequence('r r')]);
    expect(keys(t, 'edit.undo')).toEqual(['Ctrl+u']);
    expect(t.overrides()).toEqual({ 'edit.undo': ['Ctrl+u'], 'selection.selectRoom': ['r r'] });
    t.reset('edit.undo');
    expect(keys(t, 'edit.undo')).toEqual(['Ctrl+z']);
    expect(Object.keys(t.overrides())).toEqual(['selection.selectRoom']);
    t.reset();
    expect(t.overrides()).toEqual({});
    expect(keys(t, 'selection.selectRoom')).toEqual(['s r']);
  });
  it('overrides() holds only differences; setting the defaults again clears the override', () => {
    const t = new BindingTable(defaults);
    t.set('edit.undo', [parseSequence('ctrl+z')]);
    expect(t.overrides()).toEqual({});
  });
  it('[] unbinds', () => {
    const t = new BindingTable(defaults);
    t.set('edit.undo', []);
    expect(t.forCommand('edit.undo')).toEqual([]);
    expect(t.overrides()).toEqual({ 'edit.undo': [] });
    expect(t.commandsFor(parseSequence('Ctrl+Z'))).toEqual([]);
    const t2 = new BindingTable(defaults, { 'edit.redo': [] });
    expect(t2.forCommand('edit.redo')).toEqual([]);
    expect(keys(t2, 'edit.undo')).toEqual(['Ctrl+z']);
  });
  it('applies saved overrides and still gives a later-added default', () => {
    const saved = { 'edit.undo': ['Ctrl+U'] };
    const later = [...defaults, b('grid.toggleSnap', 'g s')];
    const t = new BindingTable(later, saved);
    expect(keys(t, 'edit.undo')).toEqual(['Ctrl+u']);
    expect(keys(t, 'grid.toggleSnap')).toEqual(['g s']);
    expect(t.overrides()).toEqual({ 'edit.undo': ['Ctrl+u'] });
  });
  it('ignores invalid override sequences and binds commands that have no default', () => {
    const t = new BindingTable(defaults, {
      'edit.undo': ['Ctrl+,', 'Ctrl+U'],
      'view.top': ['v t'],
    });
    expect(keys(t, 'edit.undo')).toEqual(['Ctrl+u']);
    expect(keys(t, 'view.top')).toEqual(['v t']);
    expect(t.all().find((x) => x.command === 'view.top')?.context).toBe('global');
    t.reset('view.top');
    expect(t.forCommand('view.top')).toEqual([]);
    expect(t.overrides()).toEqual({ 'edit.undo': ['Ctrl+u'] });
  });
  it('set keeps the command context', () => {
    const t = new BindingTable(defaults);
    t.set('paste.side.left', [parseSequence('Shift+ArrowLeft')]);
    expect(t.all().find((x) => x.command === 'paste.side.left')?.context).toBe('pastePreview');
    expect(t.all().find((x) => x.command === 'paste.side.left')?.keys).toEqual([
      parseSequence('Shift+ArrowLeft')[0],
    ]);
  });
  it('commandsFor filters by context', () => {
    const t = new BindingTable(defaults);
    const left = parseSequence('ArrowLeft');
    expect(t.commandsFor(left).sort()).toEqual(['nudge.left', 'paste.side.left']);
    expect(t.commandsFor(left, 'global')).toEqual(['nudge.left']);
    expect(t.commandsFor(left, 'pastePreview')).toEqual(['paste.side.left']);
    expect(t.commandsFor(left, 'other')).toEqual([]);
    expect(t.commandsFor(parseSequence('s'))).toEqual([]);
  });
  it('does not alias the caller arrays', () => {
    const t = new BindingTable(defaults);
    t.forCommand('edit.undo')[0]![0]!.key = 'q';
    expect(keys(t, 'edit.undo')).toEqual(['Ctrl+z']);
  });
});
