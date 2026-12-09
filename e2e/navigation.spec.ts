import { expect, test, type Page } from '@playwright/test';

// The hook is installed by src/testing/hook.ts; the e2e project does not see the app's types.
interface Vec {
  x: number;
  y: number;
  z: number;
}
interface CameraInfo {
  position: Vec;
  target: Vec;
  pivot: Vec;
  animating: boolean;
}
interface ViewportInfo {
  frames: number;
  gridSize: number | null;
  toolEvents: { down: number; move: number; up: number; click: number };
  aspect: number;
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string; message?: string };
  state(): { project: { settings: { gridSize: number } } };
  camera(): CameraInfo;
  viewport(): ViewportInfo | null;
}
type HookWindow = Window & { __solid: Hook; __menus?: boolean[] };

const camera = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.camera());
const viewport = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.viewport());

const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = (a: Vec) => Math.hypot(a.x, a.y, a.z);
const unit = (a: Vec): Vec => {
  const l = len(a);
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const dist = (a: Vec, b: Vec) => len(sub(a, b));

/** Distance from camera to target, and the unit view direction. */
function pose(c: CameraInfo) {
  const toTarget = sub(c.target, c.position);
  return { distance: len(toTarget), direction: unit(toTarget) };
}

function expectSameDirection(a: Vec, b: Vec) {
  expect(Math.abs(a.x - b.x)).toBeLessThan(1e-6);
  expect(Math.abs(a.y - b.y)).toBeLessThan(1e-6);
  expect(Math.abs(a.z - b.z)).toBeLessThan(1e-6);
}
function expectDirectionChanged(a: Vec, b: Vec) {
  expect(len(sub(a, b))).toBeGreaterThan(0.05);
}

// Must match BACKGROUND_COLOR in src/canvas/renderer.ts (0x2b303b).
const BACKGROUND = [0x2b, 0x30, 0x3b];

type Button = 'left' | 'middle' | 'right';

/** A real drag with held modifier keys, 100 px right and 60 px down by default. */
async function drag(
  page: Page,
  button: Button,
  modifiers: string[] = [],
  delta: { dx: number; dy: number } = { dx: 100, dy: 60 },
) {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('no viewport');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  for (const m of modifiers) await page.keyboard.down(m);
  await page.mouse.down({ button });
  await page.mouse.move(x + delta.dx / 2, y + delta.dy / 2, { steps: 4 });
  await page.mouse.move(x + delta.dx, y + delta.dy, { steps: 4 });
  await page.mouse.up({ button });
  for (const m of modifiers.slice().reverse()) await page.keyboard.up(m);
}

const frames = async (page: Page) => (await viewport(page))?.frames ?? 0;

/** Polls until the frame count has not changed for several samples, and returns it. */
async function settledFrames(page: Page): Promise<number> {
  let last = -1;
  let same = 0;
  await expect
    .poll(
      async () => {
        const f = await frames(page);
        same = f === last ? same + 1 : 0;
        last = f;
        return same;
      },
      { intervals: [100], timeout: 10_000 },
    )
    .toBeGreaterThanOrEqual(5);
  return last;
}

/** Counts pixels in the middle of the canvas that differ clearly from the background colour. */
async function nonBackgroundPixels(page: Page): Promise<number> {
  return page.evaluate((bg) => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="viewport"]');
    const gl = canvas?.getContext('webgl2') ?? null;
    if (!canvas || !gl) return -1;
    const size = 240;
    const x = Math.max(0, Math.floor(gl.drawingBufferWidth / 2 - size / 2));
    const y = Math.max(0, Math.floor(gl.drawingBufferHeight / 2 - size / 2));
    const w = Math.min(size, gl.drawingBufferWidth - x);
    const h = Math.min(size, gl.drawingBufferHeight - y);
    const block = new Uint8Array(w * h * 4);
    gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, block);
    let n = 0;
    for (let i = 0; i < block.length; i += 4) {
      const d =
        Math.abs(block[i]! - bg[0]!) +
        Math.abs(block[i + 1]! - bg[1]!) +
        Math.abs(block[i + 2]! - bg[2]!);
      if (d > 12) n++;
    }
    return n;
  }, BACKGROUND);
}

