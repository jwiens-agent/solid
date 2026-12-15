import { useSyncExternalStore } from 'react';
import { formatSequence } from '@solid/keymap';
import { registry } from '../core/registry';
import { useAppState } from '../core/store';
import { bindings } from '../keyboard/bindings';
import styles from './Toolbar.module.css';

/**
 * Built from the registry entries that have `toolbar` (R2.2). A disabled command is greyed out
 * but its button still works (it has data-unavailable, not the disabled attribute, so clicks reach the registry): it runs, and the status bar says "not available".
 */
export function Toolbar() {
  const state = useAppState((s) => s); // enabled states depend on the state and the history
  const table = useSyncExternalStore(bindings.subscribe, () => bindings.table());
  const entries = registry
    .list()
    .filter((c) => c.toolbar)
    .sort(
      (a, b) =>
        a.toolbar!.group.localeCompare(b.toolbar!.group) || a.toolbar!.order - b.toolbar!.order,
    );
  const groups: (typeof entries)[] = [];
  for (const c of entries) {
    const last = groups.at(-1);
    if (last && last[0]?.toolbar?.group === c.toolbar!.group) last.push(c);
    else groups.push([c]);
  }
  return (
    <header className="toolbar" data-testid="toolbar" role="toolbar" aria-label="Commands">
      {groups.map((group) => (
        <div key={group[0]?.toolbar?.group} className={styles.group}>
          {group.map((c) => {
            const keys = table.forCommand(c.id).map(formatSequence);
            const enabled = registry.isEnabled(c.id);
            const pressed = c.toolbar?.pressed?.(state);
            return (
              <button
                key={c.id}
                type="button"
                className={styles.button}
                data-command={c.id}
                data-unavailable={!enabled}
                aria-disabled={!enabled}
                aria-pressed={pressed}
                title={keys.length > 0 ? `${c.name} (${keys.join(', ')})` : c.name}
                onClick={() => registry.run(c.id, undefined, 'toolbar')}
              >
                {c.toolbar?.label?.(state) ?? c.toolbar?.icon ?? c.name}
              </button>
            );
          })}
        </div>
      ))}
    </header>
  );
}
