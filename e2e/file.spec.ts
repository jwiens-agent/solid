import { expect, test, type FileChooser, type Page } from '@playwright/test';

// T17: Save, Open and New with real key presses and the real file chooser and download.
// The rooms are made through `file.open { text }` (the draw tool is T11); the saving and opening
// under test use Ctrl+S, Ctrl+O, the download and the chooser.

interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): {
    project: {
      model: { rooms: unknown[]; northAngle: number; site: Record<string, unknown> };
      settings: { units: string; gridSize: number; snap: boolean };
    };
    prefs: { units: string; gridSize: number; snap: boolean };
    selection: unknown[];
  };
}
type HookWindow = Window & { __solid: Hook };

const project = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.state().project);
const prefs = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.state().prefs);
const runCommand = (page: Page, id: string, args?: unknown) =>
  page.evaluate(([i, a]) => (window as unknown as HookWindow).__solid.run(i as string, a), [
    id,
    args,
  ] as const);
const message = (page: Page) => page.getByTestId('status-message');

const room = (
  id: string,
  x: number,
  y: number,
  base: number,
  typeOverrides: Record<string, string> = {},
) => ({ id, name: id, x, y, width: 4, depth: 3, base, height: 3, typeOverrides });

const EMPTY_SITE = { name: null, latitude: null, longitude: null, timeZone: null, elevation: null };
const DENVER = {
  name: 'Denver',
  latitude: 39.75,
  longitude: -104.87,
  timeZone: -7,
  elevation: 1610.26,
};

function fileText(over: Record<string, unknown> = {}): string {
  return JSON.stringify({
    format: 'solid-project',
    schemaVersion: 1,
    units: 'IP',
    gridSize: 0.3048,
    snap: true,
    northAngle: 0,
    site: EMPTY_SITE,
    rooms: [],
    ...over,
  });
}

/** Ctrl+S: the download is saved under the test's output folder and its path returned. */
async function save(page: Page, path: string): Promise<string> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.keyboard.press('Control+s'),
  ]);
  expect(download.suggestedFilename()).toBe('project.solid.json');
  await download.saveAs(path);
  return path;
}

// Playwright turns file-chooser interception on asynchronously when the first listener is added,
// so a waitForEvent registered just before Ctrl+O can miss the chooser. A listener is added before
// the page loads and the choosers are queued here.
const choosers = new WeakMap<Page, Promise<FileChooser>[]>();
function nextChooser(page: Page): Promise<FileChooser> {
  const next = choosers.get(page)?.shift();
  if (!next) throw new Error('no chooser listener');
  return next;
}

/** Ctrl+O, then the file chooser gets `file`. */
async function openThroughChooser(
  page: Page,
  file: string | { name: string; mimeType: string; buffer: Buffer },
): Promise<void> {
  const [chooser] = await Promise.all([nextChooser(page), page.keyboard.press('Control+o')]);
  await chooser.setFiles(file);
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

test('AC2: three rooms (one stacked, one override): Save, reload, Open gives the same project, and no undo', async ({
  page,
}, testInfo) => {
  const rooms = [
    room('A', 0, 0, 0, { east: 'externalWall' }),
    room('B', 4, 0, 0),
    room('C', 0, 0, 3), // stacked on A
  ];
  expect(await runCommand(page, 'file.open', { text: fileText({ rooms }) })).toEqual({
    ran: true,
  });
  const saved = await project(page);
  expect(saved.model.rooms).toHaveLength(3);

  const path = await save(page, testInfo.outputPath('three.solid.json'));
  await page.reload();
  await page.waitForFunction(() => '__solid' in window);
  expect((await project(page)).model.rooms).toHaveLength(0);

  await openThroughChooser(page, path);
  await expect.poll(async () => (await project(page)).model.rooms.length).toBe(3);
  expect(await project(page)).toEqual(saved);

  // Undo is unavailable: the toolbar says so and Ctrl+Z changes nothing.
  await expect(page.locator('[data-command="edit.undo"]')).toHaveAttribute(
    'data-unavailable',
    /.*/,
  );
  await page.keyboard.press('Control+z');
  expect(await project(page)).toEqual(saved);
});

test('AC3: an invalid file leaves the project unchanged and shows the error', async ({ page }) => {
  const rooms = [room('A', 0, 0, 0), room('B', 4, 0, 0)];
  await runCommand(page, 'file.open', { text: fileText({ rooms }) });
  const before = await project(page);

  await openThroughChooser(page, {
    name: 'bad.solid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{ this is not json'),
  });
  await expect(message(page)).toContainText('Could not open the file: The file is not valid JSON');
  expect(await project(page)).toEqual(before);

  await openThroughChooser(page, {
    name: 'newer.solid.json',
    mimeType: 'application/json',
    buffer: Buffer.from(fileText({ schemaVersion: 2 })),
  });
  await expect(message(page)).toContainText('made by a newer version of solid');
  expect(await project(page)).toEqual(before);

  await openThroughChooser(page, {
    name: 'dup.solid.json',
    mimeType: 'application/json',
    buffer: Buffer.from(fileText({ rooms: [room('A', 0, 0, 0), room('A', 4, 0, 0)] })),
  });
  await expect(message(page)).toContainText('duplicate id');
  expect(await project(page)).toEqual(before);
});

