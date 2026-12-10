import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createNullUiPort, installUiPort } from '../../core/context';
import * as history from '../../core/history';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import '../edit/commands';
import '../keymap/commands';
import './commands';

// T22 tester: acceptance criteria 1 and 2 through the registry only.
const run = (id: string, args?: unknown) =>
  registry.run(id, args) as unknown as Record<string, unknown>;
const model = () => getState().project.model;
const setDialog = vi.fn();
const DENVER = {
  name: 'Denver',
  latitude: 39.75,
  longitude: -104.87,
  timeZone: -7,
  elevation: 1610.26,
};
const EMPTY = { name: null, latitude: null, longitude: null, timeZone: null, elevation: null };

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  setDialog.mockClear();
  installUiPort({ ...createNullUiPort(), openDialog: setDialog });
});

describe('T22 AC1', () => {
  it('one undo step, undo to 0 and empty site, redo re-applies', () => {
    expect(run('project.applySettings', { northAngle: 30, site: DENVER }).ran).toBe(true);
    expect(run('edit.undo').ran).toBe(true);
    expect(model().northAngle).toBe(0);
    expect(model().site).toEqual(EMPTY);
    expect(run('edit.undo').ran).toBe(false);
    run('edit.redo');
    expect(model().northAngle).toBe(30);
    expect(model().site).toEqual(DENVER);
  });
  it('same values again add no step', () => {
    run('project.applySettings', { northAngle: 30, site: DENVER });
    run('project.applySettings', { northAngle: 30, site: DENVER });
    run('edit.undo');
    expect(model().northAngle).toBe(0);
    expect(history.canUndo()).toBe(false);
  });
  it.each([
    [-30, 330],
    [400, 40],
    [360, 0],
  ])('northAngle %d stores %d', (a, b) => {
    run('project.applySettings', { northAngle: a });
    expect(model().northAngle).toBe(b);
  });
  it.each([
    ['latitude', { latitude: 91 }, /latitude/i, /90/],
    ['latitude', { latitude: -91 }, /latitude/i, /90/],
    ['longitude', { longitude: -181 }, /longitude/i, /180/],
    ['timeZone', { timeZone: 15 }, /time ?zone/i, /14|12/],
    ['elevation', { elevation: -301 }, /elevation/i, /-300 m to below 8900/],
    ['latitude', { latitude: NaN }, /latitude/i, /./],
  ])('bad %s %j returns bad-args naming field and range and changes nothing', (_f, site, f, r) => {
    run('project.applySettings', { northAngle: 10 });
    const before = getState().project.model;
    const res = run('project.applySettings', { northAngle: 20, site });
    expect(res.ran).toBe(false);
    expect(res.reason).toBe('bad-args');
    const msg = String(res.message ?? res.error ?? JSON.stringify(res));
    expect(msg).toMatch(f);
    expect(msg).toMatch(r);
    expect(getState().project.model).toBe(before);
  });
});

describe('T22 AC2', () => {
  it.each(['project.applySettings', 'project.openSettings'])(
    '%s opens dialog, no undo step',
    (id) => {
      expect(run(id).ran).toBe(true);
      expect(setDialog).toHaveBeenCalledWith('project');
      expect(history.canUndo()).toBe(false);
    },
  );
});
