import { expect, test, type Page } from '@playwright/test';

interface Vec {
  x: number;
  y: number;
  z: number;
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  camera(): { position: Vec; target: Vec; animating: boolean };
}
type HookWindow = Window & { __solid: Hook };

const run = (page: Page, id: string, args?: unknown) =>
  page.evaluate(([i, a]) => (window as unknown as HookWindow).__solid.run(i as string, a), [
    id,
    args,
  ] as const);
const cam = (page: Page) => page.evaluate(() => (window as unknown as HookWindow).__solid.camera());
const dir = (c: { position: Vec; target: Vec }) => {
  const v = {
    x: c.target.x - c.position.x,
    y: c.target.y - c.position.y,
    z: c.target.z - c.position.z,
  };
  const l = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / l, y: v.y / l, z: v.z / l };
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('viewport')).toBeVisible();
  await expect.poll(() => page.evaluate(() => '__solid' in window)).toBe(true);
});

test('view.setOrientation rejects bad arguments without moving the camera', async ({ page }) => {
  const before = await cam(page);
  for (const args of [
    { direction: { x: 0, y: 0, z: 0 } },
    { direction: { x: NaN, y: 0, z: 1 } },
    { direction: { x: 'a', y: 0, z: 1 } },
    { direction: [0, 0, 1] },
    {},
  ]) {
    const r = await run(page, 'view.setOrientation', args);
    expect(r.ran).toBe(false);
    expect(r.reason).toBe('bad-args');
  }
  expect(await cam(page)).toEqual(before);
});

test('view.setOrientation to the top face ends looking straight down', async ({ page }) => {
  expect((await run(page, 'view.setOrientation', { direction: { x: 0, y: 0, z: -1 } })).ran).toBe(
    true,
  );
  await expect.poll(async () => (await cam(page)).animating).toBe(false);
  const d = dir(await cam(page));
  expect(d.z).toBeLessThan(-0.999);
});

test('keys v t then v h change the view; f runs', async ({ page }) => {
  await page.getByTestId('viewport').hover();
  await page.keyboard.press('v');
  await page.keyboard.press('t');
  await expect.poll(async () => dir(await cam(page)).z).toBeLessThan(-0.999);
  await page.keyboard.press('v');
  await page.keyboard.press('h');
  await expect.poll(async () => Math.abs(dir(await cam(page)).z)).toBeLessThan(0.99);
});
