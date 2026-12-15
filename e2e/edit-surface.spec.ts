import { expect, test, type Page } from '@playwright/test';
import { pickSurface } from './helpers/canvas';

// T13 surface drag and nudge, with real mouse and keyboard input in both browsers
// (PLAN T13 AC 1-6, 8, 9).

interface SelItem {
  kind: string;
  roomId: string;
  face?: string;
}
interface Room {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  height: number;
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): {
    selection: SelItem[];
    project: { model: { rooms: Room[] }; settings: { gridSize: number; snap: boolean } };
  };
  camera(): { animating: boolean };
  log(): { id: string; source: string; ran: boolean; reason?: string }[];
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
  viewport(): { frames: number } | null;
  dragPreview(): { roomId: string; face: string; distance: number } | null;
  surfaces(): {
    surfaces: {
      roomId: string;
      face: string;
      vertices: { x: number; y: number; z: number }[];
      partners: { surfaceId: string }[];
    }[];
    violations: string[];
  };
}
type HookWindow = Window & { __solid: Hook };
type Pt = { x: number; y: number };

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const selection = (page: Page) => hook(page, (h) => h.state().selection);
const pushes = (page: Page) =>
  hook(page, (h) => h.log()).then((l) => l.filter((e) => e.id === 'surface.push' && e.ran));
const gridOf = (page: Page) => hook(page, (h) => h.state().project.settings.gridSize);
const surf = (roomId: string, face: string) => ({ kind: 'surface', roomId, face });

type Spec = { x: number; y: number; width: number; depth: number; height: number };
const SIDE_BY_SIDE: Spec[] = [
  { x: 0, y: 0, width: 4, depth: 3, height: 3 },
  { x: 10, y: 0, width: 4, depth: 3, height: 3 },
];

async function load(page: Page, specs: Spec[] = SIDE_BY_SIDE, view?: unknown): Promise<string[]> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
  await page.evaluate(
    ([s, v]) => {
      const h = (window as unknown as HookWindow).__solid;
      for (const r of s as Spec[]) h.run('room.drawBox', { ...r, base: 0 });
      if (v) h.run('view.setOrientation', { direction: v });
      h.run('view.zoomExtents');
    },
    [specs, view] as const,
  );
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
  return (await rooms(page)).map((r) => r.id);
}

async function pointOf(page: Page, id: string, face: string): Promise<Pt> {
  // The first frame after a view change can be stale; wait for a point inside the canvas.
  const box = (await page.getByTestId('viewport').boundingBox())!;
  let p: Pt | null = null;
  await expect
    .poll(async () => {
      p = await page.evaluate(
        ([r, f]) => (window as unknown as HookWindow).__solid.screenPoint(r!, f!),
        [id, face],
      );
      return p !== null && p.x > box.x && p.x < box.x + box.width;
    })
    .toBe(true);
  return p!;
}

async function click(page: Page, p: Pt, shift = false) {
  await page.mouse.move(p.x, p.y);
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.down();
  await page.mouse.up();
  if (shift) await page.keyboard.up('Shift');
}

/** Screen position `metres` along the line from `from` through `to` (separated by `span` m). */
const along = (from: Pt, to: Pt, span: number, metres: number): Pt => ({
  x: from.x + ((to.x - from.x) / span) * metres,
  y: from.y + ((to.y - from.y) / span) * metres,
});

async function dragTo(page: Page, from: Pt, to: Pt, release = true) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(from.x + ((to.x - from.x) * i) / 8, from.y + ((to.y - from.y) * i) / 8);
  }
  if (release) await page.mouse.up();
}

/**
 * Select the south wall of the first room and return what a drag needs: its centre on screen and
 * the screen offset of one metre outward (south is -y, so from the north wall's centre).
 */
async function southDrag(page: Page, a: string) {
  const south = await pointOf(page, a, 'south');
  const north = await pointOf(page, a, 'north');
  await pickSurface(page, a, 'south');
  expect(await selection(page)).toEqual([surf(a, 'south')]);
  return { south, at: (m: number) => along(south, north, -3, m) };
}

