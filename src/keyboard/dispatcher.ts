// Keyboard dispatcher (PLAN T8, R3.4, R3.5, D22, D23): attaches the keymap to the window and runs
// matched shortcuts through the registry with source 'keyboard'.
import {
  attachKeymap,
  createMatcher,
  formatSequence,
  type Binding,
  type KeyEventTarget,
  type PendingResult,
} from '@solid/keymap';
import { registry as appRegistry, type Registry } from '../core/registry';
import { getState, subscribe } from '../core/store';
import { bindings as appBindings, type BindingsStore } from './bindings';
import {
  failureMessage,
  getFeedback,
  setFeedback,
  type ComboCandidate,
  type ComboView,
} from './feedback';

export interface DispatcherDeps {
  /** Default: `window`. */
  target?: KeyEventTarget;
  bindings?: Pick<BindingsStore, 'bindings'>;
  registry?: Registry;
}

/** The active contexts, most specific first: a modal mode's bindings win over global ones (D22). */
export function activeContexts(): string[] {
  const kind = getState().mode.kind;
  return kind === 'idle' ? ['global'] : [kind, 'global'];
}

/**
 * Starts the dispatcher and returns a function that stops it. It is paused while `state.dialog`
 * is set (D16): then a pending combo is cancelled and the combo panel is cleared. The adapter does
 * not report that itself, so the app does (T5 carry-forward). No closed shadow roots and no
 * iframes are used, so the adapter sees every key.
 */
export function startDispatcher(deps: DispatcherDeps = {}): () => void {
  const target = deps.target ?? (window as unknown as KeyEventTarget);
  const table = deps.bindings ?? appBindings;
  const reg = deps.registry ?? appRegistry;

  const nameOf = (command: string) => reg.get(command)?.name ?? command;
  const candidate = (b: Binding): ComboCandidate => ({
    keys: formatSequence(b.keys),
    command: b.command,
    name: nameOf(b.command),
  });
  const view = (p: PendingResult): ComboView => ({
    typed: formatSequence(p.keys),
    candidates: p.candidates.map(candidate),
    complete: p.complete ? candidate(p.complete) : null,
  });

  const matcher = createMatcher(() => table.bindings(), { contexts: activeContexts });

  const stopLog = reg.onRun((e) => {
    const failure = failureMessage(nameOf(e.id), e.reason, e.message);
    // A success leaves the message alone: a notice sent during the run must stay visible.
    setFeedback({
      last: { id: e.id, name: nameOf(e.id), source: e.source, ran: e.ran, reason: e.reason },
      ...(failure === null ? {} : { message: failure }),
    });
  });

  const detach = attachKeymap(
    target,
    matcher,
    {
      onRun(result) {
        setFeedback({ combo: null });
        reg.run(result.command, undefined, 'keyboard'); // the listener above reports a refusal
      },
      onPending(result) {
        setFeedback({ combo: view(result) });
      },
      onEnd() {
        setFeedback({ combo: null });
      },
    },
    { enabled: () => getState().dialog === null },
  );

  const pause = () => {
    if (getState().dialog === null) return;
    matcher.cancel();
    if (getFeedback().combo !== null) setFeedback({ combo: null });
  };
  const stopWatching = subscribe(pause);
  pause();

  return () => {
    stopWatching();
    detach();
    stopLog();
    matcher.cancel();
    setFeedback({ combo: null });
  };
}
