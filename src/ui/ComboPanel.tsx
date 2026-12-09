import { useFeedback } from '../keyboard/feedback';
import styles from './ComboPanel.module.css';

/**
 * The key-combo panel over the viewport (R3.4, A8). While a combo is pending it shows the keys
 * typed so far and every candidate with its keys and command name. Without one it is empty and
 * keeps only the 24 px minimum height from the CSS. The live region stays in the page so a screen
 * reader announces each change.
 */
export function ComboPanel() {
  const combo = useFeedback((f) => f.combo);
  return (
    <div
      className={styles.panel}
      data-testid="combo-panel"
      data-active={combo !== null}
      aria-live="polite"
    >
      {combo && (
        <>
          <div className={styles.typed} data-testid="combo-typed">
            {combo.typed}
          </div>
          {combo.complete && (
            <div className={styles.complete} data-testid="combo-complete">
              Enter → {combo.complete.name}
            </div>
          )}
          <ul className={styles.list}>
            {combo.candidates.map((c) => (
              <li key={`${c.command}:${c.keys}`} data-testid="combo-candidate">
                <kbd>{c.keys}</kbd> {c.name}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
