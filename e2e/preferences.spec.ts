import { expect, test, type Page } from '@playwright/test';

// The hook is installed by src/testing/hook.ts; the e2e project does not see the app's types.
interface Vec {
  x: number;
  y: number;
  z: number;
}
interface Settings {
  units: string;
  gridSize: number;
  snap: boolean;
}
interface Prefs extends Settings {
  gestures: Record<string, string[]>;
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): { project: { settings: Settings }; prefs: Prefs; dialog: string | null };
  camera(): { position: Vec; target: Vec };
  viewport(): { gridSize: number | null; cursor?: { x: number; y: number } | null } | null;
}
type HookWindow = Window & { __solid: Hook };

const state = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as HookWindow).__solid.state();
    return { settings: s.project.settings, prefs: s.prefs, dialog: s.dialog };
  });
const camera = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.camera());
const viewport = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.viewport());
const dir = (c: { position: Vec; target: Vec }) => {
  const v = {
    x: c.target.x - c.position.x,
    y: c.target.y - c.position.y,
    z: c.target.z - c.position.z,
  };
  const l = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / l, y: v.y / l, z: v.z / l };
};

async function openPrefs(page: Page) {
  await page.keyboard.press('o');
  await page.keyboard.press('p');
  await expect(page.getByTestId('preferences-dialog')).toBeVisible();
}

async function start(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('viewport')).toBeVisible();
}

/** A real mouse press in a capture area, with held modifier keys. */
async function capture(
  page: Page,
  gesture: string,
  button: 'left' | 'middle' | 'right',
  modifiers: string[] = [],
) {
  const area = page.getByTestId(`capture-${gesture}`);
  await area.scrollIntoViewIfNeeded();
  const box = await area.boundingBox();
  if (!box) throw new Error('no capture area');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (const m of modifiers) await page.keyboard.down(m);
  await page.mouse.down({ button });
  await page.mouse.up({ button });
  for (const m of modifiers.slice().reverse()) await page.keyboard.up(m);
}

async function dragCanvas(page: Page, button: 'left' | 'middle' | 'right', modifiers: string[]) {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('no viewport');
  const x = box.x + box.width / 2 - 100;
  const y = box.y + box.height / 2 + 100;
  await page.mouse.move(x, y);
  for (const m of modifiers) await page.keyboard.down(m);
  await page.mouse.down({ button });
  await page.mouse.move(x + 60, y + 20, { steps: 5 });
  await page.mouse.move(x + 120, y + 40, { steps: 5 });
  await page.mouse.up({ button });
  for (const m of modifiers.slice().reverse()) await page.keyboard.up(m);
}

let lastCursor = '';
async function cursorAt(page: Page, dx: number, dy: number) {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('no viewport');
  await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy);
  // The pointer event reaches the page a moment later: wait for a new ground point.
  await expect
    .poll(async () => {
      const c = (await viewport(page))?.cursor;
      return c ? JSON.stringify(c) : '';
    })
    .not.toBe(lastCursor);
  const c = (await viewport(page))?.cursor;
  if (!c) throw new Error('the pointer is not over the ground');
  lastCursor = JSON.stringify(c);
  return c;
}

const onGrid = (v: number, step: number) => Math.abs(v / step - Math.round(v / step)) < 1e-6;

test('o p opens the dialog, Esc and Cancel close it', async ({ page }) => {
  await start(page);
  await openPrefs(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('preferences-dialog')).toHaveCount(0);
  await openPrefs(page);
  await page.getByRole('button', { name: 'Cancel' }).click();
  expect((await state(page)).dialog).toBeNull();
});

test('a new grid size changes the grid and the snap step, and snap off allows off-grid values (R4.1, R6.3, A13)', async ({
  page,
}) => {
  await start(page);
  await openPrefs(page);
  lastCursor = '';
  await page.getByLabel('Units').selectOption('SI');
  await page.getByLabel('Grid size').fill('0.5');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('preferences-dialog')).toHaveCount(0);

  const s = await state(page);
  expect(s.settings).toEqual({ units: 'SI', gridSize: 0.5, snap: true });
  await expect.poll(async () => (await viewport(page))?.gridSize).toBe(0.5);

  for (const [dx, dy] of [
    [37, 23],
    [-81, 55],
    [140, -9],
  ] as const) {
    const c = await cursorAt(page, dx, dy);
    expect(onGrid(c.x, 0.5) && onGrid(c.y, 0.5), `snapped ${JSON.stringify(c)}`).toBe(true);
  }

  // Snap off: the cursor keeps the raw ground point.
  await openPrefs(page);
  await page.getByLabel('Snap to the grid').uncheck();
  await page.getByRole('button', { name: 'Save' }).click();
  expect((await state(page)).settings.snap).toBe(false);
  const raw = [
    await cursorAt(page, 37, 23),
    await cursorAt(page, -81, 55),
    await cursorAt(page, 140, -9),
  ];
  expect(raw.some((c) => !onGrid(c.x, 0.5) || !onGrid(c.y, 0.5))).toBe(true);

  // A reload starts a new project with the new defaults.
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  const after = await state(page);
  expect(after.settings).toEqual({ units: 'SI', gridSize: 0.5, snap: false });
  expect(after.prefs).toMatchObject({ units: 'SI', gridSize: 0.5, snap: false });
  await expect.poll(async () => (await viewport(page))?.gridSize).toBe(0.5);
});

