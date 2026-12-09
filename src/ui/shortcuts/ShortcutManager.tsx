// Shortcut manager (PLAN T16, R3.1, R3.6, R3.7, R3.9, A7, A9, D34, D35). It edits a draft of the
// binding overrides; Save runs keymap.apply, Cancel throws the draft away.
import {
  KeymapFormatError,
  browserReserved,
  createRecorder,
  formatSequence,
  parseOverrides,
  parseSequence,
  serializeOverrides,
  type BindingTable,
  type Recorder,
  type RecorderState,
  type Sequence,
} from '@solid/keymap';
import { useRef, useState, type ChangeEvent } from 'react';
import { registry } from '../../core/registry';
import { bindings } from '../../keyboard/bindings';
import { contextLabel, contextNote } from './contexts';
import { buildModel, commandsOnKeys, matchesText, type ChipModel, type Other } from './model';
import { useKeyCapture } from './useKeyCapture';
import styles from './ShortcutManager.module.css';

type Target = { kind: 'add'; command: string } | { kind: 'search' };
interface Capture {
  target: Target;
  rec: Recorder;
  state: RecorderState;
}

const EXPORT_NAME = 'solid-keymap.json';

function ContextTag({ id }: { id: string }) {
  return (
    <span className={styles.tag} data-testid="context-tag" data-context={id}>
      {contextLabel(id)}
    </span>
  );
}

function otherText(o: Other): string {
  return `${o.name} · ${contextLabel(o.context)}`;
}

function removeKeys(draft: BindingTable, command: string, keys: Sequence) {
  const text = formatSequence(keys);
  draft.set(
    command,
    draft.forCommand(command).filter((s) => formatSequence(s) !== text),
  );
}

