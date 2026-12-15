// Named test probes (PLAN T29, D66): a module registers a read-only function under a name and
// tests call it through `__solid.probe(name, ...args)`. Later tasks register their own probes,
// so none of them edits the test hook. Same gating as the hook: probes are only reachable
// through `window.__solid`, which is installed only in test builds.

const probes = new Map<string, (...args: unknown[]) => unknown>();

/** Registers (or replaces) the probe `name`. Returns a function that removes it again. */
export function registerProbe(name: string, fn: (...args: never[]) => unknown): () => void {
  const stored = fn as (...args: unknown[]) => unknown;
  probes.set(name, stored);
  return () => {
    if (probes.get(name) === stored) probes.delete(name);
  };
}

/** Names of all registered probes, sorted. */
export function probeNames(): string[] {
  return [...probes.keys()].sort();
}

/** Calls the probe `name`. An unknown name throws and lists the names that exist. */
export function callProbe(name: string, ...args: unknown[]): unknown {
  const fn = probes.get(name);
  if (!fn) {
    const known = probeNames();
    throw new Error(
      `unknown probe "${name}"; registered probes: ${known.length ? known.join(', ') : '(none)'}`,
    );
  }
  return fn(...args);
}
