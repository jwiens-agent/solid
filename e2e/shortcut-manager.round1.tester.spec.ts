import { expect, test, type Page } from '@playwright/test';

// Tester cases for T16 fix round 1 (card t_6358e9a8): Preferences confirm,
// Esc hint (option A), keyboard-only add via Tab/Enter, real view commands.
type HookWindow = Window & {
  __solid: {
    state(): { dialog: string | null };
    bindings: { all(): { command: string; keys: string; context: string }[] };
  };
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid);
  await page.keyboard.press('k');
  await page.keyboard.press('m');
  await expect(page.getByTestId('shortcut-manager')).toBeVisible();
});

const dialog = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.state().dialog);

test('Preferences link opens directly when the draft is clean', async ({ page }) => {
  await page.getByRole('button', { name: 'Preferences', exact: true }).click();
  await expect(page.getByTestId('prefs-confirm')).toHaveCount(0);
  await expect(page.getByTestId('shortcut-manager')).toHaveCount(0);
  expect(await dialog(page)).toBe('prefs');
});

test('Preferences link asks first with unsaved changes; Keep editing keeps the draft; Discard opens', async ({
  page,
}) => {
  const chips = page.locator(
    '[data-testid="command-row"][data-command="edit.undo"] [data-testid="chip"]',
  );
  const before = await chips.count();
  await page
    .getByRole('button', { name: /^Remove Ctrl\+z from/ })
    .first()
    .click();
  await expect(chips).toHaveCount(before - 1);
  await page.getByRole('button', { name: 'Preferences', exact: true }).click();
  await expect(page.getByTestId('prefs-confirm')).toContainText(
    'loses your unsaved shortcut changes',
  );
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByTestId('prefs-confirm')).toHaveCount(0);
  await expect(page.getByTestId('shortcut-manager')).toBeVisible();
  await expect(chips).toHaveCount(before - 1);
  await page.getByRole('button', { name: 'Preferences', exact: true }).click();
  await page.getByRole('button', { name: 'Discard changes and open Preferences' }).click();
  await expect(page.getByTestId('shortcut-manager')).toHaveCount(0);
  expect(await dialog(page)).toBe('prefs');
  // nothing was saved
  expect(await page.evaluate(() => localStorage.getItem('solid.keymap.v1'))).toBeNull();
});

test('capture hint documents that plain Esc cannot be recorded; Esc cancels the capture only', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Add a shortcut to Toggle snap' }).click();
  const hint = page.getByTestId('capture-panel');
  await expect(hint).toContainText('plain Esc cannot be recorded');
  await expect(hint).toContainText("that command's Reset");
  await expect(hint).toContainText('Reset all');
  await expect(hint).toContainText('importing a file');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('capture-panel')).toHaveCount(0);
  await expect(page.getByTestId('shortcut-manager')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('shortcut-manager')).toHaveCount(0);
});

test('keyboard only: Enter after capture adds; Escape after a finished capture cancels without adding', async ({
  page,
}) => {
  const row = page.locator('[data-testid="command-row"][data-command="grid.toggleSnap"]');
  const chips = row.locator('[data-testid="chip"]');
  const before = await chips.count();
  await page.getByRole('button', { name: 'Add a shortcut to Toggle snap' }).click();
  await page.keyboard.press('Alt+KeyC');
  await page.keyboard.press('Escape');
  await expect(chips).toHaveCount(before);
  await page.getByRole('button', { name: 'Add a shortcut to Toggle snap' }).click();
  await page.keyboard.press('Alt+KeyC');
  await page.keyboard.press('Enter');
  await expect(chips).toHaveCount(before + 1);
  await expect(page.getByTestId('capture-panel')).toHaveCount(0);
});

test('real app: view.orbitToSelection is a listed command, gesture ids are not', async ({
  page,
}) => {
  const ids = await page
    .locator('[data-testid="command-row"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-command') ?? ''));
  expect(ids).toContain('view.orbitToSelection');
  expect(ids.filter((i) => /(^|\.)(pan|orbit|zoom)$/i.test(i))).toEqual([]);
});
