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
      return cmd.isEnabled(makeContext(), args);
    },
    run(id, args, source = 'test') {
      const done = (r: RunResult): RunResult => {
        emit({ id, args, source, ran: r.ran, reason: r.reason });
        return r;
      };
      const cmd = commands.get(id);
      if (!cmd) return done({ ran: false, reason: 'unknown' });
      if (!modeAllows(cmd)) return done({ ran: false, reason: 'mode' });
      let parsed = args;
      if (cmd.parseArgs && args !== undefined) {
        try {
          parsed = cmd.parseArgs(args);
        } catch (err) {
          return done({
            ran: false,
            reason: 'bad-args',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }
      const ctx = makeContext();
      if (!cmd.isEnabled(ctx, parsed)) return done({ ran: false, reason: 'disabled' });
      const result = cmd.run(ctx, parsed);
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
