import { expect, test, type Page } from '@playwright/test';
import { runCommand } from './helpers/canvas';

// T35 tester: the owner's O6 case in IP and SI with a screenshot of A's east wall. One page load.
interface Room {
  id: string;
  name: string;
}
type HookWindow = Window & {
  __solid: { state(): { project: { model: { rooms: Room[] } } } };
};
const rooms = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.state().project.model.rooms);

test('O6 in IP and SI: rows, areas, total, floors', async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.state);
  const spec = { base: 0, height: 3 };
  await runCommand(page, 'room.drawBox', { ...spec, x: 0, y: 0, width: 4, depth: 3 });
  await expect.poll(async () => (await rooms(page)).length).toBe(1);
  await runCommand(page, 'room.drawBox', { ...spec, x: 4, y: 2, width: 4, depth: 1 });
  await expect.poll(async () => (await rooms(page)).length).toBe(2);
  await runCommand(page, 'room.drawBox', { x: 0, y: 0, width: 4, depth: 3, base: 3, height: 3 });
  await expect.poll(async () => (await rooms(page)).length).toBe(3);
  const [A, B, C] = await rooms(page);
  const rows = () =>
    page.getByTestId('part-row').evaluateAll((els) => els.map((e) => e.textContent!.trim()));

  for (const [cmd, unit, factor] of [
    ['units.setSI', 'm²', 1],
    ['units.setIP', 'ft²', 1 / (0.3048 * 0.3048)],
  ] as const) {
    await runCommand(page, cmd);
    await runCommand(page, 'selection.selectSurface', {
      roomId: A!.id,
      face: 'east',
      toggle: false,
    });
    await expect(page.getByTestId('parts')).toBeVisible();
    const f = (m2: number) => `${(m2 * factor).toFixed(2)} ${unit}`;
    await expect
      .poll(rows)
      .toEqual([
        `Surface — ${B!.name} · Wall 4: ${f(3)}`,
        `Outdoors: ${(Math.round(parseFloat(f(9)) * 100 - parseFloat(f(3)) * 100) / 100).toFixed(2)} ${unit}`,
      ]);
    await expect(page.getByTestId('parts-total-value')).toHaveText(f(9));
    await page.screenshot({
      path: `docs/tasks/t_0d1d0284/o6-east-wall-${unit === 'm²' ? 'SI' : 'IP'}.png`,
    });
  }
  await runCommand(page, 'selection.selectSurface', {
    roomId: A!.id,
    face: 'bottom',
    toggle: false,
  });
  await expect.poll(rows).toEqual([expect.stringMatching(/^Ground: /)]);
  await runCommand(page, 'selection.selectSurface', {
    roomId: C!.id,
    face: 'bottom',
    toggle: false,
  });
  await expect.poll(rows).toEqual([expect.stringContaining(`Surface — ${A!.name} · Ceiling 1`)]);
  void info;
});
