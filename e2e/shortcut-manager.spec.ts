import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

// T16 shortcut manager, with real keyboard input in both browsers (PLAN T16 AC 1-6).
// edit.copy and selection.selectRoom are registered by later tasks (T14, T15a). Until then the
// plan's rebinding steps use commands that exist today, with the same key kinds:
//   edit.undo -> `u n` (combo), grid.toggleSnap (was `g s`) -> `Alt+C` (stands in for edit.copy),
//   units.toggle (was `u t`) -> `Ctrl+Alt+R` (stands in for selection.selectRoom).

interface Hook {
  log(): { id: string; source: string; ran: boolean }[];
  state(): { dialog: string | null; project: { settings: { units: string; snap: boolean } } };
  bindings: {
    all(): { command: string; keys: string; context: string }[];
    apply(o: Record<string, string[]>): { ok: boolean };
  };
}
type HookWindow = Window & { __solid: Hook };

const hook = <T>(page: Page, fn: (h: Hook) => T) =>
  page.evaluate(
    (src) => new Function('h', `return (${src})(h)`)((window as unknown as HookWindow).__solid),
    fn.toString(),
  ) as Promise<T>;

const runs = (page: Page, id: string) =>
  hook(page, (h) => h.log()).then((l) => l.filter((e) => e.id === id).length);

const keysOf = (page: Page, command: string) =>
  hook(page, (h) => h.bindings.all()).then((all) =>
    all.filter((b) => b.command === command).map((b) => b.keys),
  );

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid);
});

async function open(page: Page) {
  await page.keyboard.press('k');
  await page.keyboard.press('m');
  await expect(page.getByTestId('shortcut-manager')).toBeVisible();
}

const row = (page: Page, id: string) =>
  page.locator(`[data-testid="command-row"][data-command="${id}"]`);
const chip = (page: Page, id: string, keys: string) =>
  row(page, id).locator(`[data-testid="chip"][data-keys="${keys}"]`);
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });

async function startAdd(page: Page, id: string) {
  await row(page, id)
    .getByRole('button', { name: /^Add a shortcut to/ })
    .click();
  await expect(page.getByTestId('capture-panel')).toBeVisible();
}
const confirmAdd = (page: Page) =>
  page.getByRole('button', { name: 'Add shortcut', exact: true }).click();
async function bind(page: Page, id: string, ...presses: string[]) {
  await startAdd(page, id);
  for (const p of presses) await page.keyboard.press(p);
  await confirmAdd(page);
}
const removeChip = (page: Page, id: string, keys: string) =>
  chip(page, id, keys)
    .getByRole('button', { name: /^Remove / })
    .first()
    .click();