function download(filename: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ShortcutManager() {
  const [draft] = useState<BindingTable>(() => bindings.createDraft());
  const [initial] = useState(() => JSON.stringify(draft.overrides()));
  const [askPrefs, setAskPrefs] = useState(false);
  const [, setTick] = useState(0);
  const redraw = () => setTick((t) => t + 1);
  const [query, setQuery] = useState('');
  const [keysQuery, setKeysQuery] = useState<Sequence | null>(null);
  const [capture, setCaptureState] = useState<Capture | null>(null);
  const captureRef = useRef<Capture | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const setCapture = (c: Capture | null) => {
    captureRef.current = c;
    setCaptureState(c);
  };

  const commands = registry.list();
  const model = buildModel(draft, commands);
  const nameOf = (id: string) => registry.get(id)?.name ?? id;

  const startCapture = (target: Target) => {
    setError(null);
    setInfo(null);
    const rec = createRecorder();
    setCapture({ target, rec, state: rec.feed(null) });
  };

  const addBinding = (command: string, keys: Sequence) => {
    const have = draft.forCommand(command);
    if (!have.some((s) => formatSequence(s) === formatSequence(keys))) {
      draft.set(command, [...have, keys]);
    }
    setCapture(null);
    redraw();
  };

  useKeyCapture(
    capture !== null,
    (chord) => {
      const c = captureRef.current;
      if (c === null) return;
      const plainEsc =
        chord.key === 'Escape' && !chord.ctrl && !chord.alt && !chord.shift && !chord.meta;
      if (c.state.status === 'done') {
        // Keys are complete: Esc cancels, Enter confirms (Tab is let through, see below).
        if (plainEsc) setCapture(null);
        else if (
          chord.key === 'Enter' &&
          !chord.ctrl &&
          !chord.alt &&
          !chord.shift &&
          !chord.meta
        ) {
          if (c.target.kind === 'add') addBinding(c.target.command, c.state.keys);
          else {
            setKeysQuery(c.state.keys);
            setCapture(null);
          }
        }
        return;
      }
      const state = c.rec.feed(chord);
      if (state.status === 'cancelled') {
        setCapture(null);
      } else if (state.status === 'done' && c.target.kind === 'search') {
        setKeysQuery(state.keys);
        setCapture(null);
      } else {
        setCapture({ ...c, state });
      }
    },
    (e) => {
      if (captureRef.current?.state.status !== 'done') return false;
      if (e.key === 'Tab') return true;
      // Enter on a button inside the capture panel presses that button.
      return (
        e.key === 'Enter' &&
        e.target instanceof Element &&
        e.target.closest('[data-testid="capture-panel"]') !== null &&
        e.target.closest('button') !== null
      );
    },
  );

  const save = () => {
    setError(null);
    const result = registry.run('keymap.apply', { overrides: draft.overrides() }, 'dialog');
    if (!result.ran) {
      setError(result.message ?? `Shortcuts were not saved (${result.reason ?? 'refused'}).`);
      return;
    }
    registry.run('dialog.close', undefined, 'dialog');
  };

  const cancel = () => {
    registry.run('dialog.close', undefined, 'dialog');
  };

  const exportFile = () => {
    try {
      download(EXPORT_NAME, serializeOverrides(draft.overrides()));
      setInfo(`Exported ${EXPORT_NAME}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const importFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setError(null);
    setInfo(null);
    try {
      const overrides = parseOverrides(await file.text());
      const known = new Set(commands.map((c) => c.id));
      const unknown = Object.keys(overrides).filter((id) => !known.has(id));
      draft.reset();
      for (const [id, texts] of Object.entries(overrides)) {
        if (known.has(id)) {
          draft.set(
            id,
            texts.map((t) => parseSequence(t)),
          );
        }
      }
      setInfo(
        unknown.length === 0
          ? `Imported ${file.name}. Click Save to keep it.`
          : `Imported ${file.name}. Ignored unknown commands: ${unknown.join(', ')}. Click Save to keep it.`,
      );
      redraw();
    } catch (err) {
      setError(
        err instanceof KeymapFormatError
          ? `Could not import ${file.name}: ${err.message}`
          : `Could not read ${file.name}.`,
      );
    } finally {
      input.value = '';
    }
  };

  const keysSearch = keysQuery === null ? null : commandsOnKeys(draft, commands, keysQuery);
  const categories = [...new Set(model.rows.map((r) => r.command.category))];
  const visibleRows = model.rows.filter((r) => matchesText(r, query));
  const blocked = model.conflicts.length > 0;

  const renderChip = (command: string, chip: ChipModel) => (
    <li
      key={chip.text}
      className={styles.chip}
      data-testid="chip"
      data-keys={chip.text}
      data-context={chip.context}
      data-conflict={chip.conflicts.length > 0}
      data-shared={chip.shared.length > 0}
    >
      <kbd>{chip.text}</kbd>
      <span aria-hidden="true">·</span>
      <ContextTag id={chip.context} />
      <button
        type="button"
        className={styles.small}
        aria-label={`Remove ${chip.text} from ${nameOf(command)}`}
        onClick={() => {
          removeKeys(draft, command, chip.keys);
          redraw();
        }}
      >
        ×
      </button>
      {chip.reserved && (
        <span className={styles.warn} data-testid="chip-reserved">
          Reserved by the browser: it may not work
        </span>
      )}
      {chip.shared.length > 0 && (
        <span className={styles.shared} data-testid="chip-shared">
          Shared. Also: {chip.shared.map(otherText).join('; ')}
        </span>
      )}
      {chip.conflicts.map((o) => (
        <span className={styles.conflict} data-testid="chip-conflict" key={o.command}>
          Conflict in {contextLabel(chip.context)} with {o.name}
          <button
            type="button"
            className={styles.small}
            onClick={() => {
              removeKeys(draft, o.command, chip.keys);
              redraw();
            }}
          >
            Remove the other binding
          </button>
        </span>
      ))}
    </li>
  );

  const capturePanel = () => {
    if (capture === null) return null;
    const { target, state } = capture;
    const keys = state.keys;
    const text = formatSequence(keys);
    const own = target.kind === 'add' ? registry.get(target.command) : undefined;
    const used =
      keys.length > 0 && target.kind === 'add' ? commandsOnKeys(draft, commands, keys) : [];
    const otherContexts = used.filter(
      (o) => o.command !== own?.id && o.context !== own?.keyContext,
    );
    const sameContext = used.filter((o) => o.command !== own?.id && o.context === own?.keyContext);
    const done = state.status === 'done';
    return (
      <section className={styles.capture} data-testid="capture-panel" aria-live="polite">
        <p>
          {target.kind === 'add'
            ? `Press the new shortcut for ${nameOf(target.command)}.`
            : 'Press the keys to search for.'}
        </p>
        <p className={styles.preview} data-testid="capture-preview">
          {keys.length > 0 ? text : '…'}
        </p>
        <p className={styles.hint}>
          Letters and digits make a multi-key shortcut: press Enter when you are done. Backspace
          removes the last key. Esc cancels the capture, so plain Esc cannot be recorded here. If
          you remove an Esc shortcut, it comes back only with that command&apos;s Reset, Reset all,
          or by importing a file.
        </p>
        {state.error && (
          <p role="alert" className={styles.warn} data-testid="capture-error">
            {state.error}
          </p>
        )}
        {done && browserReserved(keys) && (
          <p className={styles.warn} data-testid="capture-reserved">
            Reserved by the browser: it may not work.
          </p>
        )}
        {otherContexts.length > 0 && (
          <p className={styles.shared} data-testid="capture-shared">
            Also used in other contexts: {otherContexts.map(otherText).join('; ')}
          </p>
        )}
        {sameContext.length > 0 && (
          <p className={styles.conflict} data-testid="capture-conflict">
            Already used in this context by: {sameContext.map(otherText).join('; ')}. Adding it
            makes a conflict.
          </p>
        )}
        <div className={styles.buttons}>
          {done && target.kind === 'add' && (
            <button type="button" onClick={() => addBinding(target.command, keys)}>
              Add shortcut
            </button>
          )}
          <button type="button" onClick={() => setCapture(null)}>
            Cancel capture
          </button>
        </div>
      </section>
    );
  };

  return (
    <div className={styles.manager} data-testid="shortcut-manager">
      <p className={styles.note} data-testid="gesture-note">
        Pan, orbit and zoom are mouse gestures, not commands. Set them in{' '}
        <button
          type="button"
          className={styles.link}
          onClick={() => {
            if (JSON.stringify(draft.overrides()) === initial) {
              registry.run('prefs.open', undefined, 'dialog');
            } else setAskPrefs(true);
          }}
        >
          Preferences
        </button>
        .
      </p>
      {askPrefs && (
        <div role="alertdialog" className={styles.conflict} data-testid="prefs-confirm">
          <p>Opening Preferences closes this window and loses your unsaved shortcut changes.</p>
          <button
            type="button"
            onClick={() => {
              setAskPrefs(false);
              registry.run('prefs.open', undefined, 'dialog');
            }}
          >
            Discard changes and open Preferences
          </button>{' '}
          <button type="button" onClick={() => setAskPrefs(false)}>
            Keep editing
          </button>
        </div>
      )}

      <div className={styles.tools}>
        <input
          type="search"
          aria-label="Search shortcuts"
          placeholder="Search name, description or keys"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="button"
          aria-pressed={keysSearch !== null || capture?.target.kind === 'search'}
          onClick={() => {
            if (keysQuery !== null) setKeysQuery(null);
            else if (capture?.target.kind === 'search') setCapture(null);
            else startCapture({ kind: 'search' });
          }}
        >
          Search by keys
        </button>
      </div>

      {capturePanel()}

      {error && (
        <p role="alert" className={styles.conflict} data-testid="manager-error">
          {error}
        </p>
      )}
      {info && (
        <p role="status" className={styles.hint} data-testid="manager-info">
          {info}
        </p>
      )}

      <section
        className={styles.summary}
        data-testid="conflict-summary"
        data-count={model.conflicts.length}
      >
        {model.conflicts.length > 0 && <h3>Conflicts (Save is off until they are fixed)</h3>}
        {model.conflicts.map((c) => (
          <div key={`${c.context}\u0000${c.text}`} data-testid="conflict-item">
            <strong>{contextLabel(c.context)}</strong>: <kbd>{c.text}</kbd> is used by{' '}
            {c.commands.map((o) => o.name).join(' and ')}.{' '}
            {c.commands.map((o) => (
              <button
                type="button"
                className={styles.small}
                key={o.command}
                onClick={() => {
                  removeKeys(draft, o.command, parseSequence(c.text));
                  redraw();
                }}
              >
                Remove from {o.name}
              </button>
            ))}
          </div>
        ))}
      </section>

      {keysSearch !== null && keysQuery !== null ? (
        <section data-testid="keys-results" aria-label="Commands on these keys">
          <h3>
            Commands bound to <kbd>{formatSequence(keysQuery)}</kbd>
          </h3>
          {keysSearch.length === 0 && <p>No command uses these keys.</p>}
          <ul className={styles.list}>
            {keysSearch.map((o) => (
              <li key={o.command} data-testid="keys-result" data-command={o.command}>
                <span>{o.name}</span> <span aria-hidden="true">·</span>{' '}
                <ContextTag id={o.context} />
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <div className={styles.rows} data-testid="command-list">
          {categories.map((category) => {
            const rows = visibleRows.filter((r) => r.command.category === category);
            if (rows.length === 0) return null;
            return (
              <section key={category} data-testid="category" data-category={category}>
                <h3>{category}</h3>
                {rows.map(({ command, chips }) => (
                  <div
                    key={command.id}
                    className={styles.row}
                    data-testid="command-row"
                    data-command={command.id}
                  >
                    <div className={styles.head}>
                      <strong>{command.name}</strong>
                      <span className={styles.desc}>{command.description}</span>
                      {contextNote(command.keyContext) && (
                        <span className={styles.context}>{contextNote(command.keyContext)}</span>
                      )}
                    </div>
                    <ul className={styles.chips}>
                      {chips.map((chip) => renderChip(command.id, chip))}
                    </ul>
                    <div className={styles.buttons}>
                      <button
                        type="button"
                        aria-label={`Add a shortcut to ${command.name}`}
                        onClick={() => startCapture({ kind: 'add', command: command.id })}
                      >
                        Add shortcut
                      </button>
                      <button
                        type="button"
                        aria-label={`Reset ${command.name}`}
                        onClick={() => {
                          draft.reset(command.id);
                          redraw();
                        }}
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      )}

      <div className={styles.footer}>
        <button type="button" onClick={exportFile}>
          Export
        </button>
        <button type="button" onClick={() => fileInput.current?.click()}>
          Import
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          data-testid="import-input"
          aria-label="Import shortcuts file"
          onChange={(e) => void importFile(e)}
        />
        <button
          type="button"
          onClick={() => {
            draft.reset();
            redraw();
          }}
        >
          Reset all
        </button>
        <span className={styles.spacer} />
        <button type="button" onClick={cancel}>
          Cancel
        </button>
        <button type="button" disabled={blocked} onClick={save}>
          Save
        </button>
      </div>
    </div>
  );
}
