import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAppUiPort } from '../core/appUiPort';
import { installUiPort } from '../core/context';
import * as history from '../core/history';
import { registerAll } from '../core/registerAll';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import { getState, initStore } from '../core/store';
import { bindings } from '../keyboard/bindings';
import { resetFeedback, setFeedback } from '../keyboard/feedback';
import { ComboPanel } from './ComboPanel';
import { DialogHost } from './DialogHost';
import { Inspector } from './Inspector';
import { StatusBar } from './StatusBar';
import { Toolbar } from './Toolbar';
import { startDispatcher } from '../keyboard/dispatcher';

registerAll();

const notices: string[] = [];
beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  resetFeedback();
  notices.length = 0;
  installUiPort(createAppUiPort({ notify: (m) => notices.push(m) }));
  localStorage.clear();
  bindings.resetAll();
});
afterEach(cleanup);

describe('Toolbar (AC1 groundwork)', () => {
  it('has one button per registry entry with a toolbar, in group and order', () => {
    render(<Toolbar />);
    const expected = registry
      .list()
      .filter((c) => c.toolbar)
      .sort(
        (a, b) =>
          a.toolbar!.group.localeCompare(b.toolbar!.group) || a.toolbar!.order - b.toolbar!.order,
      )
      .map((c) => c.id);
    const buttons = within(screen.getByTestId('toolbar')).getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('data-command'))).toEqual(expected);
    expect(expected).toEqual(expect.arrayContaining(['edit.undo', 'edit.redo', 'tool.select']));
  });

  it('shows the name and the current shortcuts in the tooltip', () => {
    render(<Toolbar />);
    const undo = document.querySelector('[data-command="edit.undo"]')!;
    expect(undo.getAttribute('title')).toBe('Undo (Ctrl+z)');
    const redo = document.querySelector('[data-command="edit.redo"]')!;
    expect(redo.getAttribute('title')).toBe('Redo (Ctrl+y, Ctrl+Shift+z)');
    const select = document.querySelector('[data-command="tool.select"]')!;
    expect(select.getAttribute('title')).toBe('Select tool');
  });

  it('follows a rebinding', () => {
    render(<Toolbar />);
    act(() => void bindings.apply({ 'edit.undo': ['Alt+u'] }));
    expect(document.querySelector('[data-command="edit.undo"]')!.getAttribute('title')).toBe(
      'Undo (Alt+u)',
    );
  });

  it('greys out a disabled command, and its button still runs it with source toolbar', () => {
    render(<Toolbar />);
    const undo = document.querySelector('[data-command="edit.undo"]')!;
    expect(undo.getAttribute('data-unavailable')).toBe('true');
    expect(undo.getAttribute('aria-disabled')).toBe('true');
    expect(undo.hasAttribute('disabled')).toBe(false);
    expect(
      document.querySelector('[data-command="tool.select"]')!.getAttribute('aria-disabled'),
    ).toBe('false');
    expect(
      document.querySelector('[data-command="tool.select"]')!.getAttribute('data-unavailable'),
    ).toBe('false');
    const log: { id: string; source: string; ran: boolean; reason?: string }[] = [];
    const off = registry.onRun((e) => log.push(e));
    fireEvent.click(undo);
    off();
    expect(log).toEqual([
      expect.objectContaining({ id: 'edit.undo', source: 'toolbar', ran: false }),
    ]);
  });

  it('a click runs the command', () => {
    initStore({ ...createInitialState(), tool: 'drawBox' });
    render(<Toolbar />);
    fireEvent.click(document.querySelector('[data-command="tool.select"]')!);
    expect(getState().tool).toBe('select');
  });
});

describe('StatusBar', () => {
  it('shows units and snap from the state', () => {
    render(<StatusBar />);
    expect(screen.getByTestId('status-units').textContent).toBe('IP');
    expect(screen.getByTestId('status-snap').textContent).toBe('Snap on');
    act(() => void registry.run('units.toggle'));
    act(() => void registry.run('grid.toggleSnap'));
    expect(screen.getByTestId('status-units').textContent).toBe('SI');
    expect(screen.getByTestId('status-snap').textContent).toBe('Snap off');
  });

  it('shows the last command and its result, and messages', () => {
    render(<StatusBar />);
    expect(screen.getByTestId('status-last').textContent).toBe('Ready');
    act(() =>
      setFeedback({
        last: { id: 'x', name: 'Undo', source: 'toolbar', ran: false, reason: 'disabled' },
      }),
    );
    expect(screen.getByTestId('status-last').textContent).toBe('Undo: disabled (toolbar)');
    act(() => setFeedback({ message: 'Hello' }));
    expect(screen.getByTestId('status-message').textContent).toBe('Hello');
  });

  it('keeps a notice sent during a successful run', () => {
    render(<StatusBar />);
    const stop = startDispatcher();
    registry.register({
      id: 'test.shellNotify',
      name: 'Shell notify',
      description: 'test',
      category: 'Test',
      isEnabled: () => true,
      run: (ctx) => ctx.ui.notify('x'),
    });
    installUiPort(createAppUiPort({ notify: (message) => setFeedback({ message }) }));
    act(() => void registry.run('test.shellNotify', undefined, 'test'));
    stop();
    expect(screen.getByTestId('status-message').textContent).toBe('x');
  });

  it('shows ui.notify messages', () => {
    render(<StatusBar />);
    // main.tsx wires notify to setFeedback; the port here only records.
    act(() => setFeedback({ message: 'Saved' }));
    expect(screen.getByTestId('status-message').textContent).toBe('Saved');
  });
});