test('AC1: rebind three commands, they work, survive a reload, and export/reset/import restores them', async ({
  page,
}, testInfo) => {
  await open(page);
  await removeChip(page, 'edit.undo', 'Ctrl+z');
  await bind(page, 'edit.undo', 'u', 'n', 'Enter');
  await removeChip(page, 'grid.toggleSnap', 'g s');
  await bind(page, 'grid.toggleSnap', 'Alt+c');

  // Ctrl+Shift+R is a hard reload in both browsers: capturing it shows the reserved warning.
  await removeChip(page, 'units.toggle', 'u t');
  await startAdd(page, 'units.toggle');
  await page.keyboard.press('Control+Shift+R');
  await expect(page.getByTestId('capture-reserved')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel capture' }).click();
  await bind(page, 'units.toggle', 'Control+Alt+r');
  await expect(chip(page, 'units.toggle', 'Ctrl+Alt+r')).toBeVisible();
  await expect(save(page)).toBeEnabled();
  await save(page).click();
  await expect(page.getByTestId('dialog-shortcuts')).toHaveCount(0);

  const check = async () => {
    const before = {
      undo: await runs(page, 'edit.undo'),
      snap: await runs(page, 'grid.toggleSnap'),
      units: await runs(page, 'units.toggle'),
    };
    await page.keyboard.press('u');
    await page.keyboard.press('n');
    await page.keyboard.press('Alt+c');
    await page.keyboard.press('Control+Alt+r');
    expect(await runs(page, 'edit.undo')).toBe(before.undo + 1);
    expect(await runs(page, 'grid.toggleSnap')).toBe(before.snap + 1);
    expect(await runs(page, 'units.toggle')).toBe(before.units + 1);
    // the old shortcuts do nothing
    await page.keyboard.press('Control+z');
    await page.keyboard.press('g');
    await page.keyboard.press('s');
    await page.keyboard.press('u');
    await page.keyboard.press('t');
    expect(await runs(page, 'edit.undo')).toBe(before.undo + 1);
    expect(await runs(page, 'grid.toggleSnap')).toBe(before.snap + 1);
    expect(await runs(page, 'units.toggle')).toBe(before.units + 1);
  };
  await check();

  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid);
  await check();

  // export, Reset all, import, Save: the new bindings are back (A7)
  await open(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('solid-keymap.json');
  const path = testInfo.outputPath('solid-keymap.json');
  await file.saveAs(path);
  const exported = JSON.parse(readFileSync(path, 'utf8'));
  expect(exported.overrides['edit.undo']).toEqual(['u n']);

  await page.getByRole('button', { name: 'Reset all' }).click();
  await expect(chip(page, 'edit.undo', 'Ctrl+z')).toBeVisible();
  await expect(chip(page, 'edit.undo', 'u n')).toHaveCount(0);
  await page.getByTestId('import-input').setInputFiles(path);
  await expect(chip(page, 'edit.undo', 'u n')).toBeVisible();
  await expect(chip(page, 'edit.undo', 'Ctrl+z')).toHaveCount(0);
  await save(page).click();
  await expect(page.getByTestId('dialog-shortcuts')).toHaveCount(0);
  expect(await keysOf(page, 'edit.undo')).toEqual(['u n']);
  expect(await keysOf(page, 'grid.toggleSnap')).toEqual(['Alt+c']);
  expect(await keysOf(page, 'units.toggle')).toEqual(['Ctrl+Alt+r']);
  await check();
});

test('AC1: importing a bad file shows an error and changes nothing', async ({ page }, testInfo) => {
  await open(page);
  const path = testInfo.outputPath('bad.json');
  writeFileSync(path, '{"format":"keymap","version":1,"overrides":{"edit.undo":["Ctrl+??"]}}');
  await page.getByTestId('import-input').setInputFiles(path);
  await expect(page.getByTestId('manager-error')).toContainText('edit.undo');
  await expect(chip(page, 'edit.undo', 'Ctrl+z')).toBeVisible();
});

test('AC2: Ctrl+Y on another command conflicts with edit.redo on both rows and disables Save', async ({
  page,
}) => {
  await open(page);
  await bind(page, 'grid.toggleSnap', 'Control+y'); // stands in for edit.copy
  await expect(chip(page, 'grid.toggleSnap', 'Ctrl+y').getByTestId('chip-conflict')).toContainText(
    'Redo',
  );
  await expect(chip(page, 'edit.redo', 'Ctrl+y').getByTestId('chip-conflict')).toContainText(
    'Toggle snap',
  );
  await expect(chip(page, 'edit.redo', 'Ctrl+y').getByTestId('chip-conflict')).toContainText(
    'Global',
  );
  await expect(page.getByTestId('conflict-summary')).toHaveAttribute('data-count', '1');
  await expect(save(page)).toBeDisabled();
  await chip(page, 'grid.toggleSnap', 'Ctrl+y')
    .getByRole('button', { name: 'Remove the other binding' })
    .click();
  await expect(chip(page, 'edit.redo', 'Ctrl+y')).toHaveCount(0);
  await expect(save(page)).toBeEnabled();
});

test('AC3: searching "undo" finds edit.undo; capture-searching Ctrl+Z and Ctrl+Y lists the commands with their context', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('searchbox', { name: 'Search shortcuts' }).fill('undo');
  await expect(row(page, 'edit.undo')).toBeVisible();
  await expect(row(page, 'view.home')).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Search shortcuts' }).fill('');

  await page.getByRole('button', { name: 'Search by keys' }).click();
  await page.keyboard.press('Control+z');
  const hit = page.locator('[data-testid="keys-result"][data-command="edit.undo"]');
  await expect(hit).toBeVisible();
  await expect(hit.getByTestId('context-tag')).toHaveText('Global');

  await page.getByRole('button', { name: 'Search by keys' }).click(); // clear
  await page.getByRole('button', { name: 'Search by keys' }).click();
  await page.keyboard.press('Control+y');
  const redo = page.locator('[data-testid="keys-result"][data-command="edit.redo"]');
  await expect(redo).toBeVisible();
  await expect(redo.getByTestId('context-tag')).toHaveText('Global');
});

