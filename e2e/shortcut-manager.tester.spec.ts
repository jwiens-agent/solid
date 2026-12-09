import { expect, test, type Page } from '@playwright/test';

// Tester cases for T16 (card t_d58c789d), independent of the developer's spec.
type HookWindow = Window & {
  __solid: {
    run(id: string, args?: unknown): { ran: boolean; reason?: string; message?: string };
    log(): { id: string; ran: boolean }[];
    state(): { dialog: string | null };
    bindings: { all(): { command: string; keys: string; context: string }[] };
  };
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid);
});

async function openManager(page: Page) {
  await page.keyboard.press('k');
  await page.keyboard.press('m');
  await expect(page.getByTestId('shortcut-manager')).toBeVisible();
}

test('keymap.apply refuses bad keys and leaves bindings unchanged', async ({ page }) => {
  const r = await page.evaluate(() => {
    const h = (window as unknown as HookWindow).__solid;
    const before = JSON.stringify(h.bindings.all());
    const res = h.run('keymap.apply', { overrides: { 'edit.undo': ['Ctrl+??'] } });
    return { res: JSON.stringify(res), same: before === JSON.stringify(h.bindings.all()) };
  });
  expect(r.res).toContain('bad-args');
  expect(r.res).toContain('edit.undo');
  expect(r.same).toBe(true);
});

test('search by name filters the list', async ({ page }) => {
  await openManager(page);
  await page
    .getByRole('searchbox')
    .or(page.getByPlaceholder(/search/i))
    .first()
    .fill('undo');
  await expect(page.locator('[data-testid="command-row"][data-command="edit.undo"]')).toBeVisible();
  await expect(page.locator('[data-testid="command-row"][data-command="view.home"]')).toHaveCount(
    0,
  );
});

test('no pan/orbit/zoom rows; every chip has a context tag; gesture note present', async ({
  page,
}) => {
  await openManager(page);
  const ids = await page
    .locator('[data-testid="command-row"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-command') ?? ''));
  expect(ids.length).toBeGreaterThan(5);
  expect(ids.filter((i) => /^(pan|orbit|zoom)\b|\.(pan|orbit|zoom)$/i.test(i))).toEqual([]);
  const chips = page.locator('[data-testid="chip"]');
  const n = await chips.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    expect(
      ((await chips.nth(i).locator('[data-testid="context-tag"]').textContent()) ?? '').trim(),
    ).not.toBe('');
  }
  await expect(page.getByTestId('gesture-note')).toContainText(/Preferences/);
});

test('Esc closes manager without saving; keys paused while open', async ({ page }) => {
  await openManager(page);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('shortcut-manager')).toHaveCount(0);
  const s = await page.evaluate(() => {
    const h = (window as unknown as HookWindow).__solid;
    return {
      ran: h.log().filter((e) => e.id === 'edit.undo' && e.ran).length,
      saved: localStorage.getItem('solid.keymap.v1'),
    };
  });
  expect(s.ran).toBe(0);
  expect(s.saved).toBeNull();
});
