import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAppUiPort } from '../core/appUiPort';
import { installUiPort } from '../core/context';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import { getState, initStore } from '../core/store';
import '../features/keymap/commands';
import '../features/prefs/commands';
import { DRAW_ON_GROUND_MESSAGE } from '../prefs/gestures';
import { DialogHost } from './DialogHost';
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
      expect(screen.getByTestId('refusal-zoom').textContent).toMatch(
        /^Plain left and right clicks are reserved for selecting/,
      );
    }
    expect(screen.getAllByTestId('chip-zoom')).toHaveLength(1);
  });

  it('a plain left press on Draw box on the ground shows its own refusal and adds no chip', () => {
    pointerDown(screen.getByTestId('capture-drawOnGround'), { button: 0 });
    expect(screen.getByTestId('refusal-drawOnGround').textContent).toBe(DRAW_ON_GROUND_MESSAGE);
    expect(screen.getAllByTestId('chip-drawOnGround')).toHaveLength(1);
  });

  it('Alt+Left on Pan conflicts with Draw box on the ground and disables Save', () => {
    pointerDown(screen.getByTestId('capture-pan'), { button: 0, altKey: true });
    expect(screen.getByTestId('conflict-pan')).toBeTruthy();
    expect(screen.getByTestId('conflict-drawOnGround')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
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
    expect(screen.getByTestId('nobinding-pan')).toBeTruthy();
    fireEvent.click(screen.getByTestId('reset-gestures'));
    expect(screen.queryByTestId('nobinding-pan')).toBeNull();
    expect(registry.get('prefs.apply')).toBeDefined();
  });
});

describe('PreferencesDialog plan texts', () => {
  beforeEach(() => open());
  afterEach(cleanup);

  it('says the settings apply to this project and are remembered for new projects (R6.3)', () => {
    expect(
      screen.getByText('These apply to this project and are remembered for new projects'),
    ).toBeTruthy();
  });

  it('says the mouse wheel always zooms, inside the gestures section', () => {
    const note = screen.getByText('The mouse wheel always zooms');
    expect(note.closest('fieldset')?.querySelector('legend')?.textContent).toBe('Mouse gestures');
  });

  it('only Draw box on the ground shows a hint, with the plan text (§3.9)', () => {
    expect(screen.getByTestId('hint-drawOnGround').textContent).toBe(
      'Hold while you start a box to draw on the ground, even over a roof.',
    );
    expect(screen.getAllByTestId(/^hint-/)).toHaveLength(1);
  });

  it('a row with no chips says it has no mouse binding, instead of "Unbound" (§3.9)', () => {
    expect(screen.queryByText(/has no mouse binding/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Shift+Middle from Orbit' }));
    expect(
      within(screen.getByTestId('gesture-row-orbit')).getByText(
        'Orbit has no mouse binding; use the orbit cube or the view shortcuts',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Unbound')).toBeNull();
    // Only the emptied row shows it.
    expect(screen.queryAllByText(/has no mouse binding/)).toHaveLength(1);
  });
});

describe('PreferencesDialog Save and Esc', () => {
  beforeEach(() => {
    installUiPort(createAppUiPort({ notify: () => {} }));
    initStore({ ...createInitialState(), dialog: 'prefs' });
  });
  afterEach(cleanup);

  const editEverything = () => {
    fireEvent.change(screen.getByLabelText('Units'), { target: { value: 'SI' } });
    fireEvent.change(screen.getByLabelText('Grid size'), { target: { value: '0.5' } });
    fireEvent.click(screen.getByLabelText('Snap to the grid'));
    pointerDown(screen.getByTestId('capture-orbit'), { button: 2, altKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Shift+Middle from Orbit' }));
  };

  it('Save after editing every field runs prefs.apply exactly once, with the whole draft', () => {
    render(<PreferencesDialog />);
    const applies: unknown[] = [];
    const off = registry.onRun((e) => {
      if (e.id === 'prefs.apply') applies.push(e.args);
    });
    editEverything();
    expect(applies).toHaveLength(0); // nothing is applied while editing
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    off();
    expect(applies).toEqual([
      {
        units: 'SI',
        gridSize: 0.5,
        snap: false,
        gestures: {
          pan: ['Middle'],
          orbit: ['Alt+Right'],
          zoom: ['Ctrl+Middle'],
          drawOnGround: ['Alt+Left'],
        },
      },
    ]);
  });

  it('Esc after editing leaves state.prefs and project.settings unchanged', () => {
    render(<DialogHost />);
    const before = getState();
    editEverything();
    const dialog = screen.getByTestId('dialog-prefs');
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    const after = getState();
    expect(after.dialog).toBeNull();
    expect(after.project.settings).toEqual(before.project.settings);
    expect(after.prefs).toEqual(before.prefs);
  });
});
