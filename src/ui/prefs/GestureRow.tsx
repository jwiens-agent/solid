import { useState, type MouseEvent, type PointerEvent } from 'react';
import type { GestureId } from '../../prefs/gestures';
import { chordFromPress } from './draft';
import styles from './Preferences.module.css';
import type { GestureChord } from '@solid/keymap';

const LABELS: Record<GestureId, string> = { pan: 'Pan', orbit: 'Orbit', zoom: 'Zoom' };

interface Props {
  id: GestureId;
  chords: string[];
  /** Set when another gesture holds one of this row's chords. */
  conflict: string | null;
  onAdd(chord: GestureChord): void;
  onRemove(text: string): void;
}

/** One gesture: its chips and a capture area that turns a real mouse press into a chip. */
export function GestureRow({ id, chords, conflict, onAdd, onRemove }: Props) {
  const [refusal, setRefusal] = useState<string | null>(null);

  const press = (e: PointerEvent<HTMLDivElement>) => {
    // Middle press would scroll, right press would open a menu.
    e.preventDefault();
    const result = chordFromPress(e);
    if (!result.ok) {
      setRefusal(result.message);
      return;
    }
    setRefusal(null);
    onAdd(result.chord);
  };
  const swallow = (e: MouseEvent) => e.preventDefault();

  return (
    <li className={styles.gesture} data-testid={`gesture-row-${id}`}>
      <span className={styles.gestureName}>{LABELS[id]}</span>
      <span className={styles.chips}>
        {chords.length === 0 && (
          <span className={styles.unbound} data-testid={`nobinding-${id}`}>
            {LABELS[id]} has no mouse binding; use the orbit cube or the view shortcuts
          </span>
        )}
        {chords.map((text) => (
          <span key={text} className={styles.chip} data-testid={`chip-${id}`}>
            {text}
            <button
              type="button"
              aria-label={`Remove ${text} from ${LABELS[id]}`}
              onClick={() => onRemove(text)}
            >
              ×
            </button>
          </span>
        ))}
      </span>
      <div
        className={styles.capture}
        tabIndex={0}
        role="group"
        aria-label={`Capture a mouse gesture for ${LABELS[id]}`}
        data-testid={`capture-${id}`}
        onPointerDown={press}
        onMouseDown={swallow}
        onAuxClick={swallow}
        onContextMenu={swallow}
      >
        Click here with the buttons and keys you want
      </div>
      {refusal && (
        <p role="alert" className={styles.error} data-testid={`refusal-${id}`}>
          {refusal}
        </p>
      )}
      {conflict && (
        <p role="alert" className={styles.error} data-testid={`conflict-${id}`}>
          {conflict}
        </p>
      )}
    </li>
  );
}
