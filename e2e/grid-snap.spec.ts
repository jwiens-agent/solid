import { expect, test, type Page } from '@playwright/test';
import {
  dragOnCanvas,
  faceScreenPoint,
  pickRoom,
  pickSurface,
  runCommand,
  screenOf,
} from './helpers/canvas';
import { surfaceLabel } from './helpers/names';

// T32 (P2-R6, P2-7): moves land on grid lines. Nudge, surface drag and Snap selection to grid
// (Ctrl+Shift+G), with real mouse and keyboard input, in both browsers. Waits poll observable state
// with a bound; nothing sleeps (D48). One page load per describe.

interface Room {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  base: number;
  height: number;
}
interface Hook {
  state(): { project: { model: { rooms: Room[] }; settings: { gridSize: number; snap: boolean } } };
  camera(): { animating: boolean };
  viewport(): { frames: number } | null;
}
type HookWindow = Window & { __solid: Hook };

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const room = async (page: Page, id: string) => (await rooms(page)).find((r) => r.id === id)!;
const settings = (page: Page) => hook(page, (h) => h.state().project.settings);
const onGrid = (v: number, g: number) => Math.abs(v - Math.round(v / g) * g) <= 1e-6;

async function load(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
}

/** Draws a box and returns the id and name the app gave it. */
async function draw(page: Page, spec: Partial<Room>): Promise<Room & { name: string }> {
  const n = (await rooms(page)).length;
  await runCommand(page, 'room.drawBox', {
    x: 0,
    y: 0,
    width: 4,
    depth: 3,
    base: 0,
    height: 3,
    ...spec,
  });
  await expect.poll(async () => (await rooms(page)).length).toBe(n + 1);
  return (await rooms(page)).at(-1) as Room & { name: string };
}

async function setSnap(page: Page, on: boolean) {
  if ((await settings(page)).snap !== on) await runCommand(page, 'grid.toggleSnap');
  await expect.poll(async () => (await settings(page)).snap).toBe(on);
}

async function frame(page: Page) {
  await runCommand(page, 'view.zoomExtents');
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
}

