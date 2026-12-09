// Command registry with the mode guard (PLAN §3.2, D23).
import type {
  Command,
  CommandContext,
  CommandSource,
  RegisteredCommand,
  RunEvent,
  RunResult,
} from './command';
import { createContext } from './context';
import { getState } from './store';

export interface Registry {
  register<A>(cmd: Command<A>): void;
  list(): RegisteredCommand[];
  get(id: string): RegisteredCommand | undefined;
  isEnabled(id: string, args?: unknown): boolean;
  run(id: string, args?: unknown, source?: CommandSource): RunResult;
  onRun(listener: (e: RunEvent) => void): () => void;
}

type Prepared = { ok: true; args: unknown } | { ok: false; message: string };

/** Shared by isEnabled and run: applies parseArgs when args are given. */
function prepareArgs(cmd: RegisteredCommand, args: unknown): Prepared {
  if (!cmd.parseArgs || args === undefined) return { ok: true, args };
  try {
    return { ok: true, args: cmd.parseArgs(args) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}

/** A context for predicates: state and ui are readable, every write method throws. */
function readOnlyContext(ctx: CommandContext, id: string): CommandContext {
  const forbidden = (name: string) => () => {
    throw new Error(`Command ${id}: isEnabled must not call ${name} (predicates are read-only)`);
  };
  return {
    get state() {
      return ctx.state;
    },
    get ui() {
      return ctx.ui;
    },
    transact: forbidden('transact'),
    setSelection: forbidden('setSelection'),
    setTool: forbidden('setTool'),
    setMode: forbidden('setMode'),
    setProjectSettings: forbidden('setProjectSettings'),
    setPrefs: forbidden('setPrefs'),
    setClipboard: forbidden('setClipboard'),
  };
}

export function createRegistry(makeContext: () => CommandContext = createContext): Registry {
  const commands = new Map<string, RegisteredCommand>();
  const listeners = new Set<(e: RunEvent) => void>();

  const emit = (e: RunEvent) => {
    for (const l of [...listeners]) l(e);
  };

  const modeAllows = (cmd: RegisteredCommand) => cmd.modes.includes(getState().mode.kind);

  return {
    register(cmd) {
      if (commands.has(cmd.id)) throw new Error(`Command already registered: ${cmd.id}`);
      commands.set(cmd.id, {
        ...(cmd as Command<unknown>),
        keyContext: cmd.keyContext ?? 'global',
        modes: cmd.modes ?? ['idle'],
      });
    },
    list: () => [...commands.values()],
    get: (id) => commands.get(id),
    isEnabled(id, args) {
      const cmd = commands.get(id);
      if (!cmd || !modeAllows(cmd)) return false;
      const prepared = prepareArgs(cmd, args);
      if (!prepared.ok) return false;
      return cmd.isEnabled(readOnlyContext(makeContext(), id), prepared.args);
    },
    run(id, args, source = 'test') {
      const done = (r: RunResult): RunResult => {
        emit({ id, args, source, ran: r.ran, reason: r.reason, message: r.message });
        return r;
      };
      const cmd = commands.get(id);
      if (!cmd) return done({ ran: false, reason: 'unknown' });
      if (!modeAllows(cmd)) return done({ ran: false, reason: 'mode' });
      const prepared = prepareArgs(cmd, args);
      if (!prepared.ok) return done({ ran: false, reason: 'bad-args', message: prepared.message });
      const ctx = makeContext();
      if (!cmd.isEnabled(readOnlyContext(ctx, id), prepared.args)) {
        return done({ ran: false, reason: 'disabled' });
      }
      const result = cmd.run(ctx, prepared.args);
      if (result instanceof Promise) {
        result.catch((err: unknown) => console.error(`Command ${id} failed:`, err));
      }
      return done({ ran: true });
    },
    onRun(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The app's registry. */
export const registry: Registry = createRegistry();
