import { expect, test, type Page } from '@playwright/test';

// T24: the "draw box on the ground" modifier (Q17 = C, D39). Real mouse and keyboard, run in
// both browsers. The hook is installed by src/testing/hook.ts.
interface RoomInfo {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  base: number;
  height: number;
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): {
    tool: string;
    project: { model: { rooms: RoomInfo[] } };
    prefs: { gestures: Record<string, string[]> };
  };
  camera(): unknown;
  viewport(): { cursor?: { x: number; y: number } | null } | null;
  log(): { id: string; source: string; ran: boolean }[];
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
}
type HookWindow = Window & { __solid: Hook };

const STEP = 0.3048;

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const cameraJson = (page: Page) => hook(page, (h) => JSON.stringify(h.camera()));
const drawCount = (page: Page) =>
  hook(
    page,
    (h) => h.log().filter((e) => e.id === 'room.drawBox' && e.ran && e.source === 'mouse').length,
  );

async function load(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByTestId('viewport')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as HookWindow).__solid?.viewport()?.cursor !== undefined,
      ),
    )
    .toBe(true);
  return errors;
}

async function settled(page: Page) {
  await expect
    .poll(() => hook(page, (h) => (h.camera() as { animating: boolean }).animating))
    .toBe(false);
}

async function topView(page: Page) {
  await hook(page, (h) => h.run('view.home'));
  await hook(page, (h) => h.run('view.top'));
  await settled(page);
  if ((await rooms(page)).length > 0) await hook(page, (h) => h.run('view.zoomExtents'));
  await settled(page);
}

async function groundAt(page: Page, x: number, y: number) {
  await page.mouse.move(x, y);
  // Return the value the poll accepted. The cursor is null when the tracker was cleared
  // (pointerleave or an out-of-canvas event) or when the ray misses the ground, so on null
  // move the pointer again: the poll heals instead of timing out on a cleared tracker.
  let cursor: { x: number; y: number } | null = null;
  await expect
    .poll(
      async () => {
        cursor = await hook(page, (h) => h.viewport()?.cursor ?? null);
        if (!cursor) await page.mouse.move(x, y);
        return cursor;
      },
      { timeout: 10_000 },
    )
    .not.toBeNull();
  return cursor!;
}

/** Ground metres to page pixels for the straight-down view (see e2e/draw.spec.ts). */
async function topMapping(page: Page) {
  const box = (await page.getByTestId('viewport').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const R = Math.min(box.width, box.height) / 3;
  const g0 = await groundAt(page, cx - R, cy - R);
  const gx = await groundAt(page, cx + R, cy - R);
  const gy = await groundAt(page, cx - R, cy + R);
  const m = [
    [(gx.x - g0.x) / (2 * R), (gy.x - g0.x) / (2 * R)],
    [(gx.y - g0.y) / (2 * R), (gy.y - g0.y) / (2 * R)],
  ] as const;
  const det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  const pxPerStep = ((2 * R) / Math.abs(gx.x - g0.x + gx.y - g0.y)) * STEP;
  return {
    pxPerStep,
    at: (x: number, y: number) => {
      const dx = x - g0.x;
      const dy = y - g0.y;
      return {
        x: cx - R + (m[1][1] * dx - m[0][1] * dy) / det,
        y: cy - R + (-m[1][0] * dx + m[0][0] * dy) / det,
      };
    },
    g0: {
      x: Math.round((g0.x + gx.x + gy.x) / 3 / STEP) * STEP,
      y: Math.round((g0.y + gx.y + gy.y) / 3 / STEP) * STEP,
    },
  };
}

type P = { x: number; y: number };

async function clickAt(page: Page, p: P, mods: string[] = []) {
  await page.mouse.move(p.x, p.y);
  for (const k of mods) await page.keyboard.down(k);
  await page.mouse.down();
  await page.mouse.up();
  for (const k of mods.slice().reverse()) await page.keyboard.up(k);
}

async function finish(page: Page, height?: string) {
  await expect(page.getByTestId('height-input')).toBeVisible();
  if (height !== undefined) {
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(height);
  }
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('height-prompt')).toHaveCount(0);
}

/** Room A on the ground, then back in the top view with the draw box tool off. */
async function drawA(page: Page) {
  await topView(page);
  const m = await topMapping(page);
  await page.keyboard.press('b');
  await clickAt(page, m.at(m.g0.x - 8 * STEP, m.g0.y - 5 * STEP));
  await clickAt(page, m.at(m.g0.x + 6 * STEP, m.g0.y + 4 * STEP));
  await finish(page, '3');
  const [A] = await rooms(page);
  expect(A).toBeDefined();
  expect(A!.base).toBe(0);
  const top = await hook(page, (h) => ({ id: h.state().project.model.rooms[0]!.id }));
  await settled(page);
  const centre = (await page.evaluate(
    (id) => (window as unknown as HookWindow).__solid.screenPoint(id, 'top'),
    top.id,
  ))!;
  expect(centre).not.toBeNull();
  return { A: A!, centre, m };
}

/** The room added after the first `before`. */
const added = async (page: Page, before: number) => {
  const all = await rooms(page);
  expect(all).toHaveLength(before + 1);
  return all[before]!;
};

