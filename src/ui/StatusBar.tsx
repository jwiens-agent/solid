import { useAppState } from '../core/store';
import { useFeedback, type LastRun } from '../keyboard/feedback';
import styles from './StatusBar.module.css';

function describe(last: LastRun): string {
  return `${last.name}: ${last.ran ? 'ran' : (last.reason ?? 'failed')} (${last.source})`;
}

/** The last command and its result, the latest message, the units and the snap state. */
export function StatusBar() {
  const last = useFeedback((f) => f.last);
  const message = useFeedback((f) => f.message);
  const units = useAppState((s) => s.project.settings.units);
  const snap = useAppState((s) => s.project.settings.snap);
  return (
    <footer className="status-bar" data-testid="status-bar">
      <span data-testid="status-last">{last ? describe(last) : 'Ready'}</span>
      <span className={styles.message} data-testid="status-message" role="status">
        {message}
      </span>
      <span className={styles.item} data-testid="status-units">
        {units}
      </span>
      <span className={styles.item} data-testid="status-snap">
        {snap ? 'Snap on' : 'Snap off'}
      </span>
    </footer>
  );
}
