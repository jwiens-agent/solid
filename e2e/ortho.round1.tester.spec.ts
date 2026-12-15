import { expect, test } from '@playwright/test';
import { runCommand } from './helpers/canvas';

// T33 round 1 (tester): in the production build, one prefs.apply with units and projection is
// exactly one solid.prefs.v1 localStorage write, holding the final values. Observed by wrapping
// Storage.prototype.setItem before the app loads.
test('units + projection in one prefs.apply: exactly one solid.prefs.v1 write', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __writes: string[] };
    w.__writes = [];
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k === 'solid.prefs.v1') w.__writes.push(v);
      return orig.call(this, k, v);
    };
  });
  await page.goto('/');
  await expect(page.locator('canvas').first()).toBeVisible();
  await page.evaluate(() => ((window as unknown as { __writes: string[] }).__writes.length = 0));
  const r = await runCommand(page, 'prefs.apply', { units: 'SI', projection: 'orthographic' });
  expect(r.ran).toBe(true);
  // The saver may debounce: wait for the write, then give a later one a chance to show up.
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __writes: string[] }).__writes.length))
    .toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  const writes = await page.evaluate(() => (window as unknown as { __writes: string[] }).__writes);
  expect(writes).toHaveLength(1);
  expect(JSON.parse(writes[0]!)).toMatchObject({ units: 'SI', projection: 'orthographic' });
  const proj = await page.evaluate(
    () =>
      (window as unknown as { __solid: { camera(): { projection: string } } }).__solid.camera()
        .projection,
  );
  expect(proj).toBe('orthographic');
});
