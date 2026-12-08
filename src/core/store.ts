// Immutable app store. The write functions are internal to src/core (rule B):
// UI, canvas and keyboard code may import only useAppState, getState and subscribe.
import { useMemo, useSyncExternalStore } from 'react';
import { createInitialState, type AppState } from './state';

/**
 * Freezes a value and everything reachable from it. Already-frozen objects are skipped, so
 * unchanged subtrees cost nothing and a restored model (undo/redo) stays the identical object.
 */
export function deepFreeze<T>(value: T): T {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const key of Reflect.ownKeys(value))
    deepFreeze((value as Record<PropertyKey, unknown>)[key]);
  return value;
}

let state: AppState = deepFreeze(createInitialState());
const listeners = new Set<() => void>();

export function initStore(initial: AppState): void {
  state = deepFreeze(initial);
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

/**
 * Reads a derived value. The store snapshot is the stable state object; the selector result is
 * cached by that snapshot, so a selector that allocates (an object or array) returns the same
 * value until the state changes. The selector must be a function of the state only.
 */
export function useAppState<T>(selector: (s: AppState) => T): T {
  const snapshot = useSyncExternalStore(subscribe, getState, getState);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- cached by snapshot identity on purpose
  return useMemo(() => selector(snapshot), [snapshot]);
}

/** Internal: replace the state with a new immutable value and notify. */
export function replaceState(next: AppState): void {
  if (commitState(next)) emitStore();
}

/** Internal: freeze and publish the state without notifying. Returns false if unchanged. */
export function commitState(next: AppState): boolean {
  if (next === state) return false;
  state = deepFreeze(next);
  return true;
}

/** Internal: run the store listeners. */
export function emitStore(): void {
  emit();
}

function emit(): void {
  for (const l of [...listeners]) l();
}
