import { expect, test, type Page } from '@playwright/test';

// T19 fix round 1: follows OWNER_GUIDE section 16 and section 1 (status bar) as written.
interface Hook {
  log(): { id: string; source: string; ran: boolean }[];
}
type HookWindow = Window & { __solid: Hook };
const runs = (page: Page, id: string) =>
  page.evaluate(
    (i) => (window as unknown as HookWindow).__solid.log().filter((e) => e.id === i).length,
    id,
  );
const row = (page: Page, id: string) =>
  page.locator(`[data-testid="command-row"][data-command="${id}"]`);
const chip = (page: Page, keys: string) =>
  row(page, 'edit.undo').locator(`[data-testid="chip"][data-keys="${keys}"]`);
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });

async function open(page: Page) {
  await page.keyboard.press('k');
  await page.keyboard.press('m');
  await expect(page.getByTestId('shortcut-manager')).toBeVisible();
}

test('OWNER_GUIDE s16: remove Ctrl+Z chip, add Ctrl+Shift+U, Save, reload, export/reset/import', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid);

  // Control: adding alone only appends, so Ctrl+Z would still work (the old wording was wrong).
  await open(page);
  await row(page, 'edit.undo')
    .getByRole('button', { name: /^Add a shortcut to/ })
    .click();
  await page.keyboard.press('Control+Shift+u');
  await page.getByRole('button', { name: 'Add shortcut', exact: true }).click();
  await expect(chip(page, 'Ctrl+z')).toBeVisible();
  await expect(chip(page, 'Ctrl+Shift+u')).toBeVisible();
  await page
    .getByRole('button', { name: /^Remove Ctrl\+z from/ })
    .first()
    .click();
  await expect(chip(page, 'Ctrl+z')).toHaveCount(0);
  await save(page).click();
  await expect(page.getByTestId('dialog-shortcuts')).toHaveCount(0);

  const check = async () => {
    const b = await runs(page, 'edit.undo');
    await page.keyboard.press('Control+Shift+u');
    expect(await runs(page, 'edit.undo')).toBe(b + 1);
    await page.keyboard.press('Control+z');
    expect(await runs(page, 'edit.undo')).toBe(b + 1);
  };
  await check();
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid);
  await check();

  await open(page);
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const path = testInfo.outputPath('k.json');
  await (await dl).saveAs(path);
  await page.getByRole('button', { name: 'Reset all' }).click();
  await expect(chip(page, 'Ctrl+z')).toBeVisible();
  await page.getByTestId('import-input').setInputFiles(path);
  await save(page).click();
  await expect(page.getByTestId('dialog-shortcuts')).toHaveCount(0);
  await check();
});

test('OWNER_GUIDE s1: status bar shows last command+result, message, units, snap; no grid size', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid);
  const bar = page.getByTestId('status-bar');
  await expect(page.getByTestId('status-last')).toBeVisible();
  await expect(page.getByTestId('status-message')).toBeAttached();
  await expect(page.getByTestId('status-units')).toBeVisible();
  await expect(page.getByTestId('status-snap')).toHaveText(/^Snap (on|off)$/);
  await expect(bar).not.toContainText(/grid/i);
});
