import { expect, test, type Page } from '@playwright/test';

interface Hook {
  run(id: string, args?: unknown): { ran: boolean };
  state(): {
    selection: { kind: string; roomId: string; face?: string }[];
    project: { model: { rooms: { id: string }[] } };
  };
  camera(): { animating: boolean };
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
  viewport(): unknown;
}
type W = Window & { __solid: Hook };
const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;

async function load(page: Page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as W).__solid?.viewport());
  await hook(page, (h) => {
    h.run('room.drawBox', { x: 0, y: 0, width: 4, depth: 3, base: 0, height: 3 });
    return h.run('view.zoomExtents');
  });
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
  const id = (await hook(page, (h) => h.state().project.model.rooms[0]!.id)) as string;
  const box = (await page.getByTestId('viewport').boundingBox())!;
  let p: { x: number; y: number } | null = null;
  await expect
    .poll(async () => {
      p = await page.evaluate(
        ([r]) => (window as unknown as W).__solid.screenPoint(r!, 'south'),
        [id],
      );
      return p !== null && p.x > box.x && p.x < box.x + box.width;
    })
    .toBe(true);
  return { id, p: p! };
}

test('tester: right click, middle click and a >4px drag never change selection', async ({
  page,
}) => {
  const { p } = await load(page);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  expect(await hook(page, (h) => h.state().selection)).toEqual([]);
  await page.mouse.click(p.x, p.y, { button: 'middle' });
  expect(await hook(page, (h) => h.state().selection)).toEqual([]);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 30, p.y + 5, { steps: 5 });
  await page.mouse.up();
  expect(await hook(page, (h) => h.state().selection)).toEqual([]);
  // Control: a plain click still selects.
  await page.mouse.click(p.x, p.y);
  expect(await hook(page, (h) => h.state().selection.length)).toBe(1);
});

test('tester: Ctrl+A selects all, Esc with nothing selected is harmless', async ({ page }) => {
  await load(page);
  await page.keyboard.press('Escape');
  expect(await hook(page, (h) => h.state().selection)).toEqual([]);
  await page.keyboard.press('Control+a');
  expect(await hook(page, (h) => h.state().selection.map((s) => s.kind))).toEqual(['room']);
});
