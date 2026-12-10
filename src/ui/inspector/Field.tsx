// One Inspector field (PLAN T14): shows the model's value, keeps a draft while the user types, and
// commits on Enter or blur through `onCommit`. A message from the parser or the command shows under
// the field and nothing runs.
//
// The canvas stops the blur on a press (pointerdown preventDefault), and a field can unmount with a
// draft pending. So a press outside the focused input commits the draft first (capture phase, then
// blur), and unmount commits it too. The commit uses the `onCommit` of the render in which typing
// began, so it targets that room, not the current selection. A ref makes it run once per edit.
// An invalid draft runs nothing and is dropped on a press or unmount.
import { useEffect, useRef, useState } from 'react';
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
  // The pending edit: its text and the onCommit of the render in which typing began.
  const pending = useRef<{ text: string; commit: Commit } | null>(null);
  const mounted = useRef(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const latest = useRef({ value, onCommit });
  const flushRef = useRef<(drop: boolean) => void>(() => {});

  // Refreshed after every render, so event handlers and the unmount cleanup see the latest props.
  useEffect(() => {
    latest.current = { value, onCommit };
    /** Runs the pending edit once: the edit is cleared first, so a second call does nothing. */
    flushRef.current = (drop) => {
      const edit = pending.current;
      if (edit === null) return;
      pending.current = null;
      const message = edit.text === latest.current.value ? null : edit.commit(edit.text);
      if (!mounted.current) return;
      if (message === null || drop) {
        setDraft(null);
        setError(drop ? null : message);
      } else {
        pending.current = edit; // Enter or blur on a bad entry keeps it for correcting.
        setError(message);
      }
    };
  });

  useEffect(() => {
    mounted.current = true;
    const onPress = (e: Event) => {
      const input = inputRef.current;
      if (input === null || document.activeElement !== input) return;
      if (e.target instanceof Node && input.contains(e.target)) return;
      flushRef.current(true);
      input.blur();
    };
    document.addEventListener('pointerdown', onPress, true);
    return () => {
      document.removeEventListener('pointerdown', onPress, true);
      mounted.current = false;
      flushRef.current(true);
    };
  }, []);

  return (
    <div className={styles.row}>
      <label className={styles.field}>
        <span>{label}</span>
        <input
          ref={inputRef}
          type="text"
          data-field={field}
          data-testid={`field-${field}`}
          autoComplete="off"
          value={draft ?? value}
          aria-invalid={error !== null}
          onChange={(e) => {
            pending.current = {
              text: e.target.value,
              commit: pending.current?.commit ?? latest.current.onCommit,
            };
            setDraft(e.target.value);
          }}
          onBlur={() => flushRef.current(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              flushRef.current(false);
            } else if (e.key === 'Escape') {
              pending.current = null;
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
