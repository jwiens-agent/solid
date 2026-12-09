// Tester cases for T8 (card t_3d5b12eb), independent of keyboard.spec.ts.
import { expect, test, type Page } from '@playwright/test';

type W = Window & {
  __solid: {
    log(): { id: string; source: string }[];
    state(): { dialog: string | null; project: { settings: { units: string; snap: boolean } } };
    bindings: { apply(o: Record<string, string[]>): { ok: boolean } };
  };
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as W).__solid);
});

const log = (page: Page) => page.evaluate(() => (window as unknown as W).__solid.log());
const settings = (page: Page) =>
  page.evaluate(() => (window as unknown as W).__solid.state().project.settings);

test('T-AC1 Ctrl+Z and Undo click: one run each, sources keyboard/toolbar', async ({ page }) => {
  await page.keyboard.press('Control+z');
  expect((await log(page)).filter((e) => e.id === 'edit.undo')).toHaveLength(1);
  await page.getByRole('button', { name: 'Undo' }).click({ force: true }); // aria-disabled: still clickable
  const runs = (await log(page)).filter((e) => e.id === 'edit.undo');
  expect(runs.map((r) => r.source)).toEqual(['keyboard', 'toolbar']);
});

test('T-AC2 combo panel: candidates, Backspace, Esc', async ({ page }) => {
  await page.evaluate(() =>
    (window as unknown as W).__solid.bindings.apply({
      'view.home': ['k x y'],
      'view.zoomExtents': ['k x z'],
    }),
  );
  const panel = page.getByTestId('combo-panel');
  await expect(panel).toHaveAttribute('data-active', 'false');
  await page.keyboard.press('k');
  await expect(panel).toHaveAttribute('data-active', 'true');
  await expect(panel).toHaveAttribute('aria-live', 'polite');
  await expect(page.getByTestId('combo-candidate')).toHaveCount(3);
  await expect(panel).toContainText('Home view');
  await expect(panel).toContainText('Zoom to extents');
  await page.keyboard.press('x');
  await expect(page.getByTestId('combo-candidate')).toHaveCount(2);
  await page.keyboard.press('Backspace');
  await expect(page.getByTestId('combo-candidate')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveAttribute('data-active', 'false');
  expect((await log(page)).filter((e) => e.source === 'keyboard')).toEqual([]);
});

test('T-AC3 typing in the Inspector input runs nothing; Esc leaves the field', async ({ page }) => {
  const input = page.getByTestId('inspector-input');
  await input.click();
  await page.keyboard.type('ugstk');
  await expect(input).toHaveValue('ugstk');
  expect(await log(page)).toEqual([]);
  expect((await settings(page)).units).toBe('IP');
  await expect(page.getByTestId('combo-panel')).toHaveAttribute('data-active', 'false');
  await page.keyboard.press('Escape');
  await expect(input).not.toBeFocused();
});

test('T-AC4 rebinding survives reload; old binding gone', async ({ page }) => {
  await page.evaluate(() =>
    (window as unknown as W).__solid.bindings.apply({ 'edit.undo': ['Alt+u'] }),
  );
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as W).__solid);
  await page.keyboard.press('Control+z');
  expect(await log(page)).toEqual([]);
  await page.keyboard.press('Alt+u');
  expect((await log(page)).map((e) => e.id)).toEqual(['edit.undo']);
});

test('T-AC5 dialog pauses keys, Esc closes', async ({ page }) => {
  await page.keyboard.press('k');
  await page.keyboard.press('m');
  await expect(page.getByTestId('dialog-shortcuts')).toBeVisible();
  await page.keyboard.press('Control+z');
  expect((await log(page)).filter((e) => e.id === 'edit.undo')).toHaveLength(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dialog-shortcuts')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  expect((await log(page)).filter((e) => e.id === 'edit.undo')).toHaveLength(1);
});

test('T-AC7 u t toggles units and g s toggles snap', async ({ page }) => {
  const before = await settings(page);
  await page.keyboard.press('u');
  await page.keyboard.press('t');
  const after = await settings(page);
  expect(after.units).not.toBe(before.units);
  await expect(page.getByTestId('status-units')).toContainText(after.units);
  await page.keyboard.press('g');
  await page.keyboard.press('s');
  expect((await settings(page)).snap).toBe(!before.snap);
});