test('an invalid grid size is refused and Save stays disabled', async ({ page }) => {
  await start(page);
  await openPrefs(page);
  for (const text of ['', 'wide', '0', '-1']) {
    await page.getByLabel('Grid size').fill(text);
    await expect(page.getByTestId('grid-error')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  }
  await page.getByLabel('Grid size').fill("2'");
  await expect(page.getByTestId('grid-error')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
});

test('Cancel after edits leaves state.prefs and project.settings unchanged', async ({ page }) => {
  await start(page);
  const before = await state(page);
  await openPrefs(page);
  await page.getByLabel('Units').selectOption('SI');
  await page.getByLabel('Grid size').fill('3');
  await page.getByLabel('Snap to the grid').uncheck();
  await capture(page, 'orbit', 'right', ['Alt']);
  await page.getByRole('button', { name: 'Cancel' }).click();
  const after = await state(page);
  expect(after.settings).toEqual(before.settings);
  expect(after.prefs).toEqual(before.prefs);
  expect(after.dialog).toBeNull();
});

test('rebind Orbit to Alt+right, Save, reload: Alt+right-drag orbits and Shift+middle no longer does (R4.4, A10)', async ({
  page,
}) => {
  await start(page);
  await openPrefs(page);
  await capture(page, 'orbit', 'right', ['Alt']);
  await expect(page.getByTestId('chip-orbit')).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove Shift+Middle from Orbit' }).click();
  await expect(page.getByTestId('chip-orbit')).toHaveText(['Alt+Right×']);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('preferences-dialog')).toHaveCount(0);
  expect((await state(page)).prefs.gestures).toEqual({ orbit: ['Alt+Right'] });

  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  expect((await state(page)).prefs.gestures).toEqual({ orbit: ['Alt+Right'] });

  const home = dir(await camera(page));
  await dragCanvas(page, 'middle', ['Shift']);
  const afterOld = dir(await camera(page));
  expect(Math.hypot(afterOld.x - home.x, afterOld.y - home.y, afterOld.z - home.z)).toBeLessThan(
    1e-6,
  );

  await dragCanvas(page, 'right', ['Alt']);
  await expect
    .poll(async () => {
      const d = dir(await camera(page));
      return Math.hypot(d.x - home.x, d.y - home.y, d.z - home.z);
    })
    .toBeGreaterThan(0.05);
});

test('a plain left or plain right click is refused and adds no chip (A10)', async ({ page }) => {
  await start(page);
  await openPrefs(page);
  await expect(page.getByTestId('chip-zoom')).toHaveCount(1);
  await capture(page, 'zoom', 'left');
  await expect(page.getByTestId('refusal-zoom')).toContainText('reserved');
  await capture(page, 'zoom', 'right');
  await expect(page.getByTestId('refusal-zoom')).toContainText('Right');
  await expect(page.getByTestId('chip-zoom')).toHaveCount(1);
  await expect(page.getByTestId('chip-pan')).toHaveCount(1);
  await expect(page.getByTestId('chip-orbit')).toHaveCount(1);
  // A refusal does not block a valid chord afterwards.
  await capture(page, 'zoom', 'right', ['Control']);
  await expect(page.getByTestId('chip-zoom')).toHaveCount(2);
  await expect(page.getByTestId('refusal-zoom')).toHaveCount(0);
});

test("Shift+middle for Pan conflicts with Orbit's default on both rows and disables Save; removing a chip enables it (R4.4)", async ({
  page,
}) => {
  await start(page);
  await openPrefs(page);
  await capture(page, 'pan', 'middle', ['Shift']);
  await expect(page.getByTestId('conflict-pan')).toBeVisible();
  await expect(page.getByTestId('conflict-orbit')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  await page.getByRole('button', { name: 'Remove Shift+Middle from Pan' }).click();
  await expect(page.getByTestId('conflict-pan')).toHaveCount(0);
  await expect(page.getByTestId('conflict-orbit')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
});

test('the middle-button press in the capture area does not scroll or open a menu', async ({
  page,
}) => {
  await start(page);
  await openPrefs(page);
  await capture(page, 'zoom', 'right', ['Alt']);
  await expect(page.getByTestId('chip-zoom')).toHaveText(['Ctrl+Middle×', 'Alt+Right×']);
  await expect(page.getByTestId('preferences-dialog')).toBeVisible();
});
