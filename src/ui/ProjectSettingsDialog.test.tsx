import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAppUiPort } from '../core/appUiPort';
import { installUiPort } from '../core/context';
import * as history from '../core/history';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import { getState, initStore } from '../core/store';
import '../features/edit/commands';
import '../features/keymap/commands';
import '../features/project/commands';
import { DialogHost } from './DialogHost';
import { ProjectSettingsDialog } from './ProjectSettingsDialog';

const DENVER = {
  name: 'Denver',
  latitude: 39.75,
  longitude: -104.87,
  timeZone: -7,
  elevation: 1610.258,
};

function open(units: 'IP' | 'SI' = 'IP', northAngle = 0, site: object = {}) {
  installUiPort(createAppUiPort({ notify: () => {} }));
  const s = createInitialState();
  initStore({
    ...s,
    dialog: 'project',
    project: {
      ...s.project,
      settings: { ...s.project.settings, units },
      model: {
        ...s.project.model,
        northAngle,
        site: { ...s.project.model.site, ...site },
      },
    },
  });
  history.clear();
  return render(<ProjectSettingsDialog />);
}

const field = (id: string) => document.querySelector(`[data-field="${id}"]`) as HTMLInputElement;
const type = (id: string, value: string) => fireEvent.change(field(id), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));

afterEach(cleanup);

describe('ProjectSettingsDialog', () => {
  beforeEach(() => open());

  it('shows blank site fields and north angle 0 for a new project', () => {
    expect(field('northAngle').value).toBe('0');
    for (const id of ['name', 'latitude', 'longitude', 'timeZone', 'elevation']) {
      expect(field(id).value).toBe('');
    }
  });

  it('shows no units, grid or snap fields, and the note pointing to Preferences (AC7)', () => {
    expect(document.querySelectorAll('select, input[type="checkbox"]')).toHaveLength(0);
    expect(document.querySelectorAll('input')).toHaveLength(6);
    expect(screen.getByTestId('units-note').textContent).toBe(
      'Units, grid and snap are in Preferences',
    );
    expect(screen.getByTestId('site-note').textContent).toBe(
      'solid keeps these for a later EnergyPlus export. Phase 1 does not use them.',
    );
  });

  it('Save runs one command: one undo step, and the dialog closes (AC3)', () => {
    type('northAngle', '30');
    type('name', 'Denver');
    type('latitude', '39.75');
    type('longitude', '-104.87');
    type('timeZone', '-7');
    type('elevation', "5283'");
    save();
    const m = getState().project.model;
    expect(m.northAngle).toBe(30);
    expect(m.site).toMatchObject({ ...DENVER, elevation: expect.closeTo(1610.258, 3) });
    expect(getState().dialog).toBeNull();
    registry.run('edit.undo');
    expect(getState().project.model.northAngle).toBe(0);
    expect(getState().project.model.site.name).toBeNull();
    expect(history.canUndo()).toBe(false);
  });

  it('nothing changes before Save (draft)', () => {
    const before = getState().project.model;
    type('latitude', '12');
    expect(getState().project.model).toBe(before);
  });

  it('latitude 95 shows a message and disables Save (AC5)', () => {
    type('latitude', '95');
    expect(screen.getByTestId('error-latitude').textContent).toMatch(/-90 to 90/);
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    save();
    expect(getState().project.model.site.latitude).toBeNull();
    type('latitude', '45');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('rejects text that is not a number', () => {
    type('longitude', 'abc');
    expect(screen.getByTestId('error-longitude').textContent).toBe('Enter a number.');
    type('longitude', '');
    expect(screen.queryByTestId('error-longitude')).toBeNull();
  });

  it('Cancel closes with no change and no undo step (AC5)', () => {
    const before = getState().project.model;
    type('name', 'Denver');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(getState().project.model).toBe(before);
    expect(getState().dialog).toBeNull();
    expect(history.canUndo()).toBe(false);
  });
});

describe('ProjectSettingsDialog with data', () => {
  it('shows the stored values, elevation in the project units (IP)', () => {
    open('IP', 30, DENVER);
    expect(field('northAngle').value).toBe('30');
    expect(field('name').value).toBe('Denver');
    expect(field('latitude').value).toBe('39.75');
    expect(field('timeZone').value).toBe('-7');
    expect(field('elevation').value).toBe("5283'");
  });

  it('shows elevation in metres under SI', () => {
    open('SI', 30, DENVER);
    expect(field('elevation').value).toBe('1610.258 m');
  });

  it('clearing a field and saving stores null for it (AC5)', () => {
    open('IP', 30, DENVER);
    type('latitude', '');
    type('name', '  ');
    save();
    const m = getState().project.model;
    expect(m.site.latitude).toBeNull();
    expect(m.site.name).toBeNull();
    expect(m.site.longitude).toBe(-104.87);
  });

  it('a field left as it was keeps its exact stored value', () => {
    open('IP', 0, { elevation: 1610.26 });
    type('name', 'X');
    save();
    expect(getState().project.model.site.elevation).toBe(1610.26);
  });

  it('Save with nothing changed adds no undo step', () => {
    open('IP', 30, DENVER);
    save();
    expect(history.canUndo()).toBe(false);
    expect(getState().dialog).toBeNull();
  });

  it('is hosted by DialogHost for dialog "project", and Esc discards', () => {
    open();
    cleanup();
    render(<DialogHost />);
    expect(screen.getByTestId('project-settings-dialog')).toBeTruthy();
    const dlg = screen.getByTestId('dialog-project');
    type('name', 'Denver');
    fireEvent(dlg, new Event('cancel', { cancelable: true }));
    expect(getState().dialog).toBeNull();
    expect(getState().project.model.site.name).toBeNull();
    expect(history.canUndo()).toBe(false);
  });
});
