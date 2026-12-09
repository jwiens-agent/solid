// What the keyboard and the registry tell the user: the pending combo, the last command and its
// result, and the latest message. A tiny external store read by ComboPanel and StatusBar.
// Not app state (PLAN §3.2 "Not commands": the pending combo is transient feedback).
import { useSyncExternalStore } from 'react';
import type { CommandSource, RunFailure } from '../core/command';

export interface ComboCandidate {
  /** Formatted keys, e.g. 's r'. */
  keys: string;
  command: string;
  name: string;
}

export interface ComboView {
  /** The keys typed so far, formatted, e.g. 'k x'. */
  typed: string;
  candidates: ComboCandidate[];
  /** Set when the typed keys are also a whole binding: Enter runs it. */
  complete: ComboCandidate | null;
}

export interface LastRun {
  id: string;
  name: string;
  source: CommandSource;
  ran: boolean;
  reason?: RunFailure;
}

export interface Feedback {
  combo: ComboView | null;
  last: LastRun | null;
  message: string | null;
}

let current: Feedback = { combo: null, last: null, message: null };
const listeners = new Set<() => void>();

export function getFeedback(): Feedback {
  return current;
}

export function setFeedback(patch: Partial<Feedback>): void {
  current = { ...current, ...patch };
  for (const l of [...listeners]) l();
}

export function resetFeedback(): void {
  setFeedback({ combo: null, last: null, message: null });
}

export function subscribeFeedback(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Selects one stable value (a field of Feedback, not a fresh object). */
export function useFeedback<T>(select: (f: Feedback) => T): T {
  return useSyncExternalStore(subscribeFeedback, () => select(current));
}

export const MODE_MESSAGE = 'Finish or cancel the paste first';

/** The status-bar message for a command that did not run, or null when it ran. */
export function failureMessage(
  name: string,
  reason: RunFailure | undefined,
  detail?: string,
): string | null {
  switch (reason) {
    case undefined:
      return null;
    case 'disabled':
      return `${name} is not available now`;
    case 'mode':
      return MODE_MESSAGE;
    case 'bad-args':
      return `${name}: ${detail ?? 'bad arguments'}`;
    case 'unknown':
      return `Unknown command: ${name}`;
  }
}