test('AC4: global shortcuts do not fire while the manager is open, and Esc closes it without saving', async ({
  page,
}) => {
  await open(page);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+y');
  await page.keyboard.press('g');
  await page.keyboard.press('s');
  expect(await runs(page, 'edit.undo')).toBe(0);
  expect(await runs(page, 'grid.toggleSnap')).toBe(0);

  await removeChip(page, 'edit.undo', 'Ctrl+z');
  // Esc during capture only cancels the capture
  await startAdd(page, 'edit.undo');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('capture-panel')).toHaveCount(0);
  await expect(page.getByTestId('shortcut-manager')).toBeVisible();
  // a plain Esc otherwise closes the dialog, and the draft is thrown away
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dialog-shortcuts')).toHaveCount(0);
  expect(await keysOf(page, 'edit.undo')).toEqual(['Ctrl+z']);
  expect(await page.evaluate(() => localStorage.getItem('solid.keymap.v1'))).toBeNull();

  // and keys work again
  await page.keyboard.press('Control+z');
  expect(await runs(page, 'edit.undo')).toBe(1);
});

test('AC5: Reset on one command restores only that command', async ({ page }) => {
  await open(page);
  await removeChip(page, 'edit.undo', 'Ctrl+z');
  await removeChip(page, 'edit.redo', 'Ctrl+y');
  await removeChip(page, 'grid.toggleSnap', 'g s');
  await row(page, 'edit.redo').getByRole('button', { name: 'Reset Redo' }).click();
  await expect(chip(page, 'edit.redo', 'Ctrl+y')).toBeVisible();
  await expect(chip(page, 'edit.undo', 'Ctrl+z')).toHaveCount(0);
  await expect(chip(page, 'grid.toggleSnap', 'g s')).toHaveCount(0);
  await save(page).click();
  expect(await keysOf(page, 'edit.redo')).toContain('Ctrl+y');
  expect(await keysOf(page, 'edit.undo')).toEqual([]);
  expect(await keysOf(page, 'grid.toggleSnap')).toEqual([]);
});

test('AC6: no pan, orbit or zoom entry, a note about Preferences, and a context tag on every chip', async ({
  page,
}) => {
  await open(page);
  const ids = await page
    .locator('[data-testid="command-row"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-command') ?? ''));
  expect(ids.length).toBeGreaterThan(5);
  expect(
    ids.filter(
      (id) =>
        /^(pan|orbit|zoom)\b|\.(pan|orbit)$/i.test(id) ||
        /^(pan|orbit|zoom)$/i.test(id.split('.').pop() ?? ''),
    ),
  ).toEqual([]);
  await expect(page.getByTestId('gesture-note')).toContainText('Preferences');

  const chips: Locator = page.getByTestId('chip');
  const n = await chips.count();
  expect(n).toBeGreaterThan(5);
  for (let i = 0; i < n; i++) {
    await expect(chips.nth(i).getByTestId('context-tag')).toHaveText(/\S/);
  }
  await expect(chip(page, 'edit.undo', 'Ctrl+z').getByTestId('context-tag')).toHaveText('Global');

  // the note leads to Preferences
  await page.getByTestId('gesture-note').getByRole('button', { name: 'Preferences' }).click();
  await expect(page.getByTestId('dialog-prefs')).toBeVisible();
});

test('keyboard only: Enter adds the captured keys and Enter on Save saves them', async ({
  page,
}) => {
  await open(page);
  // Move focus with the keyboard model (focus + Enter), never a mouse click.
  await row(page, 'grid.toggleSnap')
    .getByRole('button', { name: /^Add a shortcut to/ })
    .focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('capture-panel')).toBeVisible();
  await page.keyboard.press('Alt+c');
  await expect(page.getByRole('button', { name: 'Add shortcut', exact: true })).toBeVisible();
  await page.keyboard.press('Enter'); // confirms: adds the binding
  await expect(page.getByTestId('capture-panel')).toHaveCount(0);
  await expect(chip(page, 'grid.toggleSnap', 'Alt+c')).toBeVisible();
  // Tab is not swallowed during a finished capture
  await startAdd(page, 'units.toggle');
  await page.keyboard.press('F9');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('capture-panel')).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
  await page.keyboard.press('Escape'); // still cancels
  await expect(page.getByTestId('capture-panel')).toHaveCount(0);
  await save(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('dialog-shortcuts')).toHaveCount(0);
  expect(await keysOf(page, 'grid.toggleSnap')).toContain('Alt+c');
  expect(await keysOf(page, 'units.toggle')).not.toContain('F9');
});
