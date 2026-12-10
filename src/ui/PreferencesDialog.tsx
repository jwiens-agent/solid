import { useMemo, useState } from 'react';
import { registry } from '../core/registry';
import { getState } from '../core/store';
import { GESTURES, DEFAULT_GESTURES } from '../prefs/gestures';
import {
  addChord,
  applyArgs,
  canSave,
  conflicts,
  draftFromState,
  gridError,
  removeChord,
  resetGestures,
  withGridText,
  withUnits,
  type Draft,
  type Units,
} from './prefs/draft';
import { GestureRow } from './prefs/GestureRow';
import styles from './prefs/Preferences.module.css';

const DEFAULTS: Draft['gestures'] = {
  pan: [...DEFAULT_GESTURES.pan],
  orbit: [...DEFAULT_GESTURES.orbit],
  zoom: [...DEFAULT_GESTURES.zoom],
  drawOnGround: [...DEFAULT_GESTURES.drawOnGround],
};

/**
 * Units, grid size, snap and mouse gestures (R4.4, R6.3). The fields edit a draft. Save runs
 * `prefs.apply` once; Cancel closes and leaves the app state as it was.
 */
export function PreferencesDialog() {
  const [draft, setDraft] = useState<Draft>(() => draftFromState(getState()));
  const [failure, setFailure] = useState<string | null>(null);
  const clashes = useMemo(() => conflicts(draft), [draft]);
  const gridProblem = gridError(draft);

  const save = () => {
    if (!canSave(draft)) return;
    const result = registry.run('prefs.apply', applyArgs(draft), 'dialog');
    if (!result.ran) {
      setFailure(result.message ?? 'Could not save the preferences.');
      return;
    }
    registry.run('dialog.close', undefined, 'dialog');
  };
  const cancel = () => registry.run('dialog.close', undefined, 'dialog');

  const clashFor = (id: (typeof GESTURES)[number]): string | null => {
    for (const [chord, ids] of clashes) {
      if (ids.includes(id)) return `${chord} is bound to ${ids.join(' and ')}. Remove it from one.`;
    }
    return null;
  };

  return (
    <form
      data-testid="preferences-dialog"
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <p className={styles.note} data-testid="settings-note">
        These apply to this project and are remembered for new projects
      </p>
      <label className={styles.field}>
        Units
        <select
          data-field="units"
          value={draft.units}
          onChange={(e) => setDraft(withUnits(draft, e.target.value as Units))}
        >
          <option value="IP">Feet and inches (IP)</option>
          <option value="SI">Metres (SI)</option>
        </select>
      </label>
      <label className={styles.field}>
        Grid size
        <input
          data-field="gridSize"
          type="text"
          inputMode="decimal"
          value={draft.gridText}
          aria-invalid={gridProblem !== null}
          onChange={(e) => setDraft(withGridText(draft, e.target.value))}
        />
      </label>
      {gridProblem && (
        <p role="alert" className={styles.error} data-testid="grid-error">
          {gridProblem}
        </p>
      )}
      <label className={styles.check}>
        <input
          data-field="snap"
          type="checkbox"
          checked={draft.snap}
          onChange={(e) => setDraft({ ...draft, snap: e.target.checked })}
        />
        Snap to the grid
      </label>

      <fieldset className={styles.gestures}>
        <legend>Mouse gestures</legend>
        <p className={styles.note} data-testid="wheel-note">
          The mouse wheel always zooms
        </p>
        <ul>
          {GESTURES.map((id) => (
            <GestureRow
              key={id}
              id={id}
              chords={draft.gestures[id]}
              conflict={clashFor(id)}
              onAdd={(chord) => setDraft(addChord(draft, id, chord))}
              onRemove={(text) => setDraft(removeChord(draft, id, text))}
            />
          ))}
        </ul>
        <button
          type="button"
          data-testid="reset-gestures"
          onClick={() => setDraft(resetGestures(draft, DEFAULTS))}
        >
          Reset gestures to defaults
        </button>
      </fieldset>

      {failure && (
        <p role="alert" className={styles.error} data-testid="save-error">
          {failure}
        </p>
      )}
      <div className={styles.buttons}>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
        <button type="submit" disabled={!canSave(draft)}>
          Save
        </button>
      </div>
    </form>
  );
}
