import { chordFromEvent, type KeyboardEventLike } from './chord.js';
import type { MatchResult, Matcher } from './matcher.js';

/** The parts of a DOM element the adapter reads. A real `Element` satisfies it. */
export interface ElementLike {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
  parentElement?: ElementLike | null;
  getAttribute?(name: string): string | null;
  blur?(): void;
}

/** The parts of a `KeyboardEvent` the adapter reads. */
export interface KeyEventLike extends KeyboardEventLike {
  target?: unknown;
  repeat?: boolean;
  isComposing?: boolean;
  keyCode?: number;
  /** Open shadow roots hide the real target from `target`; the first path entry is the real one. */
  composedPath?(): unknown[];
  preventDefault(): void;
}

/** The parts of a `focusin` event the adapter reads. */
export interface FocusEventLike {
  target?: unknown;
  currentTarget?: unknown;
  composedPath?(): unknown[];
}

/** Anything with `keydown` listeners: `document`, `window` or an element. */
export interface KeyEventTarget {
  addEventListener(type: 'keydown', listener: (event: KeyEventLike) => void): void;
  addEventListener(type: 'focusin', listener: (event: FocusEventLike) => void): void;
  removeEventListener(type: 'keydown', listener: (event: KeyEventLike) => void): void;
  removeEventListener(type: 'focusin', listener: (event: FocusEventLike) => void): void;
}

export type RunResult = Extract<MatchResult, { type: 'run' }>;
export type PendingResult = Extract<MatchResult, { type: 'pending' }>;
export type EndResult = Extract<MatchResult, { type: 'end' }>;

export interface KeymapHandlers {
  /** A shortcut matched. The event's default action is already prevented. */
  onRun(result: RunResult, event: KeyEventLike): void;
  /** A combo is in progress (or its list of candidates changed). */
  onPending?(result: PendingResult, event: KeyEventLike): void;
  /** A combo ended without running: no match, cancelled, emptied or Enter with no match. */
  onEnd?(result: EndResult, event?: KeyEventLike): void;
}

export interface AttachOptions {
  /** True when keys must go to the element, not to shortcuts. Default: `defaultIsEditable`. */
  isEditable?(target: unknown): boolean;
  /** Return false to switch every shortcut off, e.g. while a modal dialog is open. */
  enabled?(): boolean;
}

const NON_TEXT_INPUTS: ReadonlySet<string> = new Set([
  'button',
  'checkbox',
  'submit',
  'reset',
  'image',
  'file',
  'color',
]);

/** An open shadow root, as far as the adapter needs it. */
interface FocusRoot {
  addEventListener(type: 'focusin', listener: (event: FocusEventLike) => void): void;
  removeEventListener(type: 'focusin', listener: (event: FocusEventLike) => void): void;
}

function safePath(event: { composedPath?(): unknown[] }): unknown[] {
  try {
    return event.composedPath?.() ?? [];
  } catch {
    return [];
  }
}

/** The element that really received the event, looking through open shadow roots. */
function pathOrigin(event: { target?: unknown; composedPath?(): unknown[] }): unknown {
  return safePath(event)[0] ?? event.target ?? null;
}

function isShadowRoot(node: unknown): node is { host: unknown } {
  return (
    typeof node === 'object' &&
    node !== null &&
    (node as { nodeType?: number }).nodeType === 11 &&
    'host' in node
  );
}

/**
 * Every node whose editable state decides the event: the path origin, the host of each shadow root
 * on the path before the retargeted `event.target`, and `event.target`. Light-DOM ancestors are not
 * scanned.
 */
function editableCandidates(event: { target?: unknown; composedPath?(): unknown[] }): unknown[] {
  const path = safePath(event);
  const out: unknown[] = [pathOrigin(event)];
  const end = path.indexOf(event.target);
  for (let i = 0; i < (end < 0 ? path.length : end); i++) {
    const node = path[i];
    if (isShadowRoot(node)) out.push(node.host);
  }
  if (event.target != null) out.push(event.target);
  return out;
}

function attr(el: ElementLike, name: string): string | null {
  try {
    return typeof el.getAttribute === 'function' ? el.getAttribute(name) : null;
  } catch {
    return null;
  }
}

/**
 * True for elements where the keyboard belongs to the element: `textarea`, `select`, an `input` that
 * is not a button, checkbox, submit, reset, image, file or colour picker (`range` and `radio` use
 * the arrow keys, so they count as editable), anything `contenteditable` (or inside such an
 * element) and `role="textbox"`. Checkboxes and buttons are not editable.
 */
export function defaultIsEditable(target: unknown): boolean {
  if (typeof target !== 'object' || target === null) return false;
  const el = target as ElementLike;
  const tag = typeof el.tagName === 'string' ? el.tagName.toLowerCase() : '';
  if (tag === 'textarea' || tag === 'select') return true;
  if (tag === 'input') {
    const type = (
      typeof el.type === 'string' ? el.type : (attr(el, 'type') ?? 'text')
    ).toLowerCase();
    return !NON_TEXT_INPUTS.has(type);
  }
  if (attr(el, 'role')?.toLowerCase() === 'textbox') return true;
  if (el.isContentEditable === true) return true;
  // jsdom has no isContentEditable: read the attribute up the tree (the nearest one decides).
  for (let node: ElementLike | null | undefined = el, i = 0; node && i < 1000; i++) {
    const v = attr(node, 'contenteditable');
    if (v !== null) return v.toLowerCase() !== 'false';
    node = node.parentElement;
  }
  return false;
}

