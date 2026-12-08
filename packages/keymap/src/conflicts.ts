import { formatSequence, parseSequence, type Sequence } from './sequence.js';

export interface BindingLike {
  command: string;
  keys: Sequence;
  context?: string;
}

export interface Conflict {
  keys: Sequence;
  context: string;
  commands: string[];
}

/**
 * Same keys, same context, different commands (A9, D22). A prefix (`s` and `s r`), one command
 * bound twice to the same keys, and the same keys in two contexts are not conflicts.
 */
export function findConflicts(bindings: BindingLike[]): Conflict[] {
  const groups = new Map<string, Conflict>();
  for (const b of bindings) {
    const context = b.context ?? 'global';
    const id = `${context}\u0000${formatSequence(b.keys)}`;
    let g = groups.get(id);
    if (!g) {
      g = { keys: b.keys, context, commands: [] };
      groups.set(id, g);
    }
    if (!g.commands.includes(b.command)) g.commands.push(b.command);
  }
  return [...groups.values()].filter((g) => g.commands.length > 1);
}

// Chords Chrome and Firefox keep for themselves: page script cannot cancel them.
export const RESERVED_RAW = [
  'Ctrl+w',
  'Ctrl+t',
  'Ctrl+n',
  'Ctrl+Shift+w',
  'Ctrl+Shift+t',
  'Ctrl+Shift+n',
  'Ctrl+Tab',
  'Ctrl+Shift+Tab',
  'Ctrl+PageUp',
  'Ctrl+PageDown',
  'Ctrl+Shift+PageUp',
  'Ctrl+Shift+PageDown',
  'Alt+F4',
  'Ctrl+F4',
  'Meta+w',
  'Meta+t',
  'Meta+n',
  'Meta+q',
  'Meta+Shift+w',
  'Meta+Shift+t',
  'Meta+Shift+n',
  'Ctrl+Shift+r',
  'Ctrl+r',
  'F5',
  'Ctrl+F5',
];

// Canonical form, so every entry matches what formatSequence produces.
export const RESERVED: ReadonlySet<string> = new Set(
  RESERVED_RAW.map((s) => formatSequence(parseSequence(s))),
);

/** True when the browser keeps this shortcut and the page cannot take it. */
export function browserReserved(seq: Sequence): boolean {
  return seq.length === 1 && RESERVED.has(formatSequence(seq));
}
