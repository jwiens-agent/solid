import { expect, test, type Page } from '@playwright/test';
import { runCommand } from './helpers/canvas';

// T35 (P2-R4, P2-5): the parts of a partly shared surface in the Inspector, on the owner's O6 case:
// room A, room B against part of A's east wall, room C on A. Real app state through the hook; waits
// poll observable state with a bound (D48). One page load for the describe.

interface Room {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  base: number;
  height: number;
}
interface Hook {
  state(): { project: { model: { rooms: Room[] }; settings: { units: string } } };
}
type HookWindow = Window & { __solid: Hook };

const rooms = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.state().project.model.rooms);
const units = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.state().project.settings.units);
const room = async (page: Page, id: string) => (await rooms(page)).find((r) => r.id === id)!;

async function draw(page: Page, spec: Partial<Room>): Promise<Room> {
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
  return (await rooms(page)).at(-1)!;
}

const select = async (page: Page, roomId: string, face: string) => {
  await runCommand(page, 'selection.selectSurface', { roomId, face, toggle: false });
  await expect(page.getByTestId('inspector-surface')).toBeVisible();
  await expect(page.getByTestId('inspector-surface')).toContainText(`Surface: `);
};

/** The Inspector's part rows as [boundary, partner text, area in the current unit]. */
async function parts(page: Page): Promise<{ boundary: string; partner: string; area: number }[]> {
  return page.getByTestId('part-row').evaluateAll((els) =>
    els.map((el) => ({
      boundary: el.querySelector('[data-testid="part-boundary"]')!.textContent!,
      partner: el.querySelector('[data-testid="part-partner"]')?.textContent ?? '',
      area: parseFloat(el.querySelector('[data-testid="part-area"]')!.textContent!),
    })),
  );
}
const total = async (page: Page) =>
  parseFloat((await page.getByTestId('parts-total-value').textContent()) ?? '');

/** An area in m² as the Inspector shows it in the project's units. */
const shown = (m2: number, u: string) => (u === 'SI' ? m2 : m2 / (0.3048 * 0.3048));
const near = (a: number, b: number) => Math.abs(a - b) <= 0.0101;

/** B's overlap with A's east wall, in m²: A and B have the same base and height. */
function overlapArea(a: Room, b: Room): number {
  const lo = Math.max(a.y, b.y);
  const hi = Math.min(a.y + a.depth, b.y + b.depth);
  return Math.max(0, hi - lo) * Math.min(a.height, b.height);
}

test.describe('parts of a partly shared surface (P2-5, O6)', () => {
  test.describe.configure({ mode: 'serial' });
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
    A = await draw(page, { x: 0, y: 0, width: 4, depth: 3 });
    // B stands against the east wall of A, at the top: it covers only part of that wall.
    B = await draw(page, { x: 4, y: 2.5, width: 4, depth: 1.5 });
    // C sits on A's roof.
    C = await draw(page, { x: 0, y: 0, width: 4, depth: 3, base: 3 });
  });
  test.afterAll(async () => {
    await page.close();
  });

  test("A's east wall lists a Surface part for B and an Outdoors part; the total is the wall", async () => {
    const u = await units(page);
    await select(page, A.id, 'east');
    await expect(page.getByTestId('parts')).toBeVisible();
    const rows = await parts(page);
    const overlap = overlapArea(A, B);
    const wall = A.depth * A.height;
    expect(rows.map((r) => r.boundary)).toEqual(['Surface', 'Outdoors']);
    expect(rows[0]!.partner).toBe(`${B.name} · Wall 4`);
    expect(near(rows[0]!.area, shown(overlap, u))).toBe(true);
    expect(near(rows[1]!.area, shown(wall - overlap, u))).toBe(true);
    expect(near(await total(page), shown(wall, u))).toBe(true);
    expect(near(rows[0]!.area + rows[1]!.area, await total(page))).toBe(true);
    await expect(page.locator('[data-testid="part-row"]').nth(1)).toHaveAttribute(
      'data-part-index',
      '1',
    );
  });

  test('after a nudge of B and after undo the parts are right again', async () => {
    const u = await units(page);
    const before = await room(page, B.id);
    await runCommand(page, 'selection.selectSurface', {
      roomId: B.id,
      face: 'south',
      toggle: false,
    });
    await runCommand(page, 'selection.selectRoom');
    await runCommand(page, 'nudge.up');
    await expect.poll(async () => (await room(page, B.id)).y).toBeGreaterThan(before.y + 1e-6);
    await select(page, A.id, 'east');
    const moved = await room(page, B.id);
    const wall = A.depth * A.height;
    await expect
      .poll(async () => near((await parts(page))[0]?.area ?? -1, shown(overlapArea(A, moved), u)))
      .toBe(true);
    const rows = await parts(page);
    expect(near(rows[1]!.area, shown(wall - overlapArea(A, moved), u))).toBe(true);
    expect(near(await total(page), shown(wall, u))).toBe(true);

    await runCommand(page, 'edit.undo');
    await expect.poll(async () => (await room(page, B.id)).y).toBeCloseTo(before.y, 6);
    await select(page, A.id, 'east'); // undo may restore another selection
    await expect
      .poll(async () => near((await parts(page))[0]?.area ?? -1, shown(overlapArea(A, before), u)))
      .toBe(true);
    expect(near(await total(page), shown(wall, u))).toBe(true);
  });

  test("A's floor shows one Ground part and C's floor one Surface part", async () => {
    await select(page, A.id, 'bottom');
    await expect(page.getByTestId('part-row')).toHaveCount(1);
    await expect(page.getByTestId('part-boundary')).toHaveText('Ground');
    await select(page, C.id, 'bottom');
    await expect(page.getByTestId('part-row')).toHaveCount(1);
    await expect(page.getByTestId('part-boundary')).toHaveText('Surface');
    await expect(page.getByTestId('part-partner')).toHaveText(`${A.name} · Ceiling 1`);
  });
});
