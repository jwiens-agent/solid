// What the shortcut manager shows, worked out from a draft table (PLAN T16, A9, D34, D35).
// Pure functions: no React, no DOM.
import {
  browserReserved,
  findConflicts,
  formatSequence,
  type Binding,
  type BindingTable,
  type Sequence,
} from '@solid/keymap';
import type { RegisteredCommand } from '../../core/command';

/** Another command that uses the same keys. */
export interface Other {
  command: string;
  name: string;
  context: string;
}

export interface ChipModel {
  keys: Sequence;
  text: string;
  context: string;
  reserved: boolean;
  /** Same keys on a command in a different context: allowed, shown (R3.9). */
  shared: Other[];
  /** Same keys on a different command in the same context: blocks Save (A9). */
  conflicts: Other[];
}

export interface RowModel {
  command: RegisteredCommand;
  chips: ChipModel[];
}

export interface ConflictModel {
  context: string;
  text: string;
  commands: Other[];
}

export interface Model {
  rows: RowModel[];
  conflicts: ConflictModel[];
}

export function contextOf(b: Binding): string {
  return b.context ?? 'global';
}

function others(
  all: Binding[],
  text: string,
  exceptCommand: string | null,
  names: Map<string, string>,
): Other[] {
  const out: Other[] = [];
  for (const b of all) {
    if (b.command === exceptCommand || formatSequence(b.keys) !== text) continue;
    if (out.some((o) => o.command === b.command)) continue;
    out.push({
      command: b.command,
      name: names.get(b.command) ?? b.command,
      context: contextOf(b),
    });
  }
  return out;
}

export function buildModel(draft: BindingTable, commands: readonly RegisteredCommand[]): Model {
  const all = draft.all();
  const names = new Map(commands.map((c) => [c.id, c.name]));
  const rows = commands.map((command): RowModel => {
    const chips = draft.forCommand(command.id).map((keys): ChipModel => {
      const text = formatSequence(keys);
      const same = others(all, text, command.id, names);
      return {
        keys,
        text,
        context: command.keyContext,
        reserved: browserReserved(keys),
        shared: same.filter((o) => o.context !== command.keyContext),
        conflicts: same.filter((o) => o.context === command.keyContext),
      };
    });
    return { command, chips };
  });
  const conflicts = findConflicts(all).map((c): ConflictModel => {
    const text = formatSequence(c.keys);
    return {
      context: c.context,
      text,
      commands: c.commands.map((id) => ({
        command: id,
        name: names.get(id) ?? id,
        context: c.context,
      })),
    };
  });
  return { rows, conflicts };
}

/** Every command bound to exactly these keys, in every context, one entry per command. */
export function commandsOnKeys(
  draft: BindingTable,
  commands: readonly RegisteredCommand[],
  keys: Sequence,
): Other[] {
  const names = new Map(commands.map((c) => [c.id, c.name]));
  return others(draft.all(), formatSequence(keys), null, names);
}

/** Matches the name, the description or the formatted keys, ignoring case. */
export function matchesText(row: RowModel, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q === '') return true;
  const { name, description } = row.command;
  return (
    name.toLowerCase().includes(q) ||
    description.toLowerCase().includes(q) ||
    row.chips.some((c) => c.text.toLowerCase().includes(q))
  );
}
