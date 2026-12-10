import { expect, test, type FileChooser, type Page } from '@playwright/test';

// T17 tester e2e: cases the developer's spec does not cover.
type Hook = {
  run(id: string, args?: unknown): { ran: boolean };
  state(): { project: { model: { rooms: { id: string }[]; northAngle: number } }; prefs: unknown };
};
const hook = (p: Page, fn: string, ...a: unknown[]) =>
  p.evaluate(
    ([f, args]) => {
      const h = (window as unknown as { __solid: Record<string, (...x: unknown[]) => unknown> })
        .__solid;
      return h[f as string](...(args as unknown[]));
    },
    [fn, a] as const,
  );
const project = (p: Page) =>
  p.evaluate(() => (window as unknown as { __solid: Hook }).__solid.state().project);
const file = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    format: 'solid-project',
    schemaVersion: 1,
    units: 'SI',
    gridSize: 0.5,
    snap: false,
    northAngle: 0,
    site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
    rooms: [
      { id: 'A', name: 'A', x: 0, y: 0, width: 4, depth: 3, base: 0, height: 3, typeOverrides: {} },
    ],
    ...over,
  });

// Playwright turns file-chooser interception on asynchronously when the first listener is added.
// A waitForEvent registered just before Ctrl+O can lose the chooser, so a listener is added before
// the page loads and the choosers are queued here.
const choosers = new WeakMap<Page, Promise<FileChooser>[]>();
function nextChooser(page: Page): Promise<FileChooser> {
  const queue = choosers.get(page);
  const next = queue?.shift();
  if (!next) throw new Error('no chooser listener');
  return next;
}
test.beforeEach(async ({ page }) => {
  const queue: Promise<FileChooser>[] = [];
  choosers.set(page, queue);
  const arm = () => queue.push(new Promise((res) => page.once('filechooser', res)));
  arm();
  page.on('filechooser', arm);
  await page.goto('/');
  await page.waitForFunction(() => '__solid' in window);
});

test('cancelling the file chooser changes nothing and shows no error', async ({ page }) => {
  await hook(page, 'run', 'file.open', { text: file() });
  const before = await project(page);
  const [chooser] = await Promise.all([nextChooser(page), page.keyboard.press('Control+o')]);
  await chooser.setFiles([]);
  await page.waitForTimeout(300);
  expect(await project(page)).toEqual(before);
  await expect(page.getByTestId('status-message')).not.toContainText('Could not open');
});

const QUESTION = 'Discard the changes to the current project?';
const chosen = (over: Record<string, unknown> = {}) => ({
  name: 'x.json',
  mimeType: 'application/json',
  buffer: Buffer.from(file(over)),
});

test('T25 AC3: Open with unsaved changes asks once; Accept opens; extra keys ignored; -30 becomes 330', async ({
  page,
}) => {
  const seen: string[] = [];
  page.on('dialog', (d) => {
    seen.push(d.message());
    void d.accept();
  });
  await hook(page, 'run', 'units.toggle');
  const [chooser] = await Promise.all([nextChooser(page), page.keyboard.press('Control+o')]);
  await chooser.setFiles(chosen({ northAngle: -30, surfaces: [1], partners: [2] }));
  await expect.poll(async () => (await project(page)).model.rooms.length).toBe(1);
  expect((await project(page)).model.northAngle).toBe(330);
  expect(seen).toEqual([QUESTION]);
  await expect(page.getByTestId('status-message')).toContainText('Opened project');
});

