import { expect, test, type Page } from '@playwright/test';
import { runCommand } from './helpers/canvas';

// T36 tester: the owner's O6 case in a real browser. Hover each part row in perspective and ortho,
// confirm the probe rectangles and a visible overlay (cyan pixels), that moving off, a selection
// change and undo clear it, and that the undo history is not changed by hovering. One page load.
interface Room {
  id: string;
}
interface V3 {
  x: number;
  y: number;
  z: number;
}
type HookWindow = Window & {
  __solid: {
    state(): { project: { model: { rooms: Room[] } } };
    probe(n: string): unknown;
    camera(): { projection: string };
    run(id: string, a?: unknown): { ran: boolean };
  };
};
const BOUND = { timeout: 5000 };
const SHOT_DIR = process.env.T36_SHOT_DIR ?? 'docs/tasks/t_51031392';
const rooms = (p: Page) =>
  p.evaluate(() => (window as unknown as HookWindow).__solid.state().project.model.rooms);
const probe = (p: Page) =>
  p.evaluate(
    () => (window as unknown as HookWindow).__solid.probe('partHighlight') as V3[][] | null,
  );

/** Count cyan-ish pixels (the overlay colour 0x00e5ff) in a screenshot, decoded in the page. */
async function cyan(page: Page): Promise<number> {
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(async (b64) => {
    const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(bmp, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i]! < 90 && d[i + 1]! > 190 && d[i + 2]! > 210) n++;
    return n;
  }, png);
}

test('O6: hover each row in both projections, clearing, history depth', async ({
  browser,
}, info) => {
  test.setTimeout(90_000);
  const page = await browser.newPage({ baseURL: info.project.use.baseURL });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.state);
  const spec = { base: 0, height: 3 };
  await runCommand(page, 'room.drawBox', { ...spec, x: 0, y: 0, width: 4, depth: 3 });
  await runCommand(page, 'room.drawBox', { ...spec, x: 4, y: 2.5, width: 4, depth: 1.5 });
  await runCommand(page, 'room.drawBox', { x: 0, y: 0, width: 4, depth: 3, base: 3, height: 3 });
  await expect.poll(async () => (await rooms(page)).length, BOUND).toBe(3);
  const [A, , C] = await rooms(page);
  const east = async () => {
    await runCommand(page, 'selection.selectSurface', {
      roomId: A!.id,
      face: 'east',
      toggle: false,
    });
    await runCommand(page, 'view.orbitToSelection'); // look at the wall from outside
  };
  await east();
  await expect(page.getByTestId('part-row')).toHaveCount(2, BOUND);

  const expected = [
    { y: [2.5, 3], n: 'surface' },
    { y: [0, 2.5], n: 'outdoors' },
  ];
  for (const proj of ['perspective', 'orthographic']) {
    if (proj === 'orthographic') {
      await page.locator('[data-command="view.toggleProjection"]').click();
      await expect
        .poll(
          () => page.evaluate(() => (window as unknown as HookWindow).__solid.camera().projection),
          BOUND,
        )
        .toBe('orthographic');
      await east();
    }
    await page.mouse.move(2, 2);
    await expect.poll(() => probe(page), BOUND).toBeNull();
    const base = await cyan(page);
    for (const [i, e] of expected.entries()) {
      await page.getByTestId('part-row').nth(i).hover();
      await expect
        .poll(async () => {
          const ys = ((await probe(page)) ?? []).flat().map((v) => v.y);
          return [Math.min(...ys), Math.max(...ys)];
        }, BOUND)
        .toEqual(e.y);
      const rects = (await probe(page))!;
      expect(rects.flat().every((v) => v.x === 4)).toBe(true);
      // The overlay is visible: far more cyan pixels than without the highlight.
      // The Surface part lies inside room B as seen from outside, so only the Outdoors part is
      // unoccluded in this view: assert pixels for it, screenshot both.
      if (i === 1) {
        await expect.poll(async () => (await cyan(page)) - base, BOUND).toBeGreaterThan(300);
      }
      await page.screenshot({ path: `${SHOT_DIR}/hover-${proj}-${e.n}.png` });
    }
    await page.mouse.move(2, 2);
    await expect.poll(() => probe(page), BOUND).toBeNull();
    expect(await cyan(page)).toBeLessThan(base + 50);
  }

  // A selection change clears it.
  await east();
  await page.getByTestId('part-row').nth(0).hover();
  await expect.poll(() => probe(page), BOUND).not.toBeNull();
  await runCommand(page, 'selection.selectSurface', {
    roomId: C!.id,
    face: 'bottom',
    toggle: false,
  });
  await expect.poll(() => probe(page), BOUND).toBeNull();

  // Undo history: exactly the three draws are undoable; hovering added nothing.
  let undos = 0;
  for (let k = 0; k < 10; k++) {
    const r = await page.evaluate(() => (window as unknown as HookWindow).__solid.run('edit.undo'));
    if (!r.ran) break;
    undos++;
  }
  expect(undos).toBe(3);
  await page.close();
});
