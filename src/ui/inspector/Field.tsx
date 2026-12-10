// One Inspector field (PLAN T14): shows the model's value, keeps a draft while the user types, and
// commits on Enter or blur through `onCommit`. A message from the parser or the command shows under
// the field and nothing runs.
import { useState } from 'react';
import styles from '../Inspector.module.css';

/** Returns an error message, or null when the command ran. */
export type Commit = (text: string) => string | null;

interface FieldProps {
  /** The `data-field` name: what a command without arguments focuses. */
  field: string;
  label: string;
  /** The model's value as text. */
  value: string;
  onCommit: Commit;
}

export function Field({ field, label, value, onCommit }: FieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    if (draft === value) {
      setDraft(null);
      setError(null);
      return;
    }
    const message = onCommit(draft);
    setError(message);
    if (message === null) setDraft(null);
  };

  return (
    <div className={styles.row}>
      <label className={styles.field}>
        <span>{label}</span>
        <input
          type="text"
          data-field={field}
          data-testid={`field-${field}`}
          autoComplete="off"
          value={draft ?? value}
          aria-invalid={error !== null}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              setDraft(null);
              setError(null);
            }
          }}
        />
      </label>
      {error !== null && (
        <p role="alert" className={styles.error} data-testid={`error-${field}`}>
          {error}
        </p>
      )}
    </div>
  );
}