test('AC4: Ctrl+S and Ctrl+O are consumed, so the browser shows no save or open dialog of its own', async ({
  page,
}) => {
  await page.evaluate(() => {
    const w = window as unknown as { __keys: KeyboardEvent[] };
    w.__keys = [];
    document.addEventListener('keydown', (e) => w.__keys.push(e));
  });
  await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  await Promise.all([nextChooser(page), page.keyboard.press('Control+o')]);
  const prevented = await page.evaluate(() =>
    (window as unknown as { __keys: KeyboardEvent[] }).__keys
      .filter((e) => e.ctrlKey && (e.code === 'KeyS' || e.code === 'KeyO'))
      .map((e) => [e.code, e.defaultPrevented]),
  );
  expect(prevented).toEqual([
    ['KeyS', true],
    ['KeyO', true],
  ]);
});

test('AC5: opening a file keeps its own settings and the prefs; Alt+N starts from the prefs', async ({
  page,
}, testInfo) => {
  expect(await prefs(page)).toMatchObject({ units: 'IP', gridSize: 0.3048, snap: true });
  const path = testInfo.outputPath('si.solid.json');
  await import('node:fs').then((fs) =>
    fs.writeFileSync(
      path,
      fileText({ units: 'SI', gridSize: 0.5, snap: false, rooms: [room('A', 0, 0, 0)] }),
    ),
  );
  const prefsBefore = await prefs(page);

  await openThroughChooser(page, path);
  await expect.poll(async () => (await project(page)).settings.units).toBe('SI');
  expect((await project(page)).settings).toEqual({ units: 'SI', gridSize: 0.5, snap: false });
  await expect(page.getByTestId('status-units')).toHaveText('SI');
  await expect(page.getByTestId('status-snap')).toHaveText('Snap off');
  expect(await prefs(page)).toEqual(prefsBefore);

  await page.keyboard.press('Alt+n'); // nothing changed since the open: no question
  await expect
    .poll(async () => (await project(page)).settings)
    .toEqual({ units: 'IP', gridSize: 0.3048, snap: true });
  expect((await project(page)).model.rooms).toHaveLength(0);
  expect(await prefs(page)).toEqual(prefsBefore);
});

test('AC9: north angle and site survive Open, Save, reload, Open; Alt+N resets them', async ({
  page,
}, testInfo) => {
  const original = testInfo.outputPath('denver.solid.json');
  await import('node:fs').then((fs) =>
    fs.writeFileSync(
      original,
      fileText({ northAngle: 30, site: DENVER, rooms: [room('A', 0, 0, 0)] }),
    ),
  );
  await openThroughChooser(page, original);
  await expect.poll(async () => (await project(page)).model.northAngle).toBe(30);

  const saved = await save(page, testInfo.outputPath('denver-saved.solid.json'));
  await page.reload();
  await page.waitForFunction(() => '__solid' in window);
  expect((await project(page)).model.northAngle).toBe(0);

  await openThroughChooser(page, saved);
  await expect.poll(async () => (await project(page)).model.northAngle).toBe(30);
  expect((await project(page)).model.site).toEqual(DENVER);

  await page.keyboard.press('Alt+n');
  await expect.poll(async () => (await project(page)).model.northAngle).toBe(0);
  expect((await project(page)).model.site).toEqual(EMPTY_SITE);
  expect((await project(page)).model.rooms).toHaveLength(0);
});

test('Alt+N asks first when the project changed: Cancel keeps it, OK starts a new one', async ({
  page,
}) => {
  await runCommand(page, 'file.open', { text: fileText({ rooms: [room('A', 0, 0, 0)] }) });
  await runCommand(page, 'units.toggle'); // a settings change counts as a change
  const before = await project(page);
  expect(before.settings.units).toBe('SI');

  const seen: string[] = [];
  page.once('dialog', (d) => {
    seen.push(d.message());
    void d.dismiss();
  });
  await page.keyboard.press('Alt+n');
  await expect.poll(() => seen.length).toBe(1);
  expect(seen[0]).toContain('Discard');
  expect(await project(page)).toEqual(before);

  page.once('dialog', (d) => void d.accept());
  await page.keyboard.press('Alt+n');
  await expect.poll(async () => (await project(page)).model.rooms.length).toBe(0);
});

test('Save marks the project as not changed, so Alt+N then does not ask', async ({
  page,
}, testInfo) => {
  await runCommand(page, 'file.open', { text: fileText({ rooms: [room('A', 0, 0, 0)] }) });
  await runCommand(page, 'grid.toggleSnap');
  await save(page, testInfo.outputPath('x.solid.json'));
  let asked = false;
  page.on('dialog', (d) => {
    asked = true;
    void d.dismiss();
  });
  await page.keyboard.press('Alt+n');
  await expect.poll(async () => (await project(page)).model.rooms.length).toBe(0);
  expect(asked).toBe(false);
});

test('the toolbar has New, Open and Save, and Save runs the same command', async ({ page }) => {
  for (const id of ['file.new', 'file.open', 'file.save']) {
    await expect(page.locator(`[data-command="${id}"]`)).toBeVisible();
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-command="file.save"]').click(),
  ]);
  expect(download.suggestedFilename()).toBe('project.solid.json');
  await expect(message(page)).toContainText('Saved project.solid.json');
});