async function recordContextMenus(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as HookWindow;
    w.__menus = [];
    // Runs after the canvas handler, so it sees whether the default was stopped.
    document.addEventListener('contextmenu', (e) => w.__menus?.push(e.defaultPrevented));
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
  // Take no baseline before the first frame is drawn.
  await expect.poll(() => frames(page)).toBeGreaterThan(0);
});

test('default bindings: middle pans, Shift+middle orbits, Ctrl+middle zooms (AC1, R4.3)', async ({
  page,
}) => {
  const start = await camera(page);
  const p0 = pose(start);

  await drag(page, 'middle');
  const panned = await camera(page);
  const p1 = pose(panned);
  expect(len(sub(panned.target, start.target))).toBeGreaterThan(0.1);
  expectSameDirection(p0.direction, p1.direction);
  expect(Math.abs(p1.distance - p0.distance)).toBeLessThan(1e-6);

  const home = await camera(page);
  await drag(page, 'middle', ['Shift']);
  const orbited = await camera(page);
  expectDirectionChanged(pose(home).direction, pose(orbited).direction);
  // The pivot is the origin for an empty model (R4.5), and the distance to it is unchanged.
  expect(orbited.pivot).toEqual({ x: 0, y: 0, z: 0 });
  expect(
    Math.abs(dist(orbited.position, orbited.pivot) - dist(home.position, home.pivot)),
  ).toBeLessThan(1e-6);

  const before = await camera(page);
  await drag(page, 'middle', ['Control'], { dx: 0, dy: -80 });
  const zoomed = await camera(page);
  expect(pose(zoomed).distance).toBeLessThan(pose(before).distance - 0.1);
  expectSameDirection(pose(before).direction, pose(zoomed).direction);
});

test('the wheel zooms (AC1, R4.3, A10)', async ({ page }) => {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('no viewport');
  const before = await camera(page);
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 20);
  await page.mouse.wheel(0, -200);
  await expect
    .poll(async () => pose(await camera(page)).distance)
    .toBeLessThan(pose(before).distance);
  const zoomedIn = await camera(page);
  expectSameDirection(pose(before).direction, pose(zoomedIn).direction);
  await page.mouse.wheel(0, 400);
  await expect
    .poll(async () => pose(await camera(page)).distance)
    .toBeGreaterThan(pose(zoomedIn).distance);
});

test('plain left and plain right drags never move the camera (R4.4)', async ({ page }) => {
  const start = await camera(page);
  await recordContextMenus(page);
  await drag(page, 'left');
  await drag(page, 'right');
  expect(await camera(page)).toEqual(start);
  const menus = await page.evaluate(() => (window as unknown as HookWindow).__menus);
  expect(menus?.every(Boolean)).toBe(true);
});