/**
 * Listen to `keydown` on `target` and feed the matcher (R3.5). Returns a function that detaches the
 * listeners. It also listens to `focusin`: when focus moves into an editable element, a pending
 * combo is cancelled (`onEnd` gets `cancelled`).
 *
 * - IME composition events are ignored.
 * - While `enabled()` is false, nothing happens, and a pending combo is cancelled.
 * - In an editable element only a plain Esc is handled: it blurs the element, and nothing else runs.
 * - Matched keys (`run`, `pending`, `end`) get `preventDefault()`; `none` does not.
 */
export function attachKeymap(
  target: KeyEventTarget,
  matcher: Matcher,
  handlers: KeymapHandlers,
  opts: AttachOptions = {},
): () => void {
  const isEditable = opts.isEditable ?? defaultIsEditable;
  const enabled = opts.enabled;

  const dropPending = (): void => {
    if (matcher.pending() === null) return;
    matcher.cancel();
    handlers.onEnd?.({ type: 'end', reason: 'cancelled' });
  };

  const listener = (event: KeyEventLike): void => {
    if (event.isComposing === true || event.keyCode === 229) return;
    if (enabled && !enabled()) {
      dropPending();
      return;
    }
    observeRoots(event);
    const el = pathOrigin(event);
    const editable = editableCandidates(event).some((c) => isEditable(c));
    if (editable) {
      dropPending();
      const plainEsc =
        event.key === 'Escape' &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey &&
        !event.metaKey;
      if (plainEsc) {
        const node = el as ElementLike;
        if (typeof node.blur === 'function') node.blur();
        event.preventDefault();
      }
      return;
    }
    const result = matcher.feed(chordFromEvent(event), { repeat: event.repeat === true });
    switch (result.type) {
      case 'none':
        return;
      case 'run':
        event.preventDefault();
        handlers.onRun(result, event);
        return;
      case 'pending':
        event.preventDefault();
        handlers.onPending?.(result, event);
        return;
      case 'end':
        event.preventDefault();
        handlers.onEnd?.(result, event);
        return;
    }
  };

  const onFocusIn = (event: FocusEventLike): void => {
    const current = event.currentTarget;
    if (current !== target && roots.has(current as FocusRoot) && !rootInScope(current)) {
      // The root left the attach target since it was observed: it must not cancel.
      (current as FocusRoot).removeEventListener('focusin', onFocusIn);
      roots.delete(current as FocusRoot);
      return;
    }
    observeRoots(event);
    if (editableCandidates(event).some((c) => isEditable(c))) dropPending();
  };

  // Open shadow roots swallow focus moves inside them, so listen on each root we have seen.
  let attached = true;
  const roots = new Set<FocusRoot>();
  /** A root is in scope when its host chain (through outer open roots) reaches `target`. */
  function rootInScope(root: unknown): boolean {
    const t = target as { nodeType?: number; contains?: (n: unknown) => boolean };
    if (t.nodeType === 9 || typeof t.contains !== 'function') return true; // Document or Window
    let node: unknown = (root as { host?: unknown }).host;
    for (let i = 0; node && i < 1000; i++) {
      if (t.contains(node)) return true;
      const top = (node as { getRootNode?: () => unknown }).getRootNode?.();
      node = isShadowRoot(top) ? top.host : null;
    }
    return false;
  }
  function observeRoots(event: { composedPath?(): unknown[]; currentTarget?: unknown }): void {
    if (!attached) return;
    // Only roots inside the attach scope: those before `target` on the path. The supplemental
    // listeners must never hear more than `target` itself hears.
    const path = safePath(event);
    const t = target as { nodeType?: number; contains?: (n: unknown) => boolean };
    let end: number;
    if (t.nodeType === 9 || typeof t.contains !== 'function') {
      // Document or Window: every shadow root on the path is in scope. Do not look for the target
      // in the path (under jsdom the path's Window is not the global `window`).
      end = path.length;
    } else {
      end = path.indexOf(target);
      const cur = event.currentTarget;
      // The focus move stopped at an observed root (its scope was already checked in onFocusIn).
      if (end < 0 && roots.has(cur as FocusRoot)) end = path.indexOf(cur);
      if (end < 0) return;
    }
    for (const root of path.slice(0, end).filter(isShadowRoot) as unknown as FocusRoot[]) {
      if (roots.has(root)) continue;
      roots.add(root);
      root.addEventListener('focusin', onFocusIn);
    }
  }

  target.addEventListener('keydown', listener);
  target.addEventListener('focusin', onFocusIn);
  return () => {
    if (!attached) return;
    attached = false;
    target.removeEventListener('keydown', listener);
    target.removeEventListener('focusin', onFocusIn);
    for (const root of roots) root.removeEventListener('focusin', onFocusIn);
    roots.clear();
  };
}
