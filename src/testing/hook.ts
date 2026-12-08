// window.__solid: the test hook for unit and e2e tests (PLAN T2).
import type { CommandSource, RunEvent, RunResult } from '../core/command';
import { registry } from '../core/registry';
import type { AppState } from '../core/state';
import { getState } from '../core/store';

export interface CommandInfo {
  id: string;
  name: string;
  description: string;
  category: string;
  keyContext: string;
  modes: string[];
  defaultKeys: string[];
}

export interface SolidHook {
  run(id: string, args?: unknown, source?: CommandSource): RunResult;
  state(): AppState;
  commands(): CommandInfo[];
  log(): RunEvent[];
}

declare global {
  interface Window {
    __solid?: SolidHook;
  }
}

export function installTestHook(target: Window = window): SolidHook {
  const log: RunEvent[] = [];
  registry.onRun((e) => log.push(e));
  const hook: SolidHook = {
    run: (id, args, source = 'test') => registry.run(id, args, source),
    state: getState,
    commands: () =>
      registry.list().map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        category: c.category,
        keyContext: c.keyContext,
        modes: [...c.modes],
        defaultKeys: [...(c.defaultKeys ?? [])],
      })),
    log: () => [...log],
  };
  target.__solid = hook;
  return hook;
}
