import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunEvent } from '../../core/command';
import { createContext, createNullUiPort, installUiPort, undo } from '../../core/context';
import * as history from '../../core/history';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { setSiteSettings } from '../../model/ops';
import { toProjectJson } from '../../model/project';
import { fixtures } from '../../model/testFixtures';
import { initialStateFromPrefs } from '../../prefs/project';
import '../grid/commands';
import '../units/commands';
import './commands';
import { isDirty, resetDirty } from './dirty';

const run = (id: string, args?: unknown) => registry.run(id, args);
const notify = vi.fn();
const download = vi.fn();
const pickFile = vi.fn();
const confirm = vi.fn();

const SI_FILE = toProjectJson({
  model: fixtures.F1(),
  settings: { units: 'SI', gridSize: 0.5, snap: false },
});
/** One undo step on the model (tests may use the context directly: rule B exempts them). */
const edit = () => createContext().transact('Edit', (m) => setSiteSettings(m, { northAngle: 10 }));
const selectRoomA = () => createContext().setSelection([{ kind: 'room', roomId: 'A' }]);
const pastePreviewMode = () => ({
  kind: 'pastePreview' as const,
  session: {
    strategy: 'adjacent',
    payload: {
      format: 'solid-clipboard' as const,
      version: 1 as const,
      rooms: [],
      bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
    },
    state: null,
  },
});

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  resetDirty();
  initStore(createInitialState()); // the first state published is the clean state
  notify.mockClear();
  download.mockClear();
  pickFile.mockReset();
  confirm.mockReset();
  vi.stubGlobal('confirm', confirm);
  window.confirm = confirm;
  installUiPort({ ...createNullUiPort(), notify, download, pickFile });
});
afterEach(() => vi.unstubAllGlobals());

describe('file.open { text } (AC2, AC5)', () => {
  it('uses the file settings, leaves prefs alone, clears history and selection', async () => {
    edit();
    selectRoomA();
    expect(getState().selection).toHaveLength(1);
    expect(history.canUndo()).toBe(true);
    const prefs = getState().prefs;
    expect(run('file.open', { text: SI_FILE, discard: true }).ran).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    const s = getState();
    expect(s.project.settings).toEqual({ units: 'SI', gridSize: 0.5, snap: false });
    expect(s.prefs).toBe(prefs);
    expect(s.project.model.rooms.map((r) => r.id)).toEqual(['A', 'B']);
    expect(s.selection).toEqual([]);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
    expect(registry.isEnabled('edit.undo')).toBe(false);
    expect(isDirty()).toBe(false);
  });

  it('on a bad file keeps the project and says why', async () => {
    run('file.open', { text: SI_FILE });
    edit();
    const before = getState();
    expect(run('file.open', { text: '{"format":"solid-project","schemaVersion":9}' }).ran).toBe(
      true,
    );
    expect(getState().project).toBe(before.project);
    expect(history.canUndo()).toBe(true);
    expect(notify).toHaveBeenLastCalledWith(
      'Could not open the file: This file was made by a newer version of solid',
    );
  });

  it('rejects arguments without text', () => {
    expect(run('file.open', { text: 5 })).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(run('file.open', {})).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(run('file.open', { text: SI_FILE, discard: 'yes' })).toMatchObject({
      ran: false,
      reason: 'bad-args',
    });
  });
});