describe('ComboPanel (AC2 groundwork)', () => {
  it('is empty and inactive without a combo, and is a polite live region', () => {
    render(<ComboPanel />);
    const panel = screen.getByTestId('combo-panel');
    expect(panel.getAttribute('data-active')).toBe('false');
    expect(panel.getAttribute('aria-live')).toBe('polite');
    expect(panel.textContent).toBe('');
  });

  it('lists the typed keys and each candidate with keys and name', () => {
    render(<ComboPanel />);
    act(() =>
      setFeedback({
        combo: {
          typed: 's',
          candidates: [
            { keys: 's r', command: 'selection.selectRoom', name: 'Select room' },
            { keys: 's x', command: 'a.b', name: 'Other' },
          ],
          complete: null,
        },
      }),
    );
    expect(screen.getByTestId('combo-panel').getAttribute('data-active')).toBe('true');
    expect(screen.getByTestId('combo-typed').textContent).toBe('s');
    expect(screen.getAllByTestId('combo-candidate').map((e) => e.textContent)).toEqual([
      's r Select room',
      's x Other',
    ]);
    expect(screen.queryByTestId('combo-complete')).toBeNull();
  });

  it('shows "Enter → <name>" for a complete match', () => {
    render(<ComboPanel />);
    act(() =>
      setFeedback({
        combo: {
          typed: 'g s',
          candidates: [{ keys: 'g s', command: 'grid.toggleSnap', name: 'Toggle snap' }],
          complete: { keys: 'g s', command: 'grid.toggleSnap', name: 'Toggle snap' },
        },
      }),
    );
    expect(screen.getByTestId('combo-complete').textContent).toBe('Enter → Toggle snap');
  });
});

describe('DialogHost (D16)', () => {
  it('renders nothing while no dialog is set', () => {
    render(<DialogHost />);
    expect(screen.getByTestId('dialog-host').children.length).toBe(0);
  });

  it('keymap.openManager opens the shortcut manager stub as a dialog', () => {
    render(<DialogHost />);
    act(() => void registry.run('keymap.openManager'));
    expect(getState().dialog).toBe('shortcuts');
    const dialog = screen.getByTestId('dialog-shortcuts');
    expect(dialog.tagName).toBe('DIALOG');
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(within(dialog).getByTestId('shortcut-manager')).toBeTruthy();
  });

  it('prefs.open opens the preferences stub', () => {
    render(<DialogHost />);
    act(() => void registry.run('prefs.open'));
    expect(
      within(screen.getByTestId('dialog-prefs')).getByTestId('preferences-dialog'),
    ).toBeTruthy();
  });

  it('Esc (the dialog cancel event) closes it through dialog.close with source dialog', () => {
    render(<DialogHost />);
    act(() => void registry.run('prefs.open'));
    const log: { id: string; source: string }[] = [];
    const off = registry.onRun((e) => log.push(e));
    act(
      () =>
        void fireEvent(
          screen.getByTestId('dialog-prefs'),
          new Event('cancel', { cancelable: true }),
        ),
    );
    off();
    expect(getState().dialog).toBeNull();
    expect(log).toEqual([expect.objectContaining({ id: 'dialog.close', source: 'dialog' })]);
    expect(screen.queryByTestId('dialog-prefs')).toBeNull();
  });

  it('the Close button closes it', () => {
    render(<DialogHost />);
    act(() => void registry.run('keymap.openManager'));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(getState().dialog).toBeNull();
  });
});

describe('app UI port', () => {
  it('opens and closes dialogs and forwards notices', () => {
    const port = createAppUiPort({ notify: (m) => notices.push(m) });
    port.openDialog('project');
    expect(getState().dialog).toBe('project');
    port.closeDialog();
    expect(getState().dialog).toBeNull();
    port.notify('hi');
    expect(notices).toEqual(['hi']);
  });

  it('focusField focuses the element with that data-field', () => {
    render(<input data-field="gridSize" />);
    const input = document.querySelector<HTMLInputElement>('[data-field="gridSize"]')!;
    createAppUiPort({ notify: () => {}, focusField: undefined }).focusField('gridSize');
    return new Promise<void>((resolve) =>
      requestAnimationFrame(() => {
        expect(document.activeElement).toBe(input);
        resolve();
      }),
    );
  });
});

describe('Inspector stub', () => {
  it('has a text input for the keyboard tests', () => {
    render(<Inspector />);
    expect(screen.getByTestId('inspector-input').getAttribute('type')).toBe('text');
  });
});

describe('tool.select', () => {
  it('sets the select tool', () => {
    initStore({ ...createInitialState(), tool: 'drawBox' });
    expect(registry.run('tool.select')).toEqual({ ran: true });
    expect(getState().tool).toBe('select');
  });
});
