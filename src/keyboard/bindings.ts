// The current binding table and its storage (PLAN T8, §3.3, D34). The shortcut manager (T16)
// only calls this module: createDraft(), apply, export, import and resetAll.
import {
  BindingTable,
  createLocalStorageStore,
  findConflicts,
  formatSequence,
  parseOverrides,
  parseSequence,
  serializeOverrides,
  type Binding,
  type LoadResult,
  type OverridesStore,
  type Overrides,
  type StorageLike,
  type WriteResult,
} from '@solid/keymap';
import type { RegisteredCommand } from '../core/command';
import { registry } from '../core/registry';

export const KEYMAP_KEY = 'solid.keymap.v1';

export interface TableInputs {
  defaults: Binding[];
  /** One entry per command: `keyContext ?? 'global'`. */
  contexts: Record<string, string>;
}

/**
 * Everything a BindingTable needs from the commands (R3.9, D34): each command's context, and its
 * default keys in that same context, so the two cannot disagree. Every table the app builds
 * uses this function.
 */
export function tableInputs(commands: readonly RegisteredCommand[] = registry.list()): TableInputs {
  const contexts = Object.fromEntries(commands.map((c) => [c.id, c.keyContext ?? 'global']));
  const defaults: Binding[] = [];
  for (const c of commands) {
    for (const keys of c.defaultKeys ?? []) {
      defaults.push({ command: c.id, keys: parseSequence(keys), context: contexts[c.id] });
    }
  }
  return { defaults, contexts };
}

export interface BindingsStoreOptions {
  /** Default: the registry's commands, read each time they are needed. */
  commands?: () => readonly RegisteredCommand[];
  /** Default: `localStorage`. */
  storage?: StorageLike;
}

export interface BindingsStore {
  /** The current table. Rebuilt when commands were registered since it was built. */
  table(): BindingTable;
  /** The current bindings, for the matcher. */
  bindings(): Binding[];
  /** Only what differs from the defaults. */
  overrides(): Overrides;
  /** Replace all overrides, rebuild the table and save. */
  apply(overrides: Overrides): WriteResult;
  /** The overrides as JSON in the stored format. */
  export(): string;
  /** Like `apply`, from JSON. Throws KeymapFormatError on bad input and changes nothing. */
  import(json: string): WriteResult;
  /** Back to the defaults. Removes the stored value. */
  resetAll(): WriteResult;
  /** A fresh table with the current overrides, for the manager's draft. Reads the commands now. */
  createDraft(): BindingTable;
  /** Why stored bindings were not loaded, if they were not (a missing value is not a problem). */
  loadProblem(): LoadResult | null;
  /**
   * One message per command that lost a default key to a saved shortcut (Q19/D46). Empty once the
   * overrides are applied again, because they then record the command as unbound.
   */
  loadNotices(): string[];
  subscribe(listener: () => void): () => void;
}

/**
 * The owner's rule (Q19/D46): a saved shortcut wins over a default. When a stored override takes a
 * chord that a default binding of a command WITHOUT a stored override also uses (same context), that
 * command loses the chord in memory. Nothing is written; the next apply saves the change.
 * Conflicts between two stored overrides are left alone. Returns one message per affected command.
 */
function dropShadowedDefaults(
  t: BindingTable,
  stored: Overrides,
  list: readonly RegisteredCommand[],
): string[] {
  const hasStored = (id: string) => Object.prototype.hasOwnProperty.call(stored, id);
  const nameOf = (id: string) => list.find((c) => c.id === id)?.name ?? id;
  const lost = new Map<string, { chord: string; holder: string }[]>();
  for (const c of findConflicts(t.all())) {
    const holders = c.commands.filter(hasStored);
    if (holders.length === 0) continue;
    const chord = formatSequence(c.keys);
    for (const id of c.commands.filter((x) => !hasStored(x))) {
      t.set(
        id,
        t.forCommand(id).filter((s) => formatSequence(s) !== chord),
      );
      const l = lost.get(id) ?? [];
      l.push({ chord, holder: nameOf(holders[0]!) });
      lost.set(id, l);
    }
  }
  return [...lost].map(([id, l]) => {
    const what = l.map((x) => `"${x.chord}" is bound to ${x.holder}`).join(' and ');
    return `Shortcuts: ${what}, so "${nameOf(id)}" has no key now. Pick one in the shortcut manager.`;
  });
}

export function createBindingsStore(opts: BindingsStoreOptions = {}): BindingsStore {
  const commands = opts.commands ?? (() => registry.list());
  const stored: OverridesStore = createLocalStorageStore(
    KEYMAP_KEY,
    opts.storage ? { storage: opts.storage } : {},
  );
  const listeners = new Set<() => void>();
  let overrides: Overrides | null = null; // loaded on first use, so the registry is complete
  let problem: LoadResult | null = null;
  let table: BindingTable | null = null;
  let builtFor = -1;
  let notices: string[] = [];

  const load = (): Overrides => {
    if (overrides === null) {
      const r = stored.read();
      overrides = r.overrides;
      if (!r.loaded && r.reason !== 'missing') problem = r;
    }
    return overrides;
  };
  const build = (): BindingTable => {
    const list = commands();
    const { defaults, contexts } = tableInputs(list);
    builtFor = list.length;
    const saved = load();
    const t = new BindingTable(defaults, saved, { contexts });
    notices = dropShadowedDefaults(t, saved, list);
    return t;
  };
  const emit = () => {
    for (const l of [...listeners]) l();
  };
  const replace = (next: Overrides): void => {
    overrides = next;
    table = build();
    emit();
  };

  return {
    table() {
      if (table === null || builtFor !== commands().length) table = build();
      return table;
    },
    bindings() {
      return this.table().all();
    },
    overrides() {
      return this.table().overrides();
    },
    apply(next) {
      // Validate like import does: bad key text throws KeymapFormatError and nothing changes.
      replace(parseOverrides(serializeOverrides(next)));
      // Save what differs from the defaults, so commands added later still get theirs.
      return stored.save(table!.overrides());
    },
    export() {
      return serializeOverrides(this.table().overrides());
    },
    import(json) {
      return this.apply(parseOverrides(json));
    },
    resetAll() {
      replace({});
      return stored.clear();
    },
    createDraft() {
      const { defaults, contexts } = tableInputs(commands());
      return new BindingTable(defaults, this.table().overrides(), { contexts });
    },
    loadProblem: () => {
      load(); // a corrupt value is only noticed when it is read
      return problem;
    },
    loadNotices() {
      this.table();
      return [...notices];
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The app's binding store. */
export const bindings: BindingsStore = createBindingsStore();
