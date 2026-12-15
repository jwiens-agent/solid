// T33 (P2-§6 AC4, D63): the projection command, its key and its toolbar button.
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findConflicts, browserReserved, formatSequence, parseSequence } from '@solid/keymap';
import { cameraController } from '../../canvas/camera';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState, defaultPrefs } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { tableInputs } from '../../keyboard/bindings';
import { Toolbar } from '../../ui/Toolbar';

registerAll();

const button = () => document.querySelector('[data-command="view.toggleProjection"]')!;

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  cameraController.setProjection('perspective');
});
afterEach(cleanup);

describe('view.toggleProjection (D61, D63)', () => {
  it('is a View command for idle and pastePreview, with no undo step', () => {
    const c = registry.get('view.toggleProjection')!;
    expect(c.category).toBe('View');
    expect(c.modes).toEqual(['idle', 'pastePreview']);
    expect(c.defaultKeys).toEqual(['Ctrl+Shift+O']);
  });

  it('flips the preference both ways and records no history', () => {
    expect(getState().prefs.projection).toBe('perspective');
    expect(registry.run('view.toggleProjection')).toEqual({ ran: true });
    expect(getState().prefs.projection).toBe('orthographic');
    expect(registry.run('view.toggleProjection')).toEqual({ ran: true });
    expect(getState().prefs.projection).toBe('perspective');
    expect(history.canUndo()).toBe(false);
  });

  it('changes nothing in the project (it is not saved in the project file)', () => {
    const before = getState().project;
    registry.run('view.toggleProjection');
    expect(getState().project).toBe(before);
  });

  it('is available in pastePreview mode', () => {
    const s = getState();
    initStore({ ...s, mode: { kind: 'pastePreview' } as never });
    expect(registry.run('view.toggleProjection')).toEqual({ ran: true });
    expect(getState().prefs.projection).toBe('orthographic');
  });

  it('prefs.apply accepts the projection key and rejects other values', () => {
    expect(registry.run('prefs.apply', { projection: 'orthographic' })).toEqual({ ran: true });
    expect(getState().prefs.projection).toBe('orthographic');
    expect(getState().prefs.units).toBe(defaultPrefs().units);
    const bad = registry.run('prefs.apply', { projection: 'fisheye' });
    expect(bad.ran).toBe(false);
    expect(getState().prefs.projection).toBe('orthographic');
  });
});

describe('default key (D63, Q31)', () => {
  const { defaults } = tableInputs();
  const mine = defaults.filter((b) => b.command === 'view.toggleProjection');

  it('maps Ctrl+Shift+O to the command and nothing else does', () => {
    expect(mine.map((b) => formatSequence(b.keys))).toEqual([
      formatSequence(parseSequence('Ctrl+Shift+O')),
    ]);
    const others = defaults.filter(
      (b) =>
        b.command !== 'view.toggleProjection' &&
        formatSequence(b.keys) === formatSequence(parseSequence('Ctrl+Shift+O')),
    );
    expect(others).toEqual([]);
  });

  it('has no conflict and no reserved chord in the whole default table', () => {
    expect(findConflicts(defaults)).toEqual([]);
    expect(mine.some((b) => browserReserved(b.keys))).toBe(false);
    expect(defaults.filter((b) => browserReserved(b.keys))).toEqual([]);
  });

  it('Cmd does not mirror Ctrl: the chord is Ctrl+Shift+O, not Meta', () => {
    const keys = mine[0]!.keys;
    expect(keys).toHaveLength(1);
    expect(formatSequence(keys)).not.toMatch(/meta|cmd/i);
  });
});

describe('toolbar button (D67)', () => {
  it('has a label and aria-pressed that follow the preference', () => {
    render(<Toolbar />);
    expect(button().textContent).toBe('Perspective');
    expect(button().getAttribute('aria-pressed')).toBe('false');
    act(() => void registry.run('view.toggleProjection'));
    expect(button().textContent).toBe('Orthographic');
    expect(button().getAttribute('aria-pressed')).toBe('true');
    act(() => void registry.run('view.toggleProjection'));
    expect(button().textContent).toBe('Perspective');
    expect(button().getAttribute('aria-pressed')).toBe('false');
  });

  it('clicking the button toggles the preference through the command', () => {
    render(<Toolbar />);
    act(() => (button() as HTMLButtonElement).click());
    expect(getState().prefs.projection).toBe('orthographic');
  });

  it('buttons of commands without toolbar.pressed have no aria-pressed', () => {
    render(<Toolbar />);
    expect(document.querySelector('[data-command="edit.undo"]')!.hasAttribute('aria-pressed')).toBe(
      false,
    );
  });
});
