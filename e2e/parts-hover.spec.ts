import { expect, test, type Page } from '@playwright/test';
import { runCommand } from './helpers/canvas';

// T36 (P2-R4.3, D65): hovering a part row in the Inspector highlights that part on the surface.
// The O6 case: room A, room B against part of A's east wall, room C on A. The overlay's rectangles
// are read through the `partHighlight` probe. Real mouse hover; waits poll observable state with a
// bound (D48). One page load for the describe.

interface Room {
  id: string;
  y: number;
  x: number;
  width: number;
  depth: number;
  height: number;
}
interface V3 {
  x: number;
  y: number;
  z: number;
}
interface Hook {
  state(): { project: { model: { rooms: Room[] } } };
  camera(): { projection: 'perspective' | 'orthographic' };
  probe(name: string): unknown;
}
type HookWindow = Window & { __solid: Hook };

const BOUND = { timeout: 5000 };
const rooms = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.state().project.model.rooms);
const highlight = (page: Page) =>
  page.evaluate(
    () => (window as unknown as HookWindow).__solid.probe('partHighlight') as V3[][] | null,
  );
const projection = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.camera().projection);

/** The axis-aligned extent of a probe result, rounded for comparison. */
function extent(rects: V3[][] | null): { y: [number, number]; z: [number, number]; x: number } {
  const all = (rects ?? []).flat();
  const r = (n: number) => Math.round(n * 1e6) / 1e6;
  const ys = all.map((v) => v.y);
  const zs = all.map((v) => v.z);
  return {
    x: r(all[0]?.x ?? NaN),
    y: [r(Math.min(...ys)), r(Math.max(...ys))],
    z: [r(Math.min(...zs)), r(Math.max(...zs))],
  };
}

async function draw(page: Page, spec: Partial<Room> & { base?: number }): Promise<Room> {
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
  await expect.poll(async () => (await rooms(page)).length, BOUND).toBe(n + 1);
  return (await rooms(page)).at(-1)!;
}

const selectEast = async (page: Page, roomId: string) => {
  await runCommand(page, 'selection.selectSurface', { roomId, face: 'east', toggle: false });
  await expect(page.getByTestId('part-row')).toHaveCount(2, BOUND);
};

test.describe('part hover highlight (P2-R4.3, O6)', () => {
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(60_000);
  let page: Page;
  let A: Room;
  let B: Room;
  let C: Room;

  test.beforeAll(async ({ browser }, info) => {
    page = await browser.newPage({ baseURL: info.project.use.baseURL });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByTestId('viewport')).toBeVisible();
    await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.state);
    A = await draw(page, { x: 0, y: 0 });
    B = await draw(page, { x: 4, y: 2.5, width: 4, depth: 1.5 });
    C = await draw(page, { x: 0, y: 0, base: 3 });
  });
  test.afterAll(async () => {
    await page.close();
  });

  /** Hover Surface then Outdoors rows, check the rectangles, move off and check it clears. */
  async function checkHover() {
    const overlap = { x: 4, y: [2.5, 3], z: [0, 3] }; // B's overlap with A's east wall
    const rest = { x: 4, y: [0, 2.5], z: [0, 3] };
    await expect(page.getByTestId('part-boundary').nth(0)).toHaveText('Surface');
    await page.getByTestId('part-row').nth(0).hover();
    await expect.poll(async () => extent(await highlight(page)), BOUND).toEqual(overlap);
    await page.getByTestId('part-row').nth(1).hover();
    await expect.poll(async () => extent(await highlight(page)), BOUND).toEqual(rest);
    await page.mouse.move(2, 2); // off the Inspector
    await expect.poll(() => highlight(page), BOUND).toBeNull();
  }

  test('hovering the Surface row gives B’s overlap, the Outdoors row the rest, off clears (perspective)', async () => {
    expect(await projection(page)).toBe('perspective');
    await selectEast(page, A.id);
    await checkHover();
  });

  test('the same in the orthographic projection', async () => {
    await page.locator('[data-command="view.toggleProjection"]').click();
    await expect.poll(() => projection(page), BOUND).toBe('orthographic');
    await selectEast(page, A.id);
    await checkHover();
    await page.locator('[data-command="view.toggleProjection"]').click();
    await expect.poll(() => projection(page), BOUND).toBe('perspective');
  });

  test('a selection change and undo clear it, and nothing is added to the model', async () => {
    await selectEast(page, A.id);
    const before = JSON.stringify(await rooms(page));
    await page.getByTestId('part-row').nth(0).hover();
    await expect.poll(async () => (await highlight(page))?.length, BOUND).toBe(1);
    expect(JSON.stringify(await rooms(page))).toBe(before);

    // A selection change clears it while the pointer stays where it was.
    await runCommand(page, 'selection.selectSurface', {
      roomId: C.id,
      face: 'bottom',
      toggle: false,
    });
    await expect.poll(() => highlight(page), BOUND).toBeNull();

    // A model change clears it: nudge B, hover, then undo.
    await selectEast(page, A.id);
    await runCommand(page, 'selection.selectSurface', {
      roomId: B.id,
      face: 'south',
      toggle: false,
    });
    await runCommand(page, 'selection.selectRoom');
    await runCommand(page, 'nudge.up');
    await selectEast(page, A.id);
    await page.mouse.move(2, 2); // the rows are new elements: enter them from outside
    await page.getByTestId('part-row').nth(0).hover();
    await expect.poll(async () => (await highlight(page))?.length, BOUND).toBe(1);
    await runCommand(page, 'edit.undo');
    await expect.poll(() => highlight(page), BOUND).toBeNull();
    expect((await rooms(page)).find((r) => r.id === B.id)!.y).toBeCloseTo(B.y, 6);
  });
});
