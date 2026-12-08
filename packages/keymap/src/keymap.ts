import type { Chord } from './chord.js';
import {
  classify,
  formatSequence,
  parseSequence,
  sequenceEquals,
  type Sequence,
} from './sequence.js';

export interface Binding {
  command: string;
  keys: Sequence;
  /** Default 'global'. */
  context?: string;
}

/** Command id -> formatted sequences. `[]` means unbound. */
export type Overrides = Record<string, string[]>;

/** Options for BindingTable (rev 3, D34). */
export interface BindingTableOptions {
  /** Command id -> keyboard context. Read once, with Object.entries; the table keeps its own copy. */
  contexts?: Readonly<Record<string, string>>;
}

const GLOBAL = 'global';

/** Copy a chord by reading its five fields, so typed objects with getters become plain data. */
function copyChord(c: Chord): Chord {
  return { key: c.key, ctrl: c.ctrl, alt: c.alt, shift: c.shift, meta: c.meta };
}

/**
 * The binding table: default bindings plus user overrides. A command's context comes from
 * `opts.contexts`, else from its defaults, else it is 'global'. `set` never changes it.
 */
export class BindingTable {
  private readonly defaults: Binding[];
  private readonly contexts = new Map<string, string>();
  private readonly defaultKeys = new Map<string, string[]>();
  private readonly order: string[] = [];
  private readonly inOrder = new Set<string>();
  private readonly current = new Map<string, Sequence[]>();

  /**
   * Invalid sequences in `overrides` (for example from old stored data) are ignored.
   * Throws, before anything is built, when a context in `opts.contexts` is not a non-empty string or
   * when a default binding's context differs from the map's entry for its command.
   */
  constructor(defaults: Binding[], overrides: Overrides = {}, opts: BindingTableOptions = {}) {
    this.defaults = defaults.map((b) => ({ ...b }));
    const mapped = new Map<string, string>();
    if (opts.contexts !== undefined && opts.contexts !== null) {
      for (const [cmd, ctx] of Object.entries(opts.contexts)) {
        if (typeof ctx !== 'string' || ctx === '')
          throw new Error(`Invalid context for command "${cmd}": expected a non-empty string`);
        mapped.set(cmd, ctx);
      }
      for (const b of this.defaults) {
        const want = mapped.get(b.command);
        const have = b.context ?? GLOBAL;
        if (want !== undefined && want !== have)
          throw new Error(
            `Command "${b.command}" has a default binding in context "${have}" but its context is "${want}"`,
          );
      }
    }
    for (const [cmd, ctx] of mapped) this.contexts.set(cmd, ctx);
    for (const b of this.defaults) {
      if (!this.defaultKeys.has(b.command)) {
        if (!this.contexts.has(b.command)) this.contexts.set(b.command, b.context ?? GLOBAL);
        this.order.push(b.command);
        this.inOrder.add(b.command);
        this.defaultKeys.set(b.command, []);
      }
      this.defaultKeys.get(b.command)!.push(formatSequence(b.keys));
    }
    for (const [cmd, keys] of this.defaultKeys) {
      this.current.set(
        cmd,
        keys.map((k) => parseSequence(k)),
      );
    }
    for (const [cmd, texts] of Object.entries(overrides)) {
      const seqs: Sequence[] = [];
      for (const t of texts) {
        try {
          seqs.push(parseSequence(t));
        } catch {
          // ignore invalid stored sequence
        }
      }
      this.apply(cmd, seqs);
    }
  }

  private apply(commandId: string, seqs: Sequence[]): void {
    if (!this.contexts.has(commandId)) this.contexts.set(commandId, GLOBAL);
    if (!this.inOrder.has(commandId)) {
      this.inOrder.add(commandId);
      this.order.push(commandId);
    }
    const unique: Sequence[] = [];
    for (const s of seqs) if (!unique.some((u) => sequenceEquals(u, s))) unique.push(s);
    this.current.set(commandId, unique);
  }

  /** Commands with defaults come first, in the order given; the order of the others is unspecified. */
  all(): Binding[] {
    const out: Binding[] = [];
    for (const cmd of this.order) {
      const context = this.contexts.get(cmd)!;
      for (const keys of this.current.get(cmd) ?? [])
        out.push({ command: cmd, keys: keys.map(copyChord), context });
    }
    return out;
  }

  forCommand(id: string): Sequence[] {
    return (this.current.get(id) ?? []).map((s) => s.map(copyChord));
  }

  /** Commands bound to exactly these keys, in `context` if given, otherwise in any context. */
  commandsFor(seq: Sequence, context?: string): string[] {
    const out: string[] = [];
    for (const b of this.all()) {
      if (context !== undefined && b.context !== context) continue;
      if (sequenceEquals(b.keys, seq) && !out.includes(b.command)) out.push(b.command);
    }
    return out;
  }

  /** Replace this command's bindings. `[]` unbinds it. Its context does not change. */
  set(commandId: string, seqs: Sequence[]): void {
    const copies: Sequence[] = [];
    for (const s of seqs) {
      const copy = s.map(copyChord);
      const r = classify(copy);
      if ('error' in r) {
        throw new Error(`Invalid sequence "${formatSequence(copy)}" for ${commandId}: ${r.error}`);
      }
      copies.push(copy);
    }
    this.apply(commandId, copies);
  }

  /** Back to the defaults for one command, or for all when no id is given. */
  reset(commandId?: string): void {
    if (commandId === undefined) {
      for (const cmd of [...this.current.keys()]) this.reset(cmd);
      return;
    }
    const d = this.defaultKeys.get(commandId);
    if (d)
      this.current.set(
        commandId,
        d.map((k) => parseSequence(k)),
      );
    else this.current.set(commandId, []);
  }

  /** Only the commands whose bindings differ from the defaults. */
  overrides(): Overrides {
    const entries: [string, string[]][] = [];
    for (const [cmd, seqs] of this.current) {
      const now = seqs.map(formatSequence);
      const def = this.defaultKeys.get(cmd) ?? [];
      if (now.length !== def.length || now.some((k, i) => k !== def[i])) entries.push([cmd, now]);
    }
    // fromEntries defines own properties, so an id such as __proto__ round-trips.
    return Object.fromEntries(entries);
  }
}
