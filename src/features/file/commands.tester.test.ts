import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createContext, createNullUiPort, installUiPort } from '../../core/context';
import * as history from '../../core/history';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { setSiteSettings } from '../../model/ops';
import { toProjectJson } from '../../model/project';
import { fixtures } from '../../model/testFixtures';
import '../grid/commands';
import '../units/commands';
import './commands';
import { isDirty, resetDirty } from './dirty';

const notify = vi.fn();
const confirm = vi.fn();
const pickFile = vi.fn();
const FILE = toProjectJson({
  model: fixtures.F1(),
  settings: { units: 'SI', gridSize: 0.5, snap: false },
});
const edit = () => createContext().transact('Edit', (m) => setSiteSettings(m, { northAngle: 10 }));

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  resetDirty();
  initStore(createInitialState());
  notify.mockClear();
  confirm.mockReset();
  pickFile.mockReset();
  vi.stubGlobal('confirm', confirm);
  window.confirm = confirm;
  installUiPort({ ...createNullUiPort(), notify, pickFile });
});
afterEach(() => vi.unstubAllGlobals());

describe('tester: T25 file.open confirmation', () => {
  it('AC1: discard of a non-boolean is rejected as bad-args and nothing is asked', () => {
    edit();
    const r = registry.run('file.open', { text: FILE, discard: 'yes' });
    expect(r.ran).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
    expect(isDirty()).toBe(true);
  });

  it('AC1: declining twice asks twice and keeps the unsaved edit each time', () => {
    edit();
    confirm.mockReturnValue(false);
    registry.run('file.open', { text: FILE });
    registry.run('file.open', { text: FILE });
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(confirm).toHaveBeenNthCalledWith(2, 'Discard the changes to the current project?');
    expect(isDirty()).toBe(true);
    expect(history.canUndo()).toBe(true);
    expect(notify).not.toHaveBeenCalled();
  });

  it('AC1: declining then accepting loads the file', () => {
    edit();
    confirm.mockReturnValueOnce(false).mockReturnValueOnce(true);
    registry.run('file.open', { text: FILE });
    registry.run('file.open', { text: FILE });
    expect(getState().project.model.rooms).toHaveLength(2);
    expect(isDirty()).toBe(false);
    expect(notify).toHaveBeenLastCalledWith('Opened project');
  });

  it('AC2: a chooser file over a clean project loads with no question', async () => {
    pickFile.mockResolvedValue(new File([FILE], 'x.solid.json'));
    registry.run('file.open');
    await vi.waitFor(() => expect(notify).toHaveBeenLastCalledWith('Opened project'));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('AC2: a chooser file that is invalid JSON over unsaved changes asks nothing', async () => {
    edit();
    pickFile.mockResolvedValue(new File(['nope'], 'x.json'));
    registry.run('file.open');
    await vi.waitFor(() => expect(notify).toHaveBeenCalled());
    expect(confirm).not.toHaveBeenCalled();
    expect(isDirty()).toBe(true);
  });
});
