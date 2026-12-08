// Immutable app store. The write functions are internal to src/core (rule B):
// UI, canvas and keyboard code may import only useAppState, getState and subscribe.
import { useSyncExternalStore } from 'react';
import { createInitialState, type AppState } from './state';

let state: AppState = createInitialState();
const listeners = new Set<() => void>();

export function initStore(initial: AppState): void {
  state = initial;
  emit();
}

export function getState(): AppState {
  return state;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAppState<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

/** Internal: replace the state with a new immutable value. */
export function replaceState(next: AppState): void {
  if (next === state) return;
  state = next;
  emit();
}

function emit(): void {
  for (const l of [...listeners]) l();
}
