import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createNullUiPort, installUiPort } from '../../core/context';
import * as history from '../../core/history';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import '../edit/commands';
import '../keymap/commands';
import './commands';

const run = (id: string, args?: unknown) => registry.run(id, args);
const openDialog = vi.fn();
const model = () => getState().project.model;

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
  openDialog.mockClear();
  installUiPort({ ...createNullUiPort(), openDialog });
});

describe('project.applySettings (T22 AC1)', () => {
  it('is one undo step: undo restores 0 and an empty site, redo re-applies', () => {
    expect(run('project.applySettings', { northAngle: 30, site: DENVER })).toEqual({ ran: true });
    expect(model().northAngle).toBe(30);
    expect(model().site).toEqual(DENVER);
    expect(run('edit.undo').ran).toBe(true);
    expect(model().northAngle).toBe(0);
    expect(model().site).toEqual(EMPTY);
    expect(history.canUndo()).toBe(false);
    expect(run('edit.redo').ran).toBe(true);
    expect(model().northAngle).toBe(30);
    expect(model().site).toEqual(DENVER);
  });

  it('the same values again add no step', () => {
    run('project.applySettings', { northAngle: 30, site: DENVER });
    const before = getState();
    run('project.applySettings', { northAngle: 30, site: DENVER });
    expect(getState().project.model).toBe(before.project.model);
    run('edit.undo');
    expect(history.canUndo()).toBe(false);
  });

  it('stores -30 as 330', () => {
    run('project.applySettings', { northAngle: -30 });
    expect(model().northAngle).toBe(330);
  });

  it('a partial site patch keeps the other fields, null clears one', () => {
    run('project.applySettings', { site: DENVER });
    run('project.applySettings', { site: { name: null } });
    expect(model().site).toEqual({ ...DENVER, name: null });
  });

  it.each([
    ['latitude', { latitude: 91 }, /Latitude.*-90 to 90/],
    ['longitude', { longitude: -181 }, /Longitude.*-180 to 180/],
    ['time zone', { timeZone: 15 }, /Time zone.*-12 to 14/],
    ['elevation', { elevation: -301 }, /Elevation.*-300 m/],
    ['NaN elevation', { elevation: NaN }, /Elevation/],
    ['NaN latitude', { latitude: NaN }, /Latitude/],
  ])('rejects bad %s with bad-args naming the field and range', (_n, site, pattern) => {
    run('project.applySettings', { northAngle: 10 });
    const before = getState().project.model;
    const r = run('project.applySettings', { northAngle: 20, site });
    expect(r.ran).toBe(false);
    expect(r.reason).toBe('bad-args');
    expect(r.message).toMatch(pattern);
    expect(getState().project.model).toBe(before);
  });

  it('rejects a bad north angle, unknown fields and non-objects', () => {
    for (const bad of [
      { northAngle: NaN },
      { northAngle: 'x' },
      { northAngle: Infinity },
      { extra: 1 },
      { site: { colour: 'red' } },
      { site: 5 },
      5,
      null,
    ]) {
      const r = run('project.applySettings', bad);
      expect(r).toMatchObject({ ran: false, reason: 'bad-args' });
    }
    expect(history.canUndo()).toBe(false);
  });
});

describe('opening the dialog (T22 AC2)', () => {
  it('applySettings without arguments opens the dialog and adds no step', () => {
    expect(run('project.applySettings')).toEqual({ ran: true });
    expect(openDialog).toHaveBeenCalledWith('project');
    expect(history.canUndo()).toBe(false);
  });

  it('project.openSettings opens the dialog, has key "p s" and a toolbar entry', () => {
    expect(run('project.openSettings')).toEqual({ ran: true });
    expect(openDialog).toHaveBeenCalledWith('project');
    expect(history.canUndo()).toBe(false);
    const c = registry.get('project.openSettings');
    expect(c?.defaultKeys).toEqual(['p s']);
    expect(c?.toolbar).toBeDefined();
  });
});
