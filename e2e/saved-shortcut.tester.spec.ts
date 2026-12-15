import { expect, test, type Page } from '@playwright/test';
import { runCommand } from './helpers/canvas';

// T30 round 1 tester checks (Q19/D46): the Phase 1 record, Apply, reload, fresh profile.
const KEY = 'solid.keymap.v1';
const RECORD = JSON.stringify({
  format: 'keymap',
  version: 1,
  overrides: { 'selection.clear': ['Escape', 'Alt+u'] },
});
type W = Window & {
  __solidNotices: string[];
  __solid: { log(): { id: string; ran: boolean }[]; viewport(): unknown };
};
const notices = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as W).__solidNotices.filter((n) => n.includes('Shortcuts:')),
  );
const ran = (page: Page, id: string) =>
  page.evaluate(
    (i) => (window as unknown as W).__solid.log().filter((e) => e.ran && e.id === i).length,
    id,
  );
async function ready(page: Page): Promise<void> {
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as W).__solid?.viewport());
}
async function selectRoom(page: Page): Promise<void> {
  await runCommand(page, 'room.drawBox', { x: 0, y: 0, width: 4, depth: 3, base: 0, height: 3 });
  await runCommand(page, 'selection.selectAll');
}

test('Phase 1 record: Escape clears, one message, 0 conflicts, Save on; Save then reload: no message', async ({
  page,
}) => {
  await page.addInitScript(
    ([k, r]) => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem(k!, r!);
      }
    },
    [KEY, RECORD],
  );
  await page.goto('/');
  await ready(page);
  expect(await notices(page)).toHaveLength(1);
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe(RECORD);
  await selectRoom(page);
  await page.keyboard.press('Escape');
  expect(await ran(page, 'selection.clear')).toBe(1);
  expect(await ran(page, 'selection.stepUp')).toBe(0);
  await page.keyboard.press('k');
  await page.keyboard.press('m');
  await expect(page.getByTestId('conflict-summary')).toHaveAttribute('data-count', '0');
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeEnabled();
  await save.click();
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), KEY))!);
  expect(saved.overrides['selection.stepUp']).toEqual([]);
  expect(saved.overrides['selection.clear']).toEqual(['Escape', 'Alt+u']);
  await page.reload();
  await ready(page);
  expect(await notices(page)).toEqual([]);
  await selectRoom(page);
  await page.keyboard.press('Escape');
  expect(await ran(page, 'selection.clear')).toBe(1);
  expect(await ran(page, 'selection.stepUp')).toBe(0);
});

test('fresh profile: Escape runs selection.stepUp, no message, nothing written', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await ready(page);
  expect(await notices(page)).toEqual([]);
  await selectRoom(page);
  await page.keyboard.press('Escape');
  expect(await ran(page, 'selection.stepUp')).toBe(1);
  expect(await ran(page, 'selection.clear')).toBe(0);
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
});
