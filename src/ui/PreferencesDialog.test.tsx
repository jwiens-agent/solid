import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAppUiPort } from '../core/appUiPort';
import { installUiPort } from '../core/context';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import { getState, initStore } from '../core/store';
import '../features/keymap/commands';
import '../features/prefs/commands';
import { PreferencesDialog } from './PreferencesDialog';

function open() {
  installUiPort(createAppUiPort({ notify: () => {} }));
  initStore({ ...createInitialState(), dialog: 'prefs' });
  return render(<PreferencesDialog />);
}

function pointerDown(el: Element, init: { button: number; altKey?: boolean; shiftKey?: boolean }) {
  // jsdom has no PointerEvent; React listens to the event type, so a MouseEvent will do.
  fireEvent(el, new MouseEvent('pointerdown', { bubbles: true, cancelable: true, ...init }));
}

describe('PreferencesDialog', () => {
  beforeEach(() => open());
  afterEach(cleanup);

  it('shows the current settings', () => {
    expect((screen.getByLabelText('Grid size') as HTMLInputElement).value).toBe("1'");
    expect((screen.getByLabelText('Snap to the grid') as HTMLInputElement).checked).toBe(true);
    expect(screen.getAllByTestId('chip-orbit').map((c) => c.textContent)).toEqual([
      'Shift+Middle×',
    ]);
  });

  it('Save writes units, grid and snap to state.project.settings and state.prefs, then closes', () => {
    fireEvent.change(screen.getByLabelText('Units'), { target: { value: 'SI' } });
    fireEvent.change(screen.getByLabelText('Grid size'), { target: { value: '0.5' } });
    fireEvent.click(screen.getByLabelText('Snap to the grid'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    const s = getState();
    expect(s.project.settings).toMatchObject({ units: 'SI', gridSize: 0.5, snap: false });
    expect(s.prefs).toMatchObject({ units: 'SI', gridSize: 0.5, snap: false });
    expect(s.dialog).toBeNull();
  });

  it('Cancel changes nothing and closes', () => {
    const before = getState();
    fireEvent.change(screen.getByLabelText('Grid size'), { target: { value: '9 ft' } });
    fireEvent.click(screen.getByLabelText('Snap to the grid'));
    pointerDown(screen.getByTestId('capture-pan'), { button: 2, altKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const after = getState();
    expect(after.project.settings).toEqual(before.project.settings);
    expect(after.prefs).toEqual(before.prefs);
    expect(after.dialog).toBeNull();
  });

  it('an invalid grid size shows a message and disables Save', () => {
    fireEvent.change(screen.getByLabelText('Grid size'), { target: { value: 'wide' } });
    expect(screen.getByTestId('grid-error')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('a plain left or right press shows the refusal and adds no chip', () => {
    for (const button of [0, 2]) {
      pointerDown(screen.getByTestId('capture-zoom'), { button });
      expect(screen.getByTestId('refusal-zoom').textContent).toMatch(/reserved/);
    }
    expect(screen.getAllByTestId('chip-zoom')).toHaveLength(1);
  });

  it('Shift+middle for Pan conflicts with Orbit on both rows; removing a chip enables Save', () => {
    pointerDown(screen.getByTestId('capture-pan'), { button: 1, shiftKey: true });
    expect(screen.getByTestId('conflict-pan')).toBeTruthy();
    expect(screen.getByTestId('conflict-orbit')).toBeTruthy();
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Shift+Middle from Orbit' }));
    expect(screen.queryByTestId('conflict-pan')).toBeNull();
    expect(save.disabled).toBe(false);
  });

  it('rebinding Orbit to Alt+Right and saving stores the override', () => {
    pointerDown(screen.getByTestId('capture-orbit'), { button: 2, altKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Shift+Middle from Orbit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(getState().prefs.gestures).toEqual({ orbit: ['Alt+Right'] });
  });

  it('reset restores the default chips', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Remove Middle from Pan' }));
    expect(screen.getByText('Unbound')).toBeTruthy();
    fireEvent.click(screen.getByTestId('reset-gestures'));
    expect(screen.queryByText('Unbound')).toBeNull();
    expect(registry.get('prefs.apply')).toBeDefined();
  });
});