test.describe('nudge and drag land on grid lines (P2-R6)', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page;
  let A: string;

  test.beforeAll(async ({ browser }, info) => {
    page = await browser.newPage({ baseURL: info.project.use.baseURL });
    await load(page);
    A = (await draw(page, { x: 0, y: 0 })).id;
    await frame(page);
  });
  test.afterAll(async () => {
    await page.close();
  });

  test('an off-grid room comes back onto the grid with one arrow press', async () => {
    const g = (await settings(page)).gridSize;
    // Snapping off: one press moves exactly one step (P2-7), so the corner leaves 0 by one g.
    await setSnap(page, false);
    await pickRoom(page, A);
    const y0 = (await room(page, A)).y;
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');
    await expect.poll(async () => (await room(page, A)).x).toBeCloseTo(g, 6);
    await expect.poll(async () => Math.abs((await room(page, A)).y - y0)).toBeCloseTo(g, 6);
    const dir = (await room(page, A)).y > y0 ? 1 : -1;
    // A grid-size change makes that corner genuinely off the lines (a size change or a snap-off
    // nudge from 0 never can). With 0.5 m lines the corner sits about 0.2 m from the nearest one.
    const g2 = 0.5;
    await runCommand(page, 'prefs.apply', { gridSize: g2, snap: true });
    await expect.poll(async () => (await settings(page)).gridSize).toBe(g2);
    expect((await settings(page)).snap).toBe(true);
    const before = await room(page, A);
    expect(onGrid(before.x, g2), `precondition: x=${before.x} must be off the grid`).toBe(false);
    expect(onGrid(before.y, g2), `precondition: y=${before.y} must be off the grid`).toBe(false);
    // One real press per axis lands exactly on the next line in that direction (D56).
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await room(page, A)).x).toBeCloseTo(0.5, 6);
    await page.keyboard.press('ArrowUp');
    await expect.poll(async () => (await room(page, A)).y).toBeCloseTo(dir * 0.5, 6);
    // From a line, the next press is a full step (D56).
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await room(page, A)).x).toBeCloseTo(1, 6);
    await runCommand(page, 'prefs.apply', { gridSize: g });
    await expect.poll(async () => (await settings(page)).gridSize).toBe(g);
  });

  test('with snapping off (g s) a nudge moves exactly one step', async () => {
    const g = (await settings(page)).gridSize;
    await runCommand(page, 'room.setSize', { roomId: A, width: 4 });
    await pickRoom(page, A);
    await runCommand(page, 'room.setSize', { roomId: A, width: 4 }); // keep selection stable
    await page.keyboard.press('g');
    await page.keyboard.press('s');
    await expect.poll(async () => (await settings(page)).snap).toBe(false);
    const x0 = (await room(page, A)).x;
    await page.keyboard.press('ArrowLeft');
    await expect.poll(async () => (await room(page, A)).x).toBeCloseTo(x0 - g, 6);
    await page.keyboard.press('g');
    await page.keyboard.press('s');
    await expect.poll(async () => (await settings(page)).snap).toBe(true);
  });

  test('a surface drag ends on a grid line', async () => {
    const g = (await settings(page)).gridSize;
    await setSnap(page, true);
    await runCommand(page, 'room.setSize', { roomId: A, width: 4.1 });
    await frame(page);
    await pickSurface(page, A, 'east');
    const r = await room(page, A);
    const from = await faceScreenPoint(page, A, 'east');
    const plane = r.x + r.width;
    const to = await screenOf(page, {
      x: plane + 1.4 * g,
      y: r.y + r.depth / 2,
      z: r.base + r.height / 2,
    });
    await dragOnCanvas(page, from, to);
    await expect
      .poll(async () => {
        const a = await room(page, A);
        return onGrid(a.x + a.width, g) && a.x + a.width > plane;
      })
      .toBe(true);
  });
});

test.describe('Snap selection to grid (P2-R6, Ctrl+Shift+G)', () => {
  test('two rooms sharing a wall: every face on a line, wall still shared, one Ctrl+Z', async ({
    browser,
  }, info) => {
    const page = await browser.newPage({ baseURL: info.project.use.baseURL });
    try {
      await load(page);
      const g = (await settings(page)).gridSize;
      // A and B share the wall at x = 4.1, which is off the grid.
      const a0 = await draw(page, { x: 0.05, y: 0.02, width: 4.05, depth: 3.1, height: 3.07 });
      const b0 = await draw(page, { x: 4.1, y: 0.02, width: 3.9, depth: 3.1, height: 3.07 });
      await frame(page);
      const before = await rooms(page);
      await runCommand(page, 'selection.selectAll');
      await page.keyboard.press('Control+Shift+G');
      await expect
        .poll(async () =>
          (await rooms(page)).every((r) =>
            [r.x, r.y, r.base, r.x + r.width, r.y + r.depth, r.base + r.height].every((v) =>
              onGrid(v, g),
            ),
          ),
        )
        .toBe(true);
      const [a, b] = await Promise.all([room(page, a0.id), room(page, b0.id)]);
      expect(Math.abs(a.x + a.width - b.x)).toBeLessThan(1e-6);
      // The Inspector still shows the partner on the shared wall.
      await runCommand(page, 'selection.selectSurface', { roomId: a0.id, face: 'east' });
      await expect(page.getByTestId('partner-name')).toHaveText(surfaceLabel('west', b0.name));
      // One Ctrl+Z restores both rooms. (Picking only changed the selection, which is not undoable.)
      await page.keyboard.press('Control+z');
      await expect.poll(async () => await rooms(page)).toEqual(before);
    } finally {
      await page.close();
    }
  });
});
