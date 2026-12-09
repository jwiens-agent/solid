import { expect, test, type Page } from '@playwright/test';

interface Surf {
  roomId: string;
  face: string;
  type: { effective: string };
  boundary: string;
  partners: { surfaceId: string; full: boolean }[];
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): { tool: string; project: { model: { rooms: { id: string }[] } } };
  surfaces(): { surfaces: Surf[]; violations: string[] };
}
type HW = Window & { __solid: Hook };

const run = (page: Page, args: unknown) =>
  page.evaluate((a) => (window as unknown as HW).__solid.run('room.drawBox', a), args);
const snap = (page: Page) => page.evaluate(() => (window as unknown as HW).__solid.surfaces());

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('viewport')).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!(window as unknown as HW).__solid)).toBe(true);
});

test('separate rooms stay external; no invariant violations', async ({ page }) => {
  await run(page, { x: 0, y: 0, width: 3, depth: 3, base: 0, height: 3 });
  await run(page, { x: 10, y: 0, width: 3, depth: 3, base: 0, height: 3 });
  const s = await snap(page);
  expect(s.surfaces).toHaveLength(12);
  expect(s.surfaces.filter((x) => x.type.effective === 'internalWall')).toHaveLength(0);
  expect(s.violations).toEqual([]);
});

test('partially shared wall (offset rooms) is internal on both sides', async ({ page }) => {
  await run(page, { x: 0, y: 0, width: 4, depth: 4, base: 0, height: 3 });
  await run(page, { x: 4, y: 2, width: 4, depth: 4, base: 0, height: 3 });
  const s = await snap(page);
  const internal = s.surfaces.filter((x) => x.type.effective === 'internalWall');
  expect(internal).toHaveLength(2);
  for (const w of internal) {
    expect(w.boundary).toBe('surface');
    expect(w.partners).toHaveLength(1);
  }
  expect(s.violations).toEqual([]);
});

test('draw command with args returns tool to select and one room exists', async ({ page }) => {
  await run(page, { x: 0, y: 0, width: 3, depth: 3, base: 0, height: 3 });
  const st = await page.evaluate(() => (window as unknown as HW).__solid.state());
  expect(st.tool).toBe('select');
  expect(st.project.model.rooms).toHaveLength(1);
});
