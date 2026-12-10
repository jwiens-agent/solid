import { registry } from '../../core/registry';

/** Runs a command from the Inspector (source `inspector`); returns its failure message, or null. */
export function runFromInspector(id: string, args: unknown): string | null {
  try {
    const r = registry.run(id, args, 'inspector');
    if (r.ran) return null;
    return r.message ?? `Could not run ${id} (${r.reason ?? 'failed'}).`;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}