// Ground-to-pixel helpers copied from e2e/file.spec.ts (a spec file cannot be imported).
const STEP = 0.3048;
type Probe = {
  camera(): { animating: boolean };
  viewport(): { cursor?: { x: number; y: number } | null } | null;
};
const probe = <T>(page: Page, fn: (h: Probe) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
async function groundAt(page: Page, x: number, y: number) {
  await page.mouse.move(x, y);
  // Return the value the poll accepted. The cursor is null when the tracker was cleared
  // (pointerleave or an out-of-canvas event) or when the ray misses the ground, so on null
  // move the pointer again: the poll heals instead of timing out on a cleared tracker.
  let cursor: { x: number; y: number } | null = null;
  await expect
    .poll(
      async () => {
        cursor = await probe(page, (h) => h.viewport()?.cursor ?? null);
        if (!cursor) await page.mouse.move(x, y);
        return cursor;
      },
      { timeout: 10_000 },
    )
    .not.toBeNull();
  return cursor!;
}
/** Draws one room with the draw-box tool: b, two clicks, the height typed, Enter. */
async function drawRoom(page: Page) {
  await expect.poll(() => probe(page, (h) => h.viewport()?.cursor !== undefined)).toBe(true);
  await hook(page, 'run', 'view.home');
  await hook(page, 'run', 'view.top');
  await expect
    .poll(() => probe(page, (h) => h.camera().animating), { timeout: 20_000 })
    .toBe(false);
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('no canvas');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const R = Math.min(box.width, box.height) / 3;
  const g0 = await groundAt(page, cx - R, cy - R);
  const gx = await groundAt(page, cx + R, cy - R);
  const gy = await groundAt(page, cx - R, cy + R);
  const m = [
    [(gx.x - g0.x) / (2 * R), (gy.x - g0.x) / (2 * R)],
    [(gx.y - g0.y) / (2 * R), (gy.y - g0.y) / (2 * R)],
  ] as const;
  const det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  const at = (x: number, y: number) => {
    const dx = x - g0.x;
    const dy = y - g0.y;
    return {
      x: cx - R + (m[1][1] * dx - m[0][1] * dy) / det,
      y: cy - R + (-m[1][0] * dx + m[0][0] * dy) / det,
    };
  };
  const gc = {
    x: Math.round((g0.x + gx.x + gy.x) / 3 / STEP) * STEP,
    y: Math.round((g0.y + gx.y + gy.y) / 3 / STEP) * STEP,
  };
  await page.keyboard.press('b');
  for (const q of [at(gc.x - 4 * STEP, gc.y - 4 * STEP), at(gc.x + 4 * STEP, gc.y + 4 * STEP)]) {
    await page.mouse.move(q.x, q.y);
    await page.mouse.down();
    await page.mouse.up();
  }
  await expect(page.getByTestId('height-input')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('height-prompt')).toHaveCount(0);
}
const undoButton = (p: Page) => p.locator('[data-command="edit.undo"]');

test('T25 AC3: dismissing the question keeps the project and the history, and says nothing', async ({
  page,
}) => {
  const seen: string[] = [];
  page.on('dialog', (d) => {
    seen.push(d.message());
    void d.dismiss();
  });
  // An undoable edit made with real input: a drawn room.
  await drawRoom(page);
  const before = await project(page);
  expect(before.model.rooms).toHaveLength(1);
  await expect(undoButton(page)).toHaveAttribute('data-unavailable', 'false');
  const [chooser] = await Promise.all([nextChooser(page), page.keyboard.press('Control+o')]);
  await chooser.setFiles(chosen({ northAngle: -30 }));
  await expect.poll(() => seen.length).toBe(1);
  await page.waitForTimeout(300);
  expect(seen).toEqual([QUESTION]);
  expect(await project(page)).toEqual(before);
  expect((await project(page)).model.rooms).toHaveLength(1);
  await expect(undoButton(page)).toHaveAttribute('data-unavailable', 'false');
  await expect(page.getByTestId('status-message')).not.toContainText('Opened project');
  // The history survived: Ctrl+Z removes the drawn room.
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await project(page)).model.rooms.length).toBe(0);
});

test('T25 AC4: Open on a saved or new project shows no dialog', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', (d) => {
    dialogs++;
    void d.dismiss();
  });
  // A new project: nothing changed.
  const [c1] = await Promise.all([nextChooser(page), page.keyboard.press('Control+o')]);
  await c1.setFiles(chosen());
  await expect.poll(async () => (await project(page)).model.rooms.length).toBe(1);
  // Just opened, so saved.
  const [c2] = await Promise.all([nextChooser(page), page.keyboard.press('Control+o')]);
  await c2.setFiles(chosen({ northAngle: 90 }));
  await expect.poll(async () => (await project(page)).model.northAngle).toBe(90);
  // Changed and then saved.
  await hook(page, 'run', 'units.toggle');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  await dl.path();
  const [c3] = await Promise.all([nextChooser(page), page.keyboard.press('Control+o')]);
  await c3.setFiles(chosen({ northAngle: 45 }));
  await expect.poll(async () => (await project(page)).model.northAngle).toBe(45);
  expect(dialogs).toBe(0);
});

test('T25: a bad file or a cancelled chooser asks nothing, even with unsaved changes', async ({
  page,
}) => {
  let dialogs = 0;
  page.on('dialog', (d) => {
    dialogs++;
    void d.dismiss();
  });
  await hook(page, 'run', 'units.toggle');
  const [c1] = await Promise.all([nextChooser(page), page.keyboard.press('Control+o')]);
  await c1.setFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('nope'),
  });
  await expect(page.getByTestId('status-message')).toContainText('Could not open the file');
  const [c2] = await Promise.all([nextChooser(page), page.keyboard.press('Control+o')]);
  await c2.setFiles([]);
  await page.waitForTimeout(300);
  expect(dialogs).toBe(0);
});

test('beforeunload is cancelled with unsaved changes and not after Save', async ({ page }) => {
  const probe = () =>
    page.evaluate(() => {
      const e = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    });
  expect(await probe()).toBe(false);
  await hook(page, 'run', 'units.toggle');
  expect(await probe()).toBe(true);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  await dl.path();
  expect(await probe()).toBe(false);
});
