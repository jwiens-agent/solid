// Undo history: model snapshots plus the selection before and after (PLAN §3.2).
// Internal to src/core (rule B).
import type { Model } from '../model/types';
import type { SelectionItem } from './state';

export const HISTORY_CAP = 500;

export interface HistoryStep {
  label: string;
  before: Model;
  after: Model;
  selectionBefore: SelectionItem[];
  selectionAfter: SelectionItem[];
}

let undoStack: HistoryStep[] = [];
let redoStack: HistoryStep[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  for (const l of [...listeners]) l();
}

/** Runs the history listeners. Callers commit the stacks and the store state first. */
export function notify(): void {
  emit();
}

/** Records a step without notifying. Clears redo and drops the oldest step beyond the cap. */
export function record(step: HistoryStep): void {
  undoStack.push(step);
  if (undoStack.length > HISTORY_CAP) undoStack.shift();
  redoStack = [];
}

/** Moves the latest step to the redo stack without notifying; the caller applies it. */
export function stepUndo(): HistoryStep | undefined {
  const step = undoStack.pop();
  if (step) redoStack.push(step);
  return step;
}

export function stepRedo(): HistoryStep | undefined {
  const step = redoStack.pop();
  if (step) undoStack.push(step);
  return step;
}

/** Records a step and notifies. */
export function push(step: HistoryStep): void {
  record(step);
  emit();
}

/** Pops the latest step for undoing and notifies; the caller applies it. */
export function takeUndo(): HistoryStep | undefined {
  const step = stepUndo();
  if (step) emit();
  return step;
}

export function takeRedo(): HistoryStep | undefined {
  const step = stepRedo();
  if (step) emit();
  return step;
}

export function canUndo(): boolean {
  return undoStack.length > 0;
}

export function canRedo(): boolean {
  return redoStack.length > 0;
}

/** Label of the step undo would revert, or null. */
export function undoLabel(): string | null {
  return undoStack[undoStack.length - 1]?.label ?? null;
}

export function redoLabel(): string | null {
  return redoStack[redoStack.length - 1]?.label ?? null;
}

export function undoDepth(): number {
  return undoStack.length;
}

export function redoDepth(): number {
  return redoStack.length;
}

/** New and Open clear the history (R6.2). */
export function clear(): void {
  undoStack = [];
  redoStack = [];
  emit();
}

export function onHistoryChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