test('rebinding: Alt+Right orbits, Shift+Left pans, Ctrl+Alt+Middle zooms, and it survives a reload (AC3, R4.4, A10)', async ({
  page,
}) => {
  const bind = () =>
    page.evaluate(() => {
      const h = (window as unknown as HookWindow).__solid;
      return [
        h.run('prefs.setGestures', { gesture: 'orbit', chords: ['Alt+Right'] }),
        h.run('prefs.setGestures', { gesture: 'pan', chords: ['Shift+Left'] }),
        h.run('prefs.setGestures', { gesture: 'zoom', chords: ['Ctrl+Alt+Middle'] }),
      ];
    });
  const results = await bind();
  expect(results.map((r) => r.ran)).toEqual([true, true, true]);

  const check = async () => {
    await recordContextMenus(page);

    // The old bindings do nothing.
    const home = await camera(page);
    await drag(page, 'middle');
    await drag(page, 'middle', ['Shift']);
    await drag(page, 'middle', ['Control']);
    expect(await camera(page)).toEqual(home);

    await drag(page, 'right', ['Alt']);
    const orbited = await camera(page);
    expectDirectionChanged(pose(home).direction, pose(orbited).direction);
    expect(
      Math.abs(dist(orbited.position, orbited.pivot) - dist(home.position, home.pivot)),
    ).toBeLessThan(1e-6);
    const menus = await page.evaluate(() => (window as unknown as HookWindow).__menus);
    expect(menus?.length).toBeGreaterThan(0);
    expect(menus?.every(Boolean)).toBe(true);

    const beforePan = await camera(page);
    await drag(page, 'left', ['Shift']);
    const panned = await camera(page);
    expect(len(sub(panned.target, beforePan.target))).toBeGreaterThan(0.1);
    expectSameDirection(pose(beforePan).direction, pose(panned).direction);

    const beforeZoom = await camera(page);
    await drag(page, 'middle', ['Control', 'Alt'], { dx: 0, dy: -80 });
    const zoomed = await camera(page);
    expect(pose(zoomed).distance).toBeLessThan(pose(beforeZoom).distance - 0.1);
    expectSameDirection(pose(beforeZoom).direction, pose(zoomed).direction);
  };

  await check();
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
  await check();
});

test('Shift+Left pan: a click without movement reaches the tool and does not move the camera (AC4, K12)', async ({
  page,
}) => {
  await page.evaluate(() =>
    (window as unknown as HookWindow).__solid.run('prefs.setGestures', {
      gesture: 'pan',
      chords: ['Shift+Left'],
    }),
  );
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('no viewport');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const start = await camera(page);
  const countsBefore = (await viewport(page))?.toolEvents;

  await page.mouse.move(x, y);
  await page.keyboard.down('Shift');
  await page.mouse.down();
  await page.mouse.move(x + 2, y + 1); // within the 4 px rule
  await page.mouse.up();
  await page.keyboard.up('Shift');

  await expect
    .poll(async () => (await viewport(page))?.toolEvents.click)
    .toBe((countsBefore?.click ?? 0) + 1);
  expect(await camera(page)).toEqual(start);
  const counts = (await viewport(page))?.toolEvents;

  // A real drag with the same keys pans and is not a click.
  await drag(page, 'left', ['Shift']);
  expect(len(sub((await camera(page)).target, start.target))).toBeGreaterThan(0.1);
  expect((await viewport(page))?.toolEvents.click).toBe(counts?.click);
});

test('the grid is drawn at the project grid size (AC5, R4.1)', async ({ page }) => {
  const size = await page.evaluate(
    () => (window as unknown as HookWindow).__solid.state().project.settings.gridSize,
  );
  expect((await viewport(page))?.gridSize).toBe(size);
  // The home view looks at the origin, so grid lines cross the middle of the canvas. With no grid
  // in the scene every pixel there is the background colour.
  await expect.poll(() => nonBackgroundPixels(page)).toBeGreaterThan(50);

  await page.evaluate(() =>
    (window as unknown as HookWindow).__solid.run('grid.setSize', { size: 0.5 }),
  );
  await expect.poll(async () => (await viewport(page))?.gridSize).toBe(0.5);
  await expect.poll(() => nonBackgroundPixels(page)).toBeGreaterThan(50);
});

test('render on demand: no new frames while idle, and a frame after a change (AC6)', async ({
  page,
}) => {
  // The manual-scheduler unit test (renderer.test.ts) is the deterministic check. This one
  // polls the real loop until the count is stable, then checks that a change draws more.
  const idle = await settledFrames(page);
  expect(idle).toBeGreaterThan(0);

  await page.evaluate(() => (window as unknown as HookWindow).__solid.run('view.zoomExtents'));
  await expect.poll(() => frames(page)).toBeGreaterThan(idle);
  const after = await settledFrames(page);
  expect(after).toBeGreaterThan(idle);
});
