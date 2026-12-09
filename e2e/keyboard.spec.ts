import { expect, test, type Page } from '@playwright/test';

// The hook is installed by src/testing/hook.ts; the e2e project does not see the app's types.
interface Hook {
  log(): { id: string; source: string; ran: boolean }[];
  state(): { dialog: string | null; project: { settings: { units: string; snap: boolean } } };
  bindings: {
    apply(o: Record<string, string[]>): { ok: boolean };
    resetAll(): { ok: boolean };
    all(): { command: string; keys: string; context: string }[];
  };
}
type HookWindow = Window & { __solid: Hook };

const hook = <T>(page: Page, fn: (h: Hook) => T, arg?: unknown) =>
  page.evaluate(
    ([src, a]) =>
      new Function('h', 'a', `return (${src})(h, a)`)((window as unknown as HookWindow).__solid, a),
    [fn.toString(), arg] as const,
  );

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid);
});

test('AC1: Ctrl+Z and the Undo button each log one edit.undo run, with their source', async ({
  page,
}) => {
  await page.keyboard.press('Control+z');
  await page.getByRole('button', { name: 'Undo' }).click({ force: true }); // aria-disabled: still clickable
  const runs = await hook(page, (h) => h.log().filter((e) => e.id === 'edit.undo'));
  expect((runs as { source: string }[]).map((r) => r.source)).toEqual(['keyboard', 'toolbar']);
  await expect(page.getByTestId('status-message')).toHaveText('Undo is not available now');
});

test('AC1: the Undo tooltip shows the shortcut', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveAttribute(
    'title',
    'Undo (Ctrl+z)',
  );
});

test('AC2: a combo shows the panel with candidates, Backspace removes a key, Esc hides it', async ({
  page,
}) => {
  await hook(page, (h) =>
    h.bindings.apply({ 'view.home': ['k x y'], 'view.zoomExtents': ['k x z'] }),
  );
  const panel = page.getByTestId('combo-panel');
  await expect(panel).toHaveAttribute('data-active', 'false');
  await page.keyboard.press('k');
  await expect(page.getByTestId('combo-typed')).toHaveText('k');
  const names = page.getByTestId('combo-candidate');
  await expect(names).toHaveCount(3); // k m, k x y, k x z
  await expect(names.filter({ hasText: 'Home view' })).toContainText('k x y');
  await expect(names.filter({ hasText: 'Zoom to extents' })).toContainText('k x z');
  await expect(names.filter({ hasText: 'Keyboard shortcuts' })).toContainText('k m');
  await page.keyboard.press('x');
  await expect(page.getByTestId('combo-typed')).toHaveText('k x');
  await expect(names).toHaveCount(2);
  await page.keyboard.press('Backspace');
  await expect(page.getByTestId('combo-typed')).toHaveText('k');
  await expect(names).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveAttribute('data-active', 'false');
  await expect(panel).toHaveAttribute('data-active', 'false');
  const runs = await hook(page, (h) => h.log().filter((e) => e.source === 'keyboard'));
  expect(runs).toEqual([]);
});

test('AC2: a complete match shows "Enter → name" and Enter runs it', async ({ page }) => {
  await hook(page, (h) =>
    h.bindings.apply({ 'view.home': ['k x'], 'view.zoomExtents': ['k x y'] }),
  );
  await page.keyboard.press('k');
  await page.keyboard.press('x');
  await expect(page.getByTestId('combo-complete')).toHaveText('Enter → Home view');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('combo-panel')).toHaveAttribute('data-active', 'false');
  expect(await hook(page, (h) => h.log().map((e) => [e.id, e.source, e.ran]))).toEqual([
    ['view.home', 'keyboard', true],
  ]);
});

test('AC3: typing in a text field runs nothing and starts no combo; Esc leaves the field', async ({
  page,
}) => {
  const input = page.getByTestId('inspector-input');
  await input.click();
  await page.keyboard.type('utgsk');
  await expect(input).toHaveValue('utgsk');
  await expect(page.getByTestId('combo-panel')).toHaveAttribute('data-active', 'false');
  expect(await hook(page, (h) => h.log().length)).toBe(0);
  await expect(page.getByTestId('status-units')).toHaveText('IP');
  await page.keyboard.press('Escape');
  await expect(input).not.toBeFocused();
  await page.keyboard.press('Control+z');
  expect(await hook(page, (h) => h.log().map((e) => e.id))).toEqual(['edit.undo']);
});

test('AC4: bindings.apply survives a reload; the new key works and the old one does not', async ({
  page,
}) => {
  await hook(page, (h) => h.bindings.apply({ 'edit.undo': ['Alt+u'] }));
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid);
  await page.keyboard.press('Control+z');
  expect(await hook(page, (h) => h.log().length)).toBe(0);
  await page.keyboard.press('Alt+u');
  expect(await hook(page, (h) => h.log().map((e) => [e.id, e.source]))).toEqual([
    ['edit.undo', 'keyboard'],
  ]);
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveAttribute('title', 'Undo (Alt+u)');
});

test('AC5: a dialog pauses the keyboard, Esc closes it, and keys work again', async ({ page }) => {
  await page.keyboard.press('k');
  await page.keyboard.press('m');
  await expect(page.getByTestId('dialog-shortcuts')).toBeVisible();
  expect(await hook(page, (h) => h.state().dialog)).toBe('shortcuts');
  await expect(page.getByTestId('combo-panel')).toHaveAttribute('data-active', 'false');
  await page.keyboard.press('Control+z');
  expect(
    (await hook(page, (h) => h.log().filter((e) => e.id === 'edit.undo'))) as unknown[],
  ).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dialog-shortcuts')).toHaveCount(0);
  expect(await hook(page, (h) => h.state().dialog)).toBeNull();
  await page.keyboard.press('Control+z');
  expect(
    ((await hook(page, (h) => h.log().filter((e) => e.id === 'edit.undo'))) as unknown[]).length,
  ).toBe(1);
});

test('AC7: "u t" and "g s" switch the units and snap shown in the status bar', async ({ page }) => {
  await expect(page.getByTestId('status-units')).toHaveText('IP');
  await expect(page.getByTestId('status-snap')).toHaveText('Snap on');
  await page.keyboard.press('u');
  await page.keyboard.press('t');
  await expect(page.getByTestId('status-units')).toHaveText('SI');
  await page.keyboard.press('g');
  await page.keyboard.press('s');
  await expect(page.getByTestId('status-snap')).toHaveText('Snap off');
  await expect(page.getByTestId('status-last')).toContainText('Toggle snap: ran (keyboard)');
  const runs = await hook(page, (h) => h.log().map((e) => [e.id, e.source, e.ran]));
  expect(runs).toEqual([
    ['units.toggle', 'keyboard', true],
    ['grid.toggleSnap', 'keyboard', true],
  ]);
});

test('a corrupt saved keymap is reported, and the default shortcuts still work', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('solid.keymap.v1', '{not json'));
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid);
  const notices = await page.evaluate(
    () => (window as unknown as { __solidNotices?: string[] }).__solidNotices ?? [],
  );
  expect(notices.some((n) => n.includes('Saved shortcuts were not loaded'))).toBe(true);
  await page.keyboard.press('Control+z');
  const runs = await hook(page, (h) => h.log().filter((e) => e.id === 'edit.undo'));
  expect((runs as unknown[]).length).toBe(1);
});
