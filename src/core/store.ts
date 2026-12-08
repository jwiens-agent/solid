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
 * One level of own keys (or array items) compared with Object.is. Use it as the `isEqual` of
 * useAppState for selectors that return a fresh object or array.
 */
export function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(
    (k) =>
      Object.prototype.hasOwnProperty.call(b, k) &&
      Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  );
}

/** One cache per selector identity: the last state seen and its selection (see useAppState). */
function makeGetSelection<T>(
  selector: (s: AppState) => T,
  isEqual: (a: T, b: T) => boolean,
): () => T {
  let has = false;
  let lastState: AppState;
  let lastSelection: T;
  return () => {
    const snapshot = getState();
    if (has && snapshot === lastState) return lastSelection;
    const next = selector(snapshot);
    lastState = snapshot;
    if (has && isEqual(lastSelection, next)) return lastSelection;
    has = true;
    lastSelection = next;
    return next;
  };
}

/**
 * Reads a derived value. Contract: every render returns the current selector applied to the
 * current state, so a selector may close over props and local state. The component re-renders
 * only when the selection changes: a new state whose selection is `isEqual` to the previous one
 * keeps the previous value. Pass `shallowEqual` for selectors that return an object or array.
 * Within one selector identity the result is stable until the state changes, so an allocating
 * selector does not loop. An inline selector gets a fresh value on each render of its component.
 */
export function useAppState<T>(
  selector: (s: AppState) => T,
  isEqual: (a: T, b: T) => boolean = Object.is,
): T {
  const getSelection = useMemo(() => makeGetSelection(selector, isEqual), [selector, isEqual]);
  return useSyncExternalStore(subscribe, getSelection, getSelection);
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
