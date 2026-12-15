import { expect, test, type Page } from '@playwright/test';
import { pickSurface } from './helpers/canvas';

// Tester cases for T13 (independent of the developer's e2e): real mouse and keyboard.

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
  state(): {
    selection: SelItem[];
    project: { model: { rooms: Room[] }; settings: { gridSize: number } };
  };
  run(id: string, args?: unknown): unknown;
  camera(): { animating: boolean };
  log(): { id: string; ran: boolean }[];
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
  viewport(): { frames: number } | null;
  dragPreview(): { roomId: string; face: string; distance: number } | null;
}
type Pt = { x: number; y: number };
const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const selection = (page: Page) => hook(page, (h) => h.state().selection);
const pushes = (page: Page) =>
  hook(page, (h) => h.log()).then((l) => l.filter((e) => e.id === 'surface.push' && e.ran));

async function load(page: Page): Promise<string[]> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as { __solid: Hook }).__solid?.viewport());
  await page.evaluate(() => {
    const h = (window as unknown as { __solid: Hook }).__solid;
    h.run('room.drawBox', { x: 0, y: 0, width: 5, depth: 4, height: 3, base: 0 });
    h.run('room.drawBox', { x: 12, y: 0, width: 5, depth: 4, height: 3, base: 0 });
    h.run('view.zoomExtents');
  });
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
  return (await rooms(page)).map((r) => r.id);
}

async function pointOf(page: Page, id: string, face: string): Promise<Pt> {
  const box = (await page.getByTestId('viewport').boundingBox())!;
  let p: Pt | null = null;
  await expect
    .poll(async () => {
      p = await page.evaluate(
        ([r, f]) =>
          (window as unknown as { __solid: Hook }).__solid.screenPoint(r as string, f as string),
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

async function dragBy(page: Page, from: Pt, dx: number, dy: number, release = true) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(from.x + (dx * i) / 8, from.y + (dy * i) / 8);
  if (release) await page.mouse.up();
}

test.describe('T13 tester', () => {
  test('mouse drag on the selected south wall changes depth; drag back to start adds no step', async ({
    page,
  }) => {
    const [a] = await load(page);
    const south = await pointOf(page, a!, 'south');
    const north = await pointOf(page, a!, 'north');
    await pickSurface(page, a!, 'south');
    expect(await selection(page)).toEqual([{ kind: 'surface', roomId: a, face: 'south' }]);
    // Screen direction of one metre outward (south is -y): away from the north wall.
    const ux = (south.x - north.x) / 4;
    const uy = (south.y - north.y) / 4;
    // Out and back: the preview returns to zero, nothing is pushed.
    await page.mouse.move(south.x, south.y);
    await page.mouse.down();
    await page.mouse.move(south.x + ux * 2, south.y + uy * 2, { steps: 6 });
    expect((await hook(page, (h) => h.dragPreview()))?.distance).toBeGreaterThan(0);
    await page.mouse.move(south.x, south.y, { steps: 6 });
    await page.mouse.up();
    expect(await pushes(page)).toHaveLength(0);
    expect((await rooms(page))[0]!.depth).toBe(4);
    // A real drag outward then changes depth by a whole number of grid steps, one push.
    const g = await hook(page, (h) => h.state().project.settings.gridSize);
    await dragBy(page, south, ux * 3, uy * 3);
    const d = (await rooms(page))[0]!.depth;
    expect(d).toBeGreaterThan(4);
    expect(Math.abs((d - 4) / g - Math.round((d - 4) / g))).toBeLessThan(1e-6);
    expect(await pushes(page)).toHaveLength(1);
    await page.keyboard.press('Control+z');
    expect((await rooms(page))[0]!.depth).toBe(4);
  });

  test('Esc mid-drag restores everything and adds no step', async ({ page }) => {
    const [a] = await load(page);
    const south = await pointOf(page, a!, 'south');
    const north = await pointOf(page, a!, 'north');
    await pickSurface(page, a!, 'south');
    await dragBy(page, south, (south.x - north.x) / 2, (south.y - north.y) / 2, false);
    expect(await hook(page, (h) => h.dragPreview())).not.toBeNull();
    await page.keyboard.press('Escape');
    expect(await hook(page, (h) => h.dragPreview())).toBeNull();
    await page.mouse.up();
    expect(await pushes(page)).toHaveLength(0);
    expect((await rooms(page))[0]!.depth).toBe(4);
    expect(await selection(page)).toHaveLength(1);
  });

  test('arrows: surface push and room nudge in both browsers; Shift+Down moves room 10 steps south', async ({
    page,
  }) => {
    const [a, b] = await load(page);
    const g = await hook(page, (h) => h.state().project.settings.gridSize);
    await pickSurface(page, a!, 'south');
    await page.keyboard.press('ArrowRight');
    expect((await rooms(page))[0]!.depth).toBeCloseTo(4 + g, 6);
    await page.keyboard.type('sr');
    expect(await selection(page)).toEqual([{ kind: 'room', roomId: a }]);
    await page.keyboard.press('Shift+ArrowDown');
    const ra = (await rooms(page))[0]!;
    expect(ra.y).toBeCloseTo(-11 * g, 6); // the south push moved y by -1 step first
    expect(ra.depth).toBeCloseTo(4 + g, 6);
    expect((await rooms(page))[1]).toMatchObject({ id: b, x: 12, y: 0 });
  });

  test('D38/P1: shift-click empty keeps selection, plain click clears; unselected face press does not drag', async ({
    page,
  }) => {
    const [a, b] = await load(page);
    await pickSurface(page, a!, 'south');
    // Empty space: top-left corner of the viewport.
    const box = (await page.getByTestId('viewport').boundingBox())!;
    const empty = { x: box.x + 30, y: box.y + box.height - 30 };
    await click(page, empty, true);
    expect(await selection(page)).toHaveLength(1);
    // Press and drag B's south wall while only A's south wall is selected: no change.
    const bs = await pointOf(page, b!, 'south');
    const bn = await pointOf(page, b!, 'north');
    await dragBy(page, bs, (bs.x - bn.x) / 2, (bs.y - bn.y) / 2);
    expect(await pushes(page)).toHaveLength(0);
    expect((await rooms(page))[1]!.depth).toBe(4);
    await click(page, empty);
    expect(await selection(page)).toEqual([]);
  });

  test('mixed selection: room A + B wall; ArrowRight moves only A; one undo', async ({ page }) => {
    const [a, b] = await load(page);
    const g = await hook(page, (h) => h.state().project.settings.gridSize);
    // D68.2 (D52): pick B's wall, then Shift-click A's wall, which adds room A.
    await pickSurface(page, b!, 'south');
    await click(page, await pointOf(page, a!, 'south'), true);
    expect(await selection(page)).toEqual([
      { kind: 'surface', roomId: b, face: 'south' },
      { kind: 'room', roomId: a },
    ]);
    await page.keyboard.press('ArrowRight');
    const [ra, rb] = await rooms(page);
    expect(ra!.x).toBeCloseTo(g, 6);
    expect(rb).toMatchObject({ x: 12, width: 5, depth: 4 });
    await page.keyboard.press('Control+z');
    expect((await rooms(page))[0]!.x).toBe(0);
  });
});
