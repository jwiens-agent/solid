import type { Overrides } from './keymap.js';
import { formatSequence, parseSequence } from './sequence.js';

/** Why a keymap file could not be read. */
export type FormatProblem = 'corrupt' | 'format' | 'version' | 'invalid';

/** Thrown by `parseOverrides` and `serializeOverrides`. `reason` says which check failed. */
export class KeymapFormatError extends Error {
  readonly reason: FormatProblem;
  constructor(reason: FormatProblem, message: string) {
    super(message);
    this.name = 'KeymapFormatError';
    this.reason = reason;
  }
}

const FORMAT = 'keymap';
const VERSION = 1;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const p: unknown = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
}

/** Validate overrides and return a normalised copy (canonical sequence text). Throws before anything is built. */
function normalise(value: unknown): Overrides {
  if (!isPlainObject(value)) {
    throw new KeymapFormatError(
      'invalid',
      '"overrides" must be an object of command id to a list of shortcuts',
    );
  }
  const entries: [string, string[]][] = [];
  for (const [id, list] of Object.entries(value)) {
    if (id === '') throw new KeymapFormatError('invalid', 'A command id must not be empty');
    if (!Array.isArray(list)) {
      throw new KeymapFormatError('invalid', `Shortcuts of "${id}" must be a list of strings`);
    }
    const out: string[] = [];
    for (const [i, text] of (list as unknown[]).entries()) {
      if (typeof text !== 'string') {
        throw new KeymapFormatError(
          'invalid',
          `Shortcut ${i + 1} of "${id}" must be a string, not ${typeof text}`,
        );
      }
      try {
        out.push(formatSequence(parseSequence(text)));
      } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        throw new KeymapFormatError('invalid', `Invalid shortcut for "${id}": ${why}`);
      }
    }
    entries.push([id, out]);
  }
  // fromEntries defines own properties, so an id like "__proto__" stays plain data.
  return Object.fromEntries(entries);
}

/** `{"format":"keymap","version":1,"overrides":{...}}`. Throws `KeymapFormatError` on invalid overrides. */
export function serializeOverrides(overrides: Overrides): string {
  return JSON.stringify(
    { format: FORMAT, version: VERSION, overrides: normalise(overrides) },
    null,
    2,
  );
}

/**
 * Read the JSON written by `serializeOverrides`. Throws `KeymapFormatError` with a clear message for
 * text that is not JSON, a wrong `format`, an unknown `version`, a non-string shortcut or an invalid
 * shortcut. Returns a new object with canonical shortcut text.
 */
export function parseOverrides(json: string): Overrides {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new KeymapFormatError('corrupt', 'Not valid JSON');
  }
  if (!isPlainObject(data) || data['format'] !== FORMAT) {
    throw new KeymapFormatError('format', `Not a keymap file: "format" must be "${FORMAT}"`);
  }
  if (data['version'] !== VERSION) {
    throw new KeymapFormatError(
      'version',
      `Unsupported keymap version ${JSON.stringify(data['version'])}: this library reads version ${VERSION}`,
    );
  }
  return normalise(data['overrides']);
}

/** The parts of `localStorage` the store uses. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StoreOptions {
  /** Default: `globalThis.localStorage`, looked up on each call (it may be missing or throw). */
  storage?: StorageLike;
}

export type LoadReason = 'missing' | 'unavailable' | FormatProblem;

export interface LoadResult {
  /** The stored overrides, or `{}` (use the defaults) when nothing usable was stored. */
  overrides: Overrides;
  /** True when `overrides` came from storage. */
  loaded: boolean;
  /** Set when `loaded` is false: why. */
  reason?: LoadReason;
  message?: string;
}

export type WriteResult = { ok: true } | { ok: false; message: string };

export interface OverridesStore {
  /** The stored overrides, or null when missing, corrupt, of another version or storage fails. */
  load(): Overrides | null;
  /** Like `load`, but says why nothing was loaded. */
  read(): LoadResult;
  /** Store the overrides. Never throws; the result says whether it worked. Invalid input is not stored. */
  save(overrides: Overrides): WriteResult;
  /** Remove the stored value. Never throws. */
  clear(): WriteResult;
}

function describe(error: unknown): string {
  try {
    return error instanceof Error ? error.message : String(error);
  } catch {
    return 'storage error'; // e.g. Object.create(null): String() throws
  }
}

/** Store the overrides under one localStorage key (R3.7; the app uses `solid.keymap.v1`). */
export function createLocalStorageStore(key: string, opts: StoreOptions = {}): OverridesStore {
  const getStorage = (): StorageLike => {
    const s = opts.storage ?? (globalThis as { localStorage?: StorageLike }).localStorage;
    if (!s) throw new Error('localStorage is not available');
    return s;
  };

  const read = (): LoadResult => {
    let text: string | null;
    try {
      text = getStorage().getItem(key);
    } catch (error) {
      return { overrides: {}, loaded: false, reason: 'unavailable', message: describe(error) };
    }
    if (text === null)
      return { overrides: {}, loaded: false, reason: 'missing', message: 'Nothing stored' };
    try {
      return { overrides: parseOverrides(text), loaded: true };
    } catch (error) {
      const reason = error instanceof KeymapFormatError ? error.reason : 'corrupt';
      return { overrides: {}, loaded: false, reason, message: describe(error) };
    }
  };

  return {
    read,
    load() {
      const r = read();
      return r.loaded ? r.overrides : null;
    },
    save(overrides) {
      let text: string;
      try {
        text = serializeOverrides(overrides);
      } catch (error) {
        return { ok: false, message: describe(error) };
      }
      try {
        getStorage().setItem(key, text);
        return { ok: true };
      } catch (error) {
        return { ok: false, message: describe(error) };
      }
    },
    clear() {
      try {
        getStorage().removeItem(key);
        return { ok: true };
      } catch (error) {
        return { ok: false, message: describe(error) };
      }
    },
  };
}
