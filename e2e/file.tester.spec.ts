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

test('Open with unsaved changes opens without asking; extra keys ignored; -30 becomes 330', async ({
  page,
}) => {
  let dialogs = 0;
  page.on('dialog', (d) => {
    dialogs++;
    void d.dismiss();
  });
  await hook(page, 'run', 'units.toggle');
  const [chooser] = await Promise.all([nextChooser(page), page.keyboard.press('Control+o')]);
  await chooser.setFiles({
    name: 'x.json',
    mimeType: 'application/json',
    buffer: Buffer.from(file({ northAngle: -30, surfaces: [1], partners: [2] })),
  });
  await expect.poll(async () => (await project(page)).model.rooms.length).toBe(1);
  expect((await project(page)).model.northAngle).toBe(330);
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