test.describe('draw box on the ground (T24)', () => {
  test('plain first press on a roof stacks; Alt on the first press draws on the ground (AC3)', async ({
    page,
  }) => {
    const errors = await load(page);
    const { A, centre, m } = await drawA(page);
    const roof = A.base + A.height;
    const d = 1.2 * m.pxPerStep;
    const drawn = await drawCount(page);

    // Plain: base is A's top.
    await page.keyboard.press('b');
    await clickAt(page, centre);
    await clickAt(page, { x: centre.x + d, y: centre.y + d });
    await finish(page, '2');
    const stacked = await added(page, 1);
    expect(stacked.base).toBeCloseTo(roof, 5);
    expect(await drawCount(page)).toBe(drawn + 1);
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => (await rooms(page)).length).toBe(1);

    // Alt: base 0, first corner at the ground point under the cursor.
    const ground = await groundAt(page, centre.x, centre.y);
    await page.keyboard.press('b');
    await clickAt(page, centre, ['Alt']);
    await clickAt(page, { x: centre.x + d, y: centre.y + d });
    await finish(page, '2');
    const onGround = await added(page, 1);
    expect(onGround.base).toBe(0);
    const g2 = await groundAt(page, centre.x + d, centre.y + d);
    expect(onGround.x).toBeCloseTo(Math.min(ground.x, g2.x), 5);
    expect(onGround.y).toBeCloseTo(Math.min(ground.y, g2.y), 5);
    expect(await drawCount(page)).toBe(drawn + 2);
    // One undo step removes exactly that box.
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => (await rooms(page)).length).toBe(1);
    expect(errors).toEqual([]);
  });

  test('an Alt press-and-drag draws a footprint and the camera does not move; Alt two clicks work (AC4)', async ({
    page,
  }) => {
    await load(page);
    const { centre, m } = await drawA(page);
    const d = 1.5 * m.pxPerStep;
    const cam = await cameraJson(page);

    await page.keyboard.press('b');
    await page.mouse.move(centre.x, centre.y);
    await page.keyboard.down('Alt');
    await page.mouse.down();
    await page.mouse.move(centre.x + d / 2, centre.y + d / 2, { steps: 5 });
    await page.mouse.move(centre.x + d, centre.y + d, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.up('Alt');
    await finish(page, '2');
    const dragged = await added(page, 1);
    expect(dragged.base).toBe(0);
    expect(dragged.width).toBeGreaterThan(0);
    expect(dragged.depth).toBeGreaterThan(0);
    expect(await cameraJson(page)).toBe(cam);

    await page.keyboard.press('b');
    await clickAt(page, { x: centre.x - d, y: centre.y - d }, ['Alt']);
    await page.keyboard.down('Alt');
    await clickAt(page, { x: centre.x - 2 * d, y: centre.y - 2 * d });
    await page.keyboard.up('Alt');
    await finish(page, '2');
    expect((await rooms(page))[2]!.base).toBe(0);
    expect(await cameraJson(page)).toBe(cam);
  });

  test('rebinding to Ctrl+Shift+Left through Preferences swaps the roles, and survives a reload (AC5)', async ({
    page,
  }) => {
    await load(page);
    await page.keyboard.press('o');
    await page.keyboard.press('p');
    await expect(page.getByTestId('preferences-dialog')).toBeVisible();
    await expect(page.getByTestId('chip-drawOnGround')).toHaveText(['Alt+Left×']);
    const area = page.getByTestId('capture-drawOnGround');
    await area.scrollIntoViewIfNeeded();
    const box = (await area.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.keyboard.down('Control');
    await page.keyboard.down('Shift');
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await page.keyboard.up('Control');
    await expect(page.getByTestId('chip-drawOnGround')).toHaveCount(2);
    await page.getByRole('button', { name: 'Remove Alt+Left from Draw box on the ground' }).click();
    await expect(page.getByTestId('chip-drawOnGround')).toHaveText(['Ctrl+Shift+Left×']);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByTestId('preferences-dialog')).toHaveCount(0);

    await page.reload();
    await expect(page.getByTestId('viewport')).toBeVisible();
    expect(await hook(page, (h) => h.state().prefs.gestures)).toEqual({
      drawOnGround: ['Ctrl+Shift+Left'],
    });
    await load(page);
    const { A, centre, m } = await drawA(page);
    const d = 1.2 * m.pxPerStep;

    await page.keyboard.press('b');
    await clickAt(page, centre, ['Control', 'Shift']);
    await clickAt(page, { x: centre.x + d, y: centre.y + d });
    await finish(page, '2');
    expect((await added(page, 1)).base).toBe(0);
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => (await rooms(page)).length).toBe(1);

    await page.keyboard.press('b');
    await clickAt(page, centre, ['Alt']);
    await clickAt(page, { x: centre.x + d, y: centre.y + d });
    await finish(page, '2');
    expect((await added(page, 1)).base).toBeCloseTo(A.base + A.height, 5);
  });

  test('after an Alt press the next shortcut still reaches the app (AC6, K17)', async ({
    page,
  }) => {
    await load(page);
    const { centre, m } = await drawA(page);
    const d = 1.2 * m.pxPerStep;

    // A finished Alt box, then Ctrl+Z undoes it.
    await page.keyboard.press('b');
    await clickAt(page, centre, ['Alt']);
    await clickAt(page, { x: centre.x + d, y: centre.y + d });
    await finish(page, '2');
    expect(await rooms(page)).toHaveLength(2);
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => (await rooms(page)).length).toBe(1);

    // An Alt press that is then abandoned with Esc: the next Ctrl+Z still undoes room A.
    await page.keyboard.press('b');
    await clickAt(page, centre, ['Alt']);
    await page.keyboard.press('Escape');
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => (await rooms(page)).length).toBe(0);
  });
});
