import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunEvent } from '../../core/command';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { initStore } from '../../core/store';
import { bindings } from '../../keyboard/bindings';
import { contextLabel, contextNote } from './contexts';
import { ShortcutManager } from './ShortcutManager';

// Real KeyboardEvent codes, because the keymap reads `code` for letters.
const CODES: Record<string, string> = {
  y: 'KeyY',
  z: 'KeyZ',
  u: 'KeyU',
  n: 'KeyN',
  c: 'KeyC',
  w: 'KeyW',
};

function press(key: string, mods: { ctrl?: boolean; alt?: boolean; shift?: boolean } = {}) {
  return fireEvent.keyDown(document.body, {
    key,
    code: CODES[key.toLowerCase()] ?? key,
    ctrlKey: !!mods.ctrl,
    altKey: !!mods.alt,
    shiftKey: !!mods.shift,
  });
}

const row = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="command-row"][data-command="${id}"]`)!;
const chip = (id: string, keys: string) =>
  row(id).querySelector<HTMLElement>(`[data-testid="chip"][data-keys="${keys}"]`)!;
const save = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;

/** Add `keys` (one chord) to a command through the capture panel. */
function addKey(
  id: string,
  key: string,
  mods: { ctrl?: boolean; alt?: boolean; shift?: boolean } = {},
) {
  fireEvent.click(within(row(id)).getByRole('button', { name: /^Add a shortcut to/ }));
  press(key, mods);
  fireEvent.click(screen.getByRole('button', { name: 'Add shortcut' }));
}

beforeAll(() => {
  registerAll();
  const test = (id: string, keyContext: string | undefined, defaultKeys?: string[]) =>
    registry.register({
      id,
      name: `Test ${id.slice(-1).toUpperCase()}`,
      description: 'a test command',
      category: 'Test',
      ...(keyContext ? { keyContext } : {}),
      ...(defaultKeys ? { defaultKeys } : {}),
      isEnabled: () => true,
      run: () => {},
    });
  test('test.a', undefined, ['ArrowLeft']);
  test('test.b', 'testPreview', ['ArrowLeft']);
  test('test.c', 'testPreview');
  test('test.d', undefined);
  test('test.e', undefined, ['Escape']); // stands in for a command with a default Esc
});

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  localStorage.clear();
  bindings.resetAll();
});
afterEach(cleanup);

describe('contexts.ts (D35)', () => {
  it('labels known contexts and shows any other id as it is', () => {
    expect(contextLabel('global')).toBe('Global');
    expect(contextLabel('pastePreview')).toBe('Paste preview');
    expect(contextLabel('testPreview')).toBe('testPreview');
    expect(contextLabel('toString')).toBe('toString');
    expect(contextNote('global')).toBeNull();
    expect(contextNote('pastePreview')).toBe('Active only during a paste preview');
  });
});

describe('T16 AC7: contexts, shared shortcuts and conflicts', () => {
  it('shows each context and the shared marker, with no conflict and Save enabled', () => {
    render(<ShortcutManager />);
    const a = chip('test.a', 'ArrowLeft');
    const b = chip('test.b', 'ArrowLeft');
    expect(within(a).getByTestId('context-tag').textContent).toBe('Global');
    expect(within(b).getByTestId('context-tag').textContent).toBe('testPreview');
    expect(within(a).getByTestId('chip-shared').textContent).toContain('Test B · testPreview');
    expect(within(b).getByTestId('chip-shared').textContent).toContain('Test A · Global');
    expect(screen.queryAllByTestId('chip-conflict')).toHaveLength(0);
    expect(screen.getByTestId('conflict-summary').getAttribute('data-count')).toBe('0');
    expect(screen.queryAllByTestId('conflict-item')).toHaveLength(0);
    expect(save().disabled).toBe(false);
  });

  it('capture-searching ArrowLeft lists test.a · Global and test.b · testPreview', () => {
    render(<ShortcutManager />);
    fireEvent.click(screen.getByRole('button', { name: 'Search by keys' }));
    press('ArrowLeft');
    const results = screen.getAllByTestId('keys-result');
    const byCommand = Object.fromEntries(
      results.map((r) => [
        r.getAttribute('data-command'),
        within(r).getByTestId('context-tag').textContent,
      ]),
    );
    expect(byCommand['test.a']).toBe('Global');
    expect(byCommand['test.b']).toBe('testPreview');
    expect(results.length).toBe(new Set(results.map((r) => r.getAttribute('data-command'))).size);
  });

  it('ArrowLeft on test.c (no defaults) conflicts with test.b in testPreview, not with test.a', () => {
    render(<ShortcutManager />);
    addKey('test.c', 'ArrowLeft');
    expect(within(chip('test.c', 'ArrowLeft')).getByTestId('chip-conflict').textContent).toContain(
      'Test B',
    );
    expect(within(chip('test.b', 'ArrowLeft')).getByTestId('chip-conflict').textContent).toContain(
      'Test C',
    );
    expect(within(chip('test.c', 'ArrowLeft')).getByTestId('context-tag').textContent).toBe(
      'testPreview',
    );
    expect(screen.getByTestId('conflict-summary').getAttribute('data-count')).toBe('1');
    expect(screen.getByTestId('conflict-item').textContent).toContain('testPreview');
    expect(within(chip('test.a', 'ArrowLeft')).queryByTestId('chip-conflict')).toBeNull();
    expect(within(chip('test.a', 'ArrowLeft')).getByTestId('chip-shared')).toBeTruthy();
    expect(save().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Remove ArrowLeft from Test C' }));
    expect(save().disabled).toBe(false);
    expect(screen.queryAllByTestId('chip-conflict')).toHaveLength(0);
  });

  it('ArrowLeft on test.d conflicts with test.a in Global and disables Save', () => {
    render(<ShortcutManager />);
    addKey('test.d', 'ArrowLeft');
    expect(within(chip('test.d', 'ArrowLeft')).getByTestId('chip-conflict').textContent).toContain(
      'Conflict in Global with Test A',
    );
    expect(screen.getByTestId('conflict-item').textContent).toContain('Global');
    expect(save().disabled).toBe(true);
    // "remove the other binding" frees the keys again
    fireEvent.click(
      within(chip('test.d', 'ArrowLeft')).getByRole('button', { name: 'Remove the other binding' }),
    );
    expect(row('test.a').querySelector('[data-testid="chip"]')).toBeNull();
    expect(save().disabled).toBe(false);
  });

  it('Ctrl+Y on test.b is shared with edit.redo, and Save sends test.b: [ArrowLeft, Ctrl+y]', () => {
    render(<ShortcutManager />);
    addKey('test.b', 'y', { ctrl: true });
    expect(screen.queryAllByTestId('chip-conflict')).toHaveLength(0);
    expect(within(chip('test.b', 'Ctrl+y')).getByTestId('chip-shared').textContent).toContain(
      'Redo · Global',
    );
    expect(within(chip('edit.redo', 'Ctrl+y')).getByTestId('chip-shared').textContent).toContain(
      'Test B · testPreview',
    );
    expect(save().disabled).toBe(false);
    const events: RunEvent[] = [];
    const off = registry.onRun((e) => events.push(e));
    fireEvent.click(save());
    off();
    const apply = events.find((e) => e.id === 'keymap.apply')!;
    expect(apply.ran).toBe(true);
    expect((apply.args as { overrides: Record<string, string[]> }).overrides['test.b']).toEqual([
      'ArrowLeft',
      'Ctrl+y',
    ]);
    expect(bindings.overrides()['test.b']).toEqual(['ArrowLeft', 'Ctrl+y']);
  });
});

describe('manager behaviour', () => {
  it('lists commands by category, searches by name, description and keys', () => {
    render(<ShortcutManager />);
    expect(row('edit.undo')).toBeTruthy();
    const cats = screen.getAllByTestId('category').map((c) => c.getAttribute('data-category'));
    expect(cats.length).toBe(new Set(cats).size);
    const search = screen.getByRole('searchbox', { name: 'Search shortcuts' });
    fireEvent.change(search, { target: { value: 'undo' } });
    expect(row('edit.undo')).toBeTruthy();
    expect(row('test.a')).toBeNull();
    fireEvent.change(search, { target: { value: 'ctrl+z' } });
    expect(row('edit.undo')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'nothing matches this' } });
    expect(screen.queryAllByTestId('command-row')).toHaveLength(0);
  });

  it('shows the paste-preview note and no pan, orbit or zoom entry', () => {
    render(<ShortcutManager />);
    expect(screen.getByTestId('gesture-note').textContent).toContain('Preferences');
    const ids = screen.getAllByTestId('command-row').map((r) => r.getAttribute('data-command')!);
    expect(ids.filter((id) => /(^|\.)(pan|orbit|zoom)$/i.test(id))).toEqual([]);
  });

  it('the gesture-id pattern rejects gesture ids and accepts view.orbitToSelection', () => {
    const re = /(^|\.)(pan|orbit|zoom)$/i;
    for (const id of ['view.pan', 'view.orbit', 'view.zoom', 'pan']) expect(re.test(id)).toBe(true);
    expect(re.test('view.orbitToSelection')).toBe(false);
  });

  it('keyboard only: Enter adds the captured keys, Tab is not swallowed, Esc cancels', () => {
    render(<ShortcutManager />);
    fireEvent.click(within(row('test.d')).getByRole('button', { name: /^Add a shortcut to/ }));
    press('F6');
    expect(screen.getByRole('button', { name: 'Add shortcut', hidden: false })).toBeTruthy();
    // fireEvent returns false when the handler called preventDefault
    expect(fireEvent.keyDown(document.body, { key: 'Tab', code: 'Tab' })).toBe(true);
    expect(screen.getByTestId('capture-panel')).toBeTruthy();
    expect(fireEvent.keyDown(document.body, { key: 'Enter', code: 'Enter' })).toBe(false);
    expect(screen.queryByTestId('capture-panel')).toBeNull();
    expect(chip('test.d', 'F6')).toBeTruthy();
    // Esc still cancels a finished capture
    fireEvent.click(within(row('test.d')).getByRole('button', { name: /^Add a shortcut to/ }));
    press('F7');
    press('Escape');
    expect(screen.queryByTestId('capture-panel')).toBeNull();
    expect(chip('test.d', 'F7')).toBeNull();
  });

  it('keyboard only: Enter after a finished capture applies it as the search in search-by-keys mode', () => {
    render(<ShortcutManager />);
    fireEvent.click(screen.getByRole('button', { name: 'Search by keys' }));
    press('z', { ctrl: true });
    press('Enter');
    expect(screen.getByTestId('keys-results')).toBeTruthy();
    expect(
      screen.getAllByTestId('keys-result').map((r) => r.getAttribute('data-command')),
    ).toContain('edit.undo');
  });

  it('Preferences opens directly with a clean draft, and asks first with unsaved changes', () => {
    const open = vi.fn();
    const off = registry.onRun((e: RunEvent) => {
      if (e.id === 'prefs.open') open();
    });
    render(<ShortcutManager />);
    fireEvent.click(screen.getByRole('button', { name: 'Preferences' }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('prefs-confirm')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Ctrl+z from Undo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Preferences' }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('prefs-confirm').textContent).toContain('unsaved');
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByTestId('prefs-confirm')).toBeNull();
    expect(chip('edit.undo', 'Ctrl+z')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Preferences' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes and open Preferences' }));
    expect(open).toHaveBeenCalledTimes(2);
    off();
  });

  it('a removed Esc shortcut comes back with that command Reset, and the hint says so', () => {
    render(<ShortcutManager />);
    const esc = { command: 'test.e' };
    const name = 'Test E';
    fireEvent.click(screen.getByRole('button', { name: `Remove Escape from ${name}` }));
    expect(chip(esc!.command, 'Escape')).toBeNull();
    fireEvent.click(within(row(esc!.command)).getByRole('button', { name: /^Add a shortcut to/ }));
    expect(screen.getByTestId('capture-panel').textContent).toMatch(/plain Esc cannot be recorded/);
    expect(screen.getByTestId('capture-panel').textContent).toMatch(/Reset all/);
    press('Escape');
    expect(chip(esc!.command, 'Escape')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `Reset ${name}` }));
    expect(chip(esc!.command, 'Escape')).toBeTruthy();
  });

  it('Reset restores only that command, Reset all restores every command', () => {
    render(<ShortcutManager />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Ctrl+z from Undo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Ctrl+y from Redo' }));
    expect(chip('edit.undo', 'Ctrl+z')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reset Undo' }));
    expect(chip('edit.undo', 'Ctrl+z')).toBeTruthy();
    expect(chip('edit.redo', 'Ctrl+y')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Ctrl+z from Undo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset all' }));
    expect(chip('edit.undo', 'Ctrl+z')).toBeTruthy();
    expect(chip('edit.redo', 'Ctrl+y')).toBeTruthy();
  });

  it('capture: a combo needs Enter, Esc cancels, and a browser-reserved key is warned about', () => {
    render(<ShortcutManager />);
    fireEvent.click(within(row('test.d')).getByRole('button', { name: /^Add a shortcut/ }));
    press('u');
    expect(screen.getByTestId('capture-preview').textContent).toBe('u');
    expect(screen.queryByRole('button', { name: 'Add shortcut' })).toBeNull();
    press('n');
    press('Enter');
    expect(screen.getByTestId('capture-preview').textContent).toBe('u n');
    press('Escape'); // keys complete: Esc cancels the capture
    expect(screen.queryByTestId('capture-panel')).toBeNull();
    expect(row('test.d').querySelector('[data-testid="chip"]')).toBeNull();

    fireEvent.click(within(row('test.d')).getByRole('button', { name: /^Add a shortcut/ }));
    const esc = press('Escape'); // plain Esc cancels capture and is swallowed
    expect(esc).toBe(false); // preventDefault was called
    expect(screen.queryByTestId('capture-panel')).toBeNull();

    fireEvent.click(within(row('test.d')).getByRole('button', { name: /^Add a shortcut/ }));
    press('w', { ctrl: true });
    expect(screen.getByTestId('capture-reserved')).toBeTruthy();
  });

  it('the capture preview names commands in other contexts that already use the keys', () => {
    render(<ShortcutManager />);
    fireEvent.click(within(row('test.c')).getByRole('button', { name: /^Add a shortcut/ }));
    press('y', { ctrl: true });
    expect(screen.getByTestId('capture-shared').textContent).toContain('Redo · Global');
    expect(screen.queryByTestId('capture-conflict')).toBeNull();
  });

  it('import fills the draft, reports a bad file, and nothing is saved until Save', async () => {
    render(<ShortcutManager />);
    const input = screen.getByTestId('import-input') as HTMLInputElement;
    const send = (text: string) =>
      fireEvent.change(input, {
        target: { files: [new File([text], 'k.json', { type: 'application/json' })] },
      });
    send('not json');
    await waitFor(() =>
      expect(screen.getByTestId('manager-error').textContent).toContain('k.json'),
    );
    send(
      JSON.stringify({
        format: 'keymap',
        version: 1,
        overrides: { 'edit.undo': ['u n'], 'no.such': ['a'] },
      }),
    );
    await waitFor(() => expect(chip('edit.undo', 'u n')).toBeTruthy());
    expect(chip('edit.undo', 'Ctrl+z')).toBeNull();
    expect(screen.getByTestId('manager-info').textContent).toContain('no.such');
    expect(bindings.overrides()['edit.undo']).toBeUndefined();
  });
});

describe('keymap.apply', () => {
  it('saves overrides and changes the live bindings', () => {
    expect(registry.run('keymap.apply', { overrides: { 'edit.undo': ['u n'] } }, 'test').ran).toBe(
      true,
    );
    expect(bindings.overrides()).toEqual({ 'edit.undo': ['u n'] });
    expect(JSON.parse(localStorage.getItem('solid.keymap.v1')!).overrides).toEqual({
      'edit.undo': ['u n'],
    });
  });

  it('refuses invalid key text with the format error and changes nothing', () => {
    bindings.apply({ 'edit.undo': ['u n'] });
    const r = registry.run('keymap.apply', { overrides: { 'edit.undo': ['Ctrl+??'] } }, 'test');
    expect(r).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(r.message).toContain('edit.undo');
    expect(bindings.overrides()).toEqual({ 'edit.undo': ['u n'] });
    for (const bad of [{}, { overrides: [] }, { overrides: {}, extra: 1 }, 'x']) {
      expect(registry.run('keymap.apply', bad, 'test').reason).toBe('bad-args');
    }
    expect(registry.run('keymap.apply', undefined, 'test').reason).toBe('disabled');
  });

  it('the manager shows the refusal message and stays open', () => {
    render(<ShortcutManager />);
    const real = registry.run.bind(registry);
    const spy = vi
      .spyOn(registry, 'run')
      .mockImplementation((id, args, source) =>
        id === 'keymap.apply'
          ? { ran: false, reason: 'bad-args', message: 'Invalid shortcut for edit.undo' }
          : real(id, args, source),
      );
    fireEvent.click(save());
    const closed = spy.mock.calls.some((c) => c[0] === 'dialog.close');
    spy.mockRestore();
    expect(screen.getByTestId('manager-error').textContent).toBe('Invalid shortcut for edit.undo');
    expect(closed).toBe(false);
  });
});