test.describe('surface drag and nudge (T13)', () => {
  test('drag a wall 2.4 steps out: snaps to 2, one surface.push, one undo (AC1)', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const [a] = await load(page);
    const g = await gridOf(page);
    const { south, at } = await southDrag(page, a!);
    await dragTo(page, south, at(2.4 * g), false);
    // Live preview while the button is down; the store is untouched.
    const preview = await hook(page, (h) => h.dragPreview());
    expect(preview).toMatchObject({ roomId: a, face: 'south' });
    expect(preview!.distance).toBeCloseTo(2 * g, 6);
    expect((await rooms(page))[0]!.depth).toBe(3);
    expect(await pushes(page)).toHaveLength(0);
    await page.mouse.up();
    expect((await rooms(page))[0]!.depth).toBeCloseTo(3 + 2 * g, 6);
    expect((await rooms(page))[0]!.y).toBeCloseTo(-2 * g, 6);
    expect(await pushes(page)).toHaveLength(1);
    expect(await hook(page, (h) => h.dragPreview())).toBeNull();
    // The selection stays on the wall.
    expect(await selection(page)).toEqual([surf(a!, 'south')]);
    await page.keyboard.press('Control+z');
    expect((await rooms(page))[0]!.depth).toBe(3);
    expect((await rooms(page))[0]!.y).toBe(0);
    expect(errors).toEqual([]);
  });

  test('ArrowRight pushes a surface out one step; Shift+ArrowLeft pulls 10 steps, clamped (AC2)', async ({
    page,
  }) => {
    const [a] = await load(page);
    const g = await gridOf(page);
    await pickSurface(page, a!, 'south');
    await page.keyboard.press('ArrowRight');
    expect((await rooms(page))[0]!.depth).toBeCloseTo(3 + g, 6);
    await page.keyboard.press('Shift+ArrowLeft');
    expect((await rooms(page))[0]!.depth).toBeCloseTo(g, 6);
    expect(await selection(page)).toEqual([surf(a!, 'south')]);
  });

  test('dragging a shared wall keeps both rooms adjacent with internal walls (AC3)', async ({
    page,
  }) => {
    // A is tall, B low and east of it: A's east wall shares the lower part with B's west wall,
    // and its upper part shows above B when looking from the east.
    const [a, b] = await load(
      page,
      [
        { x: 0, y: 0, width: 4, depth: 3, height: 9 },
        { x: 4, y: 0, width: 4, depth: 3, height: 3 },
      ],
      { x: -1, y: 0.2, z: -0.7 },
    );
    const g = await gridOf(page);
    const east = await pointOf(page, a!, 'east');
    const west = await pointOf(page, a!, 'west');
    await pickSurface(page, a!, 'east');
    expect(await selection(page)).toEqual([surf(a!, 'east')]);
    await dragTo(page, east, along(west, east, 4, 4 + 2.4 * g));
    const [ra, rb] = await rooms(page);
    // The wall's coordinate (absolute) snaps to the grid: 4 m + 2.4 steps lands on a grid line.
    const wallX = ra!.width;
    expect(wallX).toBeGreaterThan(4 + g);
    expect(wallX).toBeLessThan(4 + 3 * g);
    expect(Math.abs(wallX / g - Math.round(wallX / g))).toBeLessThan(1e-6);
    expect(rb!.x).toBeCloseTo(wallX, 6);
    expect(rb!.width).toBeCloseTo(8 - wallX, 6);
    expect((await pushes(page)).length).toBe(1);
    const s = await hook(page, (h) => h.surfaces());
    expect(s.violations).toEqual([]);
    const sa = s.surfaces.find((x) => x.roomId === a && x.face === 'east')!;
    const sb = s.surfaces.find((x) => x.roomId === b && x.face === 'west')!;
    expect(sa.partners.map((p) => p.surfaceId)).toContain(`${b}:west`);
    expect(sb.partners.map((p) => p.surfaceId)).toContain(`${a}:east`);
    for (const v of [...sa.vertices, ...sb.vertices]) expect(v.x).toBeCloseTo(wallX, 6);
  });

  test('with a room selected, ArrowUp moves it a step north and Shift+ArrowRight 10 steps east (AC4)', async ({
    page,
  }) => {
    const [a] = await load(page);
    const g = await gridOf(page);
    await pickSurface(page, a!, 'south');
    await page.keyboard.press('s');
    await page.keyboard.press('r');
    expect(await selection(page)).toEqual([{ kind: 'room', roomId: a }]);
    await page.keyboard.press('ArrowUp');
    expect((await rooms(page))[0]).toMatchObject({ x: 0, depth: 3 });
    expect((await rooms(page))[0]!.y).toBeCloseTo(g, 6);
    await page.keyboard.press('Shift+ArrowRight');
    expect((await rooms(page))[0]!.x).toBeCloseTo(10 * g, 6);
    expect((await rooms(page))[0]!.width).toBe(4);
  });

  test('with snap off a drag gives an unsnapped result (AC5)', async ({ page }) => {
    const [a] = await load(page);
    const g = await gridOf(page);
    await hook(page, (h) => h.run('grid.toggleSnap'));
    expect(await hook(page, (h) => h.state().project.settings.snap)).toBe(false);
    const { south, at } = await southDrag(page, a!);
    await dragTo(page, south, at(1.5 * g));
    const extra = ((await rooms(page))[0]!.depth - 3) / g;
    expect(extra).toBeGreaterThan(0.5);
    expect(Math.abs(extra - Math.round(extra))).toBeGreaterThan(0.05);
  });

  test('Esc during a drag restores the preview and adds no step (AC6)', async ({ page }) => {
    const [a] = await load(page);
    const g = await gridOf(page);
    const { south, at } = await southDrag(page, a!);
    await dragTo(page, south, at(2.4 * g), false);
    expect(await hook(page, (h) => h.dragPreview())).not.toBeNull();
    await page.keyboard.press('Escape');
    expect(await hook(page, (h) => h.dragPreview())).toBeNull();
    await page.mouse.up();
    expect((await rooms(page))[0]).toMatchObject({ y: 0, depth: 3 });
    expect(await pushes(page)).toHaveLength(0);
    // Esc was spent on the drag: the selection survives it.
    expect(await selection(page)).toEqual([surf(a!, 'south')]);
    // No step was added: one undo removes the last drawn room, not a drag.
    await page.keyboard.press('Control+z');
    expect(await rooms(page)).toHaveLength(1);
  });

  test('Shift-click on empty space keeps the selection; a plain click clears it (AC8)', async ({
    page,
  }) => {
    const [a] = await load(page);
    await pickSurface(page, a!, 'south');
    const box = (await page.getByTestId('viewport').boundingBox())!;
    const empty = { x: box.x + 12, y: box.y + box.height / 2 };
    await click(page, empty, true);
    expect(await selection(page)).toEqual([surf(a!, 'south')]);
    await click(page, empty);
    expect(await selection(page)).toEqual([]);
  });

  test('mixed selection: a room and a wall of another; arrows move only the room (AC9)', async ({
    page,
  }) => {
    const [a, b] = await load(page);
    const g = await gridOf(page);
    const southA = await pointOf(page, a!, 'south');
    await pickSurface(page, a!, 'south');
    await page.keyboard.press('s');
    await page.keyboard.press('r');
    await click(page, await pointOf(page, b!, 'south'), true);
    expect(await selection(page)).toEqual([{ kind: 'room', roomId: a }, surf(b!, 'south')]);
    const before = await rooms(page);
    await page.keyboard.press('ArrowRight');
    const after = await rooms(page);
    expect(after[0]!.x).toBeCloseTo(g, 6);
    expect(after[1]).toEqual(before[1]);
    expect(after[0]).toMatchObject({ y: 0, width: 4, depth: 3 });
    await page.keyboard.press('Control+z');
    expect(await rooms(page)).toEqual(before);
    // A press on a face of A that is not itself selected, dragged, changes nothing.
    const north = await pointOf(page, a!, 'north');
    await dragTo(page, southA, along(southA, north, -3, 2 * g));
    expect(await rooms(page)).toEqual(before);
    expect(await pushes(page)).toHaveLength(0);
    expect(await hook(page, (h) => h.dragPreview())).toBeNull();
  });
});
