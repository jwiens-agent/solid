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

/** Records a step. Clears redo and drops the oldest step beyond the cap. */
export function push(step: HistoryStep): void {
  undoStack.push(step);
  if (undoStack.length > HISTORY_CAP) undoStack.shift();
  redoStack = [];
  emit();
}

/** Pops the latest step for undoing; the caller applies it. */
export function takeUndo(): HistoryStep | undefined {
  const step = undoStack.pop();
  if (step) {
    redoStack.push(step);
    emit();
  }
  return step;
}

export function takeRedo(): HistoryStep | undefined {
  const step = redoStack.pop();
  if (step) {
    undoStack.push(step);
    emit();
  }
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
