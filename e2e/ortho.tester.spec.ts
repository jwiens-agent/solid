import { expect, test } from '@playwright/test';
import { runCommand, screenOf } from './helpers/canvas';

// Tester check for T33: adding the projection button must not make the page wider than the
// window at the default 1280 px width, and clicking it must not move the canvas on the screen
// (Q27: the visible scale and the target stay the same).

interface Hook {
  camera(): { target: { x: number; y: number; z: number }; projection: string };
}

test('the toolbar fits the 1280 px window and the toggle does not shift the canvas', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as { __solid?: Hook }).__solid);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'page is wider than the window by this many px').toBeLessThanOrEqual(0);
  const target = await page.evaluate(
    () => (window as unknown as { __solid: Hook }).__solid.camera().target,
  );
  const before = await screenOf(page, target);
  await page.locator('[data-command="view.toggleProjection"]').click();
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __solid: Hook }).__solid.camera().projection),
    )
    .toBe('orthographic');
  const after = await screenOf(page, target);
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThanOrEqual(1);
  await runCommand(page, 'view.toggleProjection');
});