describe('file.open over unsaved changes (T25 AC1)', () => {
  const dirtyProject = () => {
    edit();
    selectRoomA();
    expect(isDirty()).toBe(true);
  };

  it('declined: nothing changes, no message, and the run event says ran', () => {
    dirtyProject();
    const before = getState();
    const events: RunEvent[] = [];
    const off = registry.onRun((e) => events.push(e));
    confirm.mockReturnValue(false);
    expect(run('file.open', { text: SI_FILE }).ran).toBe(true);
    off();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledWith('Discard the changes to the current project?');
    expect(events[0]).toMatchObject({ id: 'file.open', ran: true });
    expect(getState().project).toBe(before.project);
    expect(getState().selection).toBe(before.selection);
    expect(history.canUndo()).toBe(true);
    expect(isDirty()).toBe(true);
    expect(notify).not.toHaveBeenCalled();
  });

  it('accepted: loads the file, empties the history and marks it saved', () => {
    dirtyProject();
    confirm.mockReturnValue(true);
    run('file.open', { text: SI_FILE });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(getState().project.model.rooms.map((r) => r.id)).toEqual(['A', 'B']);
    expect(getState().selection).toEqual([]);
    expect(history.canUndo()).toBe(false);
    expect(isDirty()).toBe(false);
    expect(notify).toHaveBeenLastCalledWith('Opened project');
  });

  it('discard: true never asks', () => {
    dirtyProject();
    run('file.open', { text: SI_FILE, discard: true });
    expect(confirm).not.toHaveBeenCalled();
    expect(getState().project.model.rooms).toHaveLength(2);
  });

  it('a saved project never asks', () => {
    run('file.open', { text: SI_FILE });
    run('file.open', { text: SI_FILE });
    expect(confirm).not.toHaveBeenCalled();
    expect(notify).toHaveBeenLastCalledWith('Opened project');
  });

  it('a bad file shows its error and never asks', () => {
    dirtyProject();
    run('file.open', { text: 'nope' });
    expect(confirm).not.toHaveBeenCalled();
    expect(notify).toHaveBeenLastCalledWith('Could not open the file: The file is not valid JSON');
  });

  it('the chooser path asks only after the file is chosen and read', async () => {
    dirtyProject();
    confirm.mockReturnValue(true);
    let pick!: (f: File) => void;
    pickFile.mockReturnValue(new Promise<File>((r) => (pick = r)));
    run('file.open');
    await Promise.resolve();
    expect(confirm).not.toHaveBeenCalled();
    // The file is chosen, but its text is not read yet: still nothing asked.
    const chosenFile = new File([SI_FILE], 'x.solid.json');
    let release!: (t: string) => void;
    vi.spyOn(chosenFile, 'text').mockReturnValue(new Promise<string>((r) => (release = r)));
    pick(chosenFile);
    await Promise.resolve();
    await Promise.resolve();
    expect(confirm).not.toHaveBeenCalled();
    release(SI_FILE);
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(getState().project.model.rooms).toHaveLength(2);
  });

  it('the chooser path: declining after the choice keeps the project', async () => {
    dirtyProject();
    confirm.mockReturnValue(false);
    const before = getState().project;
    pickFile.mockResolvedValue(new File([SI_FILE], 'x.solid.json'));
    run('file.open');
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(getState().project).toBe(before);
    expect(notify).not.toHaveBeenCalled();
  });

  it('a cancelled chooser or an unreadable file asks nothing', async () => {
    dirtyProject();
    pickFile.mockResolvedValue(null);
    run('file.open');
    await Promise.resolve();
    await Promise.resolve();
    const file = new File(['x'], 'a.json');
    vi.spyOn(file, 'text').mockRejectedValue(new Error('io'));
    pickFile.mockResolvedValue(file);
    run('file.open');
    await vi.waitFor(() =>
      expect(notify).toHaveBeenLastCalledWith('Could not open the file: it could not be read'),
    );
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('file.open without arguments: the picker', () => {
  it('opens the picker and loads the chosen file', async () => {
    pickFile.mockResolvedValue(new File([SI_FILE], 'x.solid.json'));
    expect(run('file.open').ran).toBe(true);
    expect(pickFile).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(getState().project.settings.units).toBe('SI'));
    expect(getState().project.model.rooms).toHaveLength(2);
  });

  it('loads the chosen file through a second file.open run event (a)', async () => {
    const events: RunEvent[] = [];
    const off = registry.onRun((e) => events.push(e));
    pickFile.mockResolvedValue(new File([SI_FILE], 'x.solid.json'));
    run('file.open');
    await vi.waitFor(() => expect(getState().project.settings.units).toBe('SI'));
    off();
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ id: 'file.open', ran: true });
    expect(events[1]).toMatchObject({
      id: 'file.open',
      args: { text: SI_FILE },
      source: 'dialog',
      ran: true,
    });
    expect(getState().project.model.rooms).toHaveLength(2);
  });

  it('does not load when the mode changed while the picker was open (b)', async () => {
    const events: RunEvent[] = [];
    const off = registry.onRun((e) => events.push(e));
    let pick!: (f: File) => void;
    pickFile.mockReturnValue(new Promise<File>((r) => (pick = r)));
    run('file.open');
    createContext().setMode(pastePreviewMode());
    const before = getState().project;
    pick(new File([SI_FILE], 'x.solid.json'));
    await vi.waitFor(() => expect(events).toHaveLength(2));
    off();
    expect(events[1]).toMatchObject({ id: 'file.open', ran: false, reason: 'mode' });
    expect(getState().project).toBe(before);
  });

  it('does nothing when the picker is cancelled', async () => {
    pickFile.mockResolvedValue(null);
    const before = getState();
    run('file.open');
    await Promise.resolve();
    await Promise.resolve();
    expect(getState()).toBe(before);
    expect(notify).not.toHaveBeenCalled();
  });

  it('shows the error for an invalid chosen file and keeps the project', async () => {
    run('file.open', { text: SI_FILE });
    const before = getState().project;
    pickFile.mockResolvedValue(new File(['nope'], 'bad.json'));
    run('file.open');
    await vi.waitFor(() =>
      expect(notify).toHaveBeenLastCalledWith(
        'Could not open the file: The file is not valid JSON',
      ),
    );
    expect(getState().project).toBe(before);
  });

  it('reports a file that cannot be read', async () => {
    const file = new File(['x'], 'a.json');
    vi.spyOn(file, 'text').mockRejectedValue(new Error('io'));
    pickFile.mockResolvedValue(file);
    run('file.open');
    await vi.waitFor(() =>
      expect(notify).toHaveBeenLastCalledWith('Could not open the file: it could not be read'),
    );
  });
});

describe('file.save', () => {
  it('downloads <name>.solid.json with the project and its settings', () => {
    run('units.toggle');
    expect(run('file.save').ran).toBe(true);
    expect(download).toHaveBeenCalledTimes(1);
    const [name, text, mime] = download.mock.calls[0] as [string, string, string];
    expect(name).toBe('project.solid.json');
    expect(mime).toBe('application/json');
    expect(text).toBe(toProjectJson(getState().project));
    expect(JSON.parse(text).units).toBe('SI');
  });

  it('marks the project as not changed', async () => {
    edit();
    expect(isDirty()).toBe(true);
    run('file.save');
    expect(isDirty()).toBe(false);
    edit(); // the same value again: no change
    expect(isDirty()).toBe(false);
  });
});

describe('file.new (AC5, AC9)', () => {
  it('starts an empty model with settings from the prefs, not from the opened file', () => {
    initStore(
      initialStateFromPrefs({
        units: 'IP',
        gridSize: 0.3048,
        snap: true,
        projection: 'perspective',
        gestures: {},
      }),
    );
    resetDirty();
    run('file.open', { text: SI_FILE });
    expect(getState().project.settings.units).toBe('SI');
    selectRoomA();
    expect(getState().selection).toHaveLength(1);
    expect(run('file.new').ran).toBe(true);
    expect(confirm).not.toHaveBeenCalled(); // nothing changed since the open
    const s = getState();
    expect(s.project.settings).toEqual({ units: 'IP', gridSize: 0.3048, snap: true });
    expect(s.project.model).toEqual({
      rooms: [],
      northAngle: 0,
      site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
    });
    expect(s.selection).toEqual([]);
  });

  it('takes units, grid size and snap from prefs that differ from the built-ins (R6.3, D24)', () => {
    initStore(
      initialStateFromPrefs({
        units: 'SI',
        gridSize: 0.5,
        snap: false,
        projection: 'perspective',
        gestures: {},
      }),
    );
    resetDirty();
    const IP_FILE = toProjectJson({
      model: fixtures.F1(),
      settings: { units: 'IP', gridSize: 0.3048, snap: true },
    });
    run('file.open', { text: IP_FILE });
    expect(getState().project.settings).toEqual({ units: 'IP', gridSize: 0.3048, snap: true });
    expect(run('file.new').ran).toBe(true);
    expect(getState().project.settings).toEqual({ units: 'SI', gridSize: 0.5, snap: false });
  });

  it('resets northAngle and the site', async () => {
    run('file.open', {
      text: toProjectJson({
        model: setSiteSettings(fixtures.S1(), { northAngle: 30, site: { name: 'Denver' } }),
        settings: getState().project.settings,
      }),
    });
    expect(getState().project.model.northAngle).toBe(30);
    run('file.new');
    expect(getState().project.model.northAngle).toBe(0);
    expect(getState().project.model.site.name).toBeNull();
  });

  it('asks first when the project changed, and keeps it on No', async () => {
    run('file.open', { text: SI_FILE });
    edit();
    confirm.mockReturnValue(false);
    const before = getState().project;
    expect(run('file.new').ran).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(getState().project).toBe(before);
    expect(history.canUndo()).toBe(true);
  });

  it('replaces the project on Yes, and clears the history', async () => {
    run('file.open', { text: SI_FILE });
    edit();
    confirm.mockReturnValue(true);
    run('file.new');
    expect(getState().project.model.rooms).toEqual([]);
    expect(history.canUndo()).toBe(false);
    expect(isDirty()).toBe(false);
  });

  it('does not ask for { discard: true }, and rejects other arguments', async () => {
    edit();
    run('file.new', { discard: true });
    expect(confirm).not.toHaveBeenCalled();
    expect(getState().project.model.northAngle).toBe(0);
    expect(run('file.new', { discard: 'yes' })).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(run('file.new', 3)).toMatchObject({ ran: false, reason: 'bad-args' });
  });
});

describe('the dirty flag (AC6, AC10)', () => {
  it('starts clean', () => {
    expect(isDirty()).toBe(false);
  });

  it.each([
    ['units.toggle', undefined],
    ['units.setSI', undefined],
    ['grid.setSize', { size: 0.5 }],
    ['grid.toggleSnap', undefined],
  ])('%s marks the project as changed, so file.new asks', (id, args) => {
    expect(run(id, args).ran).toBe(true);
    expect(isDirty()).toBe(true);
    confirm.mockReturnValue(false);
    run('file.new');
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('switching units there and back is not a change', () => {
    run('units.toggle');
    run('units.toggle');
    expect(isDirty()).toBe(false);
  });

  it('a model edit marks it, and undo back to the saved model clears it', async () => {
    edit();
    expect(isDirty()).toBe(true);
    undo();
    expect(isDirty()).toBe(false);
  });

  it('a change to northAngle or site marks it (AC10)', async () => {
    createContext().transact('North', (m) => setSiteSettings(m, { northAngle: 45 }));
    expect(isDirty()).toBe(true);
    run('file.save');
    expect(isDirty()).toBe(false);
    createContext().transact('Site', (m) => setSiteSettings(m, { site: { latitude: 39.75 } }));
    expect(isDirty()).toBe(true);
  });

  it('a new or opened project is not changed', () => {
    run('file.open', { text: SI_FILE });
    expect(isDirty()).toBe(false);
    run('units.toggle');
    run('file.new', { discard: true });
    expect(isDirty()).toBe(false);
  });
});

describe('the beforeunload guard', () => {
  const fire = () => {
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    return e;
  };

  it('warns only while the project has changes', async () => {
    expect(fire().defaultPrevented).toBe(false);
    run('units.toggle');
    expect(fire().defaultPrevented).toBe(true);
    run('file.save');
    expect(fire().defaultPrevented).toBe(false);
  });
});

describe('registration', () => {
  it('binds Alt+N, Ctrl+O and Ctrl+S and puts all three on the toolbar', () => {
    const keys = (id: string) => registry.get(id)?.defaultKeys;
    expect(keys('file.new')).toEqual(['Alt+N']);
    expect(keys('file.open')).toEqual(['Ctrl+O']);
    expect(keys('file.save')).toEqual(['Ctrl+S']);
    for (const id of ['file.new', 'file.open', 'file.save']) {
      expect(registry.get(id)?.toolbar?.group).toBe('file');
    }
  });
});
