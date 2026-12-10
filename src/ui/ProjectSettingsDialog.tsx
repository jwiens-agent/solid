import { useState } from 'react';
import { registry } from '../core/registry';
import { getState } from '../core/store';
import { formatLength, parseLength, type UnitSystem } from '../model/units';
import { validateNorthAngle, validateSite } from '../model/site';
import type { Site } from '../model/types';
import styles from './ProjectSettingsDialog.module.css';

type FieldId = 'northAngle' | 'name' | 'latitude' | 'longitude' | 'timeZone' | 'elevation';
type Texts = Record<FieldId, string>;
type Value = number | string | null;

const FIELDS: { id: FieldId; label: string }[] = [
  { id: 'northAngle', label: 'North angle (degrees, clockwise from true north)' },
  { id: 'name', label: 'Site name' },
  { id: 'latitude', label: 'Latitude (degrees, north positive)' },
  { id: 'longitude', label: 'Longitude (degrees, east positive)' },
  { id: 'timeZone', label: 'Time zone (hours from GMT)' },
  { id: 'elevation', label: 'Elevation' },
];

const num = (n: number | null) => (n === null ? '' : String(n));

function textsFrom(northAngle: number, site: Site, system: UnitSystem): Texts {
  return {
    northAngle: String(northAngle),
    name: site.name ?? '',
    latitude: num(site.latitude),
    longitude: num(site.longitude),
    timeZone: num(site.timeZone),
    elevation: site.elevation === null ? '' : formatLength(site.elevation, system),
  };
}

type Parsed = { ok: true; value: Value } | { ok: false; error: string };

function parseNumber(text: string): Parsed {
  const t = text.trim();
  if (t === '') return { ok: true, value: null };
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return { ok: false, error: 'Enter a number.' };
  return { ok: true, value: Number(t) };
}

/** One field's value (null when blank) or its message. Uses the model's own validation. */
function parseField(id: FieldId, text: string, system: UnitSystem): Parsed {
  if (id === 'northAngle') {
    const p = parseNumber(text);
    if (!p.ok) return p;
    const r = validateNorthAngle(p.value ?? 0);
    return r.ok ? { ok: true, value: r.value } : { ok: false, error: r.error };
  }
  let value: Value;
  if (id === 'name') {
    value = text.trim() === '' ? null : text;
  } else if (id === 'elevation') {
    if (text.trim() === '') value = null;
    else {
      const r = parseLength(text, system);
      if (!r.ok) return { ok: false, error: r.error };
      value = r.metres;
    }
  } else {
    const p = parseNumber(text);
    if (!p.ok) return p;
    value = p.value;
  }
  const r = validateSite({ [id]: value });
  return r.ok ? { ok: true, value } : { ok: false, error: r.errors[0] ?? 'Invalid value.' };
}

/**
 * North angle and site (R6.4, §3.14, D32). The fields edit a draft; Save runs
 * `project.applySettings` once. Cancel and Esc discard it.
 */
export function ProjectSettingsDialog() {
  const [initial] = useState(() => {
    const s = getState();
    const system: UnitSystem = s.project.settings.units === 'SI' ? 'si' : 'ip';
    const { northAngle, site } = s.project.model;
    return { system, northAngle, site, texts: textsFrom(northAngle, site, system) };
  });
  const [texts, setTexts] = useState<Texts>(initial.texts);
  const [failure, setFailure] = useState<string | null>(null);

  const parsed = Object.fromEntries(
    FIELDS.map(({ id }) => [id, parseField(id, texts[id], initial.system)]),
  ) as Record<FieldId, Parsed>;
  const valid = FIELDS.every(({ id }) => parsed[id].ok);

  const save = () => {
    if (!valid) return;
    // A field left as it was keeps its exact stored value (no round trip through its text).
    const value = (id: FieldId, original: Value): Value =>
      texts[id] === initial.texts[id] ? original : (parsed[id] as { value: Value }).value;
    const result = registry.run(
      'project.applySettings',
      {
        northAngle: value('northAngle', initial.northAngle) ?? 0,
        site: {
          name: value('name', initial.site.name),
          latitude: value('latitude', initial.site.latitude),
          longitude: value('longitude', initial.site.longitude),
          timeZone: value('timeZone', initial.site.timeZone),
          elevation: value('elevation', initial.site.elevation),
        },
      },
      'dialog',
    );
    if (!result.ran) {
      setFailure(result.message ?? 'Could not save the project settings.');
      return;
    }
    registry.run('dialog.close', undefined, 'dialog');
  };
  const cancel = () => registry.run('dialog.close', undefined, 'dialog');

  return (
    <form
      data-testid="project-settings-dialog"
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <p className={styles.note} data-testid="units-note">
        Units, grid and snap are in Preferences
      </p>
      {FIELDS.map(({ id, label }, i) => {
        const p = parsed[id];
        return (
          <div key={id}>
            <label className={styles.field}>
              {id === 'elevation'
                ? `${label} (${initial.system === 'si' ? 'metres' : 'feet and inches'})`
                : label}
              <input
                data-field={id}
                type="text"
                autoFocus={i === 0}
                autoComplete="off"
                value={texts[id]}
                aria-invalid={!p.ok}
                onChange={(e) => setTexts({ ...texts, [id]: e.target.value })}
              />
            </label>
            {!p.ok && (
              <p role="alert" className={styles.error} data-testid={`error-${id}`}>
                {p.error}
              </p>
            )}
          </div>
        );
      })}
      <p className={styles.note} data-testid="site-note">
        solid keeps these for a later EnergyPlus export. Phase 1 does not use them.
      </p>
      {failure && (
        <p role="alert" className={styles.error} data-testid="save-error">
          {failure}
        </p>
      )}
      <div className={styles.buttons}>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
        <button type="submit" disabled={!valid}>
          Save
        </button>
      </div>
    </form>
  );
}
