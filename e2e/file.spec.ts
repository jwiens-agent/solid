import { expect, test, type FileChooser, type Page } from '@playwright/test';

// T17: Save, Open and New with real key presses and the real file chooser and download.
// Most tests make their rooms through `file.open { text }`; AC2 draws them with the mouse. The
// saving and opening under test use Ctrl+S, Ctrl+O, the download and the chooser.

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

// The ground-to-pixel helpers below are copied from e2e/draw.spec.ts (a spec file cannot be imported).
const STEP = 0.3048;
interface DrawHook {
  camera(): { animating: boolean };
  viewport(): { cursor?: { x: number; y: number } | null } | null;
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
}
const drawHook = <T>(page: Page, fn: (h: Hook & DrawHook) => T): Promise<T> =>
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
        cursor = await drawHook(page, (h) => h.viewport()?.cursor ?? null);
        if (!cursor) await page.mouse.move(x, y);
        return cursor;
      },
      { timeout: 10_000 },
    )
    .not.toBeNull();
  return cursor!;
}

/** A straight-down view, and a map from ground metres to page pixels (from three cursor probes). */
async function topMapping(page: Page) {
  await expect.poll(() => drawHook(page, (h) => h.viewport()?.cursor !== undefined)).toBe(true);
  await runCommand(page, 'view.home');
  await runCommand(page, 'view.top');
  await expect.poll(() => drawHook(page, (h) => h.camera().animating)).toBe(false);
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
  return {
    pxPerStep: ((2 * R) / Math.abs(gx.x - g0.x + gx.y - g0.y)) * STEP,
    at: (x: number, y: number) => {
      const dx = x - g0.x;
      const dy = y - g0.y;
      return {
        x: cx - R + (m[1][1] * dx - m[0][1] * dy) / det,
        y: cy - R + (-m[1][0] * dx + m[0][0] * dy) / det,
      };
    },
    g0: {
      x: Math.round((g0.x + gx.x + gy.x) / 3 / STEP) * STEP,
      y: Math.round((g0.y + gx.y + gy.y) / 3 / STEP) * STEP,
    },
  };
}

async function clickAt(page: Page, p: { x: number; y: number }) {
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.up();
}

/** b, two clicks, the height typed into the prompt, Enter. */
async function drawBox(
  page: Page,
  a: { x: number; y: number },
  b: { x: number; y: number },
  height: string,
) {
  await page.keyboard.press('b');
  await clickAt(page, a);
  await clickAt(page, b);
  await expect(page.getByTestId('height-input')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(height);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('height-prompt')).toHaveCount(0);
}

const undoButton = (page: Page) => page.locator('[data-command="edit.undo"]');

test('AC2: three drawn rooms (one stacked, one override): Save, reload, Open gives the same project, and no undo', async ({
  page,
}, testInfo) => {
  // Three rooms drawn with the mouse: A, B against A's east wall, and C on A's roof.
  const m = await topMapping(page);
  const x0 = m.g0.x;
  const y0 = m.g0.y;
  await drawBox(page, m.at(x0 - 8 * STEP, y0 - 4 * STEP), m.at(x0 + 2 * STEP, y0 + 4 * STEP), '10');
  const [A0] = (await project(page)).model.rooms as {
    id: string;
    x: number;
    y: number;
    width: number;
    depth: number;
  }[];
  const east = A0!.x + A0!.width;
  await drawBox(page, m.at(east + 6 * STEP, A0!.y), m.at(east, A0!.y + A0!.depth), '10');
  const topOfA = await page.evaluate(
    (id) =>
      (window as unknown as HookWindow & { __solid: DrawHook }).__solid.screenPoint(id, 'top'),
    A0!.id,
  );
  expect(topOfA).not.toBeNull();
  await drawBox(
    page,
    { x: topOfA!.x - 1.2 * m.pxPerStep, y: topOfA!.y - 1.2 * m.pxPerStep },
    { x: topOfA!.x + 1.2 * m.pxPerStep, y: topOfA!.y + 1.2 * m.pxPerStep },
    '8',
  );
  const drawn = (await project(page)).model.rooms as Record<string, unknown>[];
  expect(drawn).toHaveLength(3);
  expect(drawn[2]!.base as number).toBeCloseTo(
    (drawn[0]!.base as number) + (drawn[0]!.height as number),
    5,
  ); // C stands on A's roof

  // Setup, not a user action: there is no Inspector until T14, so the type override on A's east
  // wall is put in through file.open { text } with the drawn rooms plus the override.
  const withOverride = drawn.map((r, i) =>
    i === 0 ? { ...r, typeOverrides: { east: 'externalWall' } } : r,
  );
  expect(
    await runCommand(page, 'file.open', { text: fileText({ rooms: withOverride }), discard: true }),
  ).toEqual({
    ran: true,
  });
  const saved = await project(page);
  expect(saved.model.rooms).toHaveLength(3);

  const path = await save(page, testInfo.outputPath('three.solid.json'));
  await page.reload();
  await page.waitForFunction(() => '__solid' in window);
  expect((await project(page)).model.rooms).toHaveLength(0);

  // One more drawn room, so undo is available; Open must then clear it.
  const m2 = await topMapping(page);
  await drawBox(
    page,
    m2.at(m2.g0.x - 3 * STEP, m2.g0.y - 3 * STEP),
    m2.at(m2.g0.x + 3 * STEP, m2.g0.y + 3 * STEP),
    '10',
  );
  expect((await project(page)).model.rooms).toHaveLength(1);
  await expect(undoButton(page)).toHaveAttribute('data-unavailable', 'false');

  // The project now has an unsaved room, so Open asks once, after the file is chosen.
  const asked: string[] = [];
  page.once('dialog', (d) => {
    asked.push(d.message());
    void d.accept();
  });
  await openThroughChooser(page, path);
  await expect.poll(async () => (await project(page)).model.rooms.length).toBe(3);
  expect(asked).toEqual(['Discard the changes to the current project?']);
  expect(await project(page)).toEqual(saved);

  // Undo is unavailable: the toolbar says so and Ctrl+Z changes nothing.
  await expect(undoButton(page)).toHaveAttribute('data-unavailable', 'true');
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
