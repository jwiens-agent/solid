import { expect, test, type Page } from '@playwright/test';

// The hook is installed by src/testing/hook.ts; the e2e project does not see the app's types.
interface SurfaceInfo {
  id: string;
  roomId: string;
  face: string;
  type: { auto: string; effective: string; overridden: boolean };
  boundary: string;
  partners: { surfaceId: string; full: boolean }[];
}
interface RoomInfo {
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
  drawPreview(): { phase: string; preview: boolean };
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): { tool: string; project: { model: { rooms: RoomInfo[] } } };
  camera(): { animating: boolean };
  viewport(): { cursor?: { x: number; y: number } | null } | null;
  log(): { id: string; source: string; ran: boolean }[];
  surfaces(): { surfaces: SurfaceInfo[]; violations: string[] };
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
}
type HookWindow = Window & { __solid: Hook };

const STEP = 0.3048;
// Must match SURFACE_COLORS in src/canvas/sceneSync.ts.
const COLORS: Record<string, number[]> = {
  floor: [0x8d, 0x6e, 0x63],
  externalWall: [0x4a, 0x90, 0xd9],
  internalWall: [0x66, 0xbb, 0x6a],
  ceiling: [0xe6, 0xc3, 0x4a],
  roof: [0xd9, 0x53, 0x4f],
};

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const tool = (page: Page) => hook(page, (h) => h.state().tool);
const surfaces = (page: Page) => hook(page, (h) => h.surfaces());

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
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
}

async function view(page: Page, id: 'view.top' | 'view.bottom' | 'view.front' | 'view.left') {
  await hook(page, (h) => h.run('view.home'));
  await page.evaluate((v) => (window as unknown as HookWindow).__solid.run(v), id);
  await settled(page);
  // An empty model has nothing to frame, and zoomExtents would return to the home view.
  if ((await rooms(page)).length > 0) await hook(page, (h) => h.run('view.zoomExtents'));
  await settled(page);
}

async function canvasBox(page: Page) {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('no canvas');
  return box;
}

/** Ground metres under a page position, read from the app's own snapped cursor. */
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

/**
 * Ground metres to page pixels for the current (straight down) view, from three probes of the
 * app's own snapped cursor. A general 2x2 map, so it does not assume which way the axes point.
 */
async function topMapping(page: Page) {
  const box = await canvasBox(page);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const R = Math.min(box.width, box.height) / 3;
  const g0 = await groundAt(page, cx - R, cy - R);
  const gx = await groundAt(page, cx + R, cy - R);
  const gy = await groundAt(page, cx - R, cy + R);
  // ground = g0 + M * (pixel - p0); M columns are ground change per pixel along screen x and y.
  const m = [
    [(gx.x - g0.x) / (2 * R), (gy.x - g0.x) / (2 * R)],
    [(gx.y - g0.y) / (2 * R), (gy.y - g0.y) / (2 * R)],
  ] as const;
  const det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  const pxPerStep = ((2 * R) / Math.abs(gx.x - g0.x + gx.y - g0.y)) * STEP;
  return {
    pxPerStep,
    /** Page pixel of a ground point (metres). */
    at: (x: number, y: number) => {
      const dx = x - g0.x;
      const dy = y - g0.y;
      return {
        x: cx - R + (m[1][1] * dx - m[0][1] * dy) / det,
        y: cy - R + (-m[1][0] * dx + m[0][0] * dy) / det,
      };
    },
    /** A grid point near the middle of the view. */
    g0: {
      x: Math.round((g0.x + gx.x + gy.x) / 3 / STEP) * STEP,
      y: Math.round((g0.y + gx.y + gy.y) / 3 / STEP) * STEP,
    },
  };
}

async function clickAt(page: Page, p: { x: number; y: number }) {
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.up();
}

/** Replaces the focused height with real key presses (select all, then type). */
async function typeHeight(page: Page, text: string) {
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(text);
}

/** b, two clicks, a height and Enter. */
async function drawBox(
  page: Page,
  a: { x: number; y: number },
  b: { x: number; y: number },
  h?: string,
) {
  await page.keyboard.press('b');
  expect(await tool(page)).toBe('drawBox');
  await clickAt(page, a);
  await clickAt(page, b);
  await expect(page.getByTestId('height-input')).toBeVisible();
  if (h !== undefined) await typeHeight(page, h);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('height-prompt')).toHaveCount(0);
}

async function pixelAt(page: Page, p: { x: number; y: number }) {
  return page.getByTestId('viewport').evaluate((canvas: HTMLCanvasElement, pt) => {
    const gl = canvas.getContext('webgl2') as WebGL2RenderingContext;
    const r = canvas.getBoundingClientRect();
    const sx = gl.drawingBufferWidth / r.width;
    const sy = gl.drawingBufferHeight / r.height;
    const px = Math.round((pt.x - r.left) * sx);
    const py = Math.round(gl.drawingBufferHeight - (pt.y - r.top) * sy);
    const size = 5;
    const block = new Uint8Array(size * size * 4);
    gl.readPixels(px - 2, py - 2, size, size, gl.RGBA, gl.UNSIGNED_BYTE, block);
    const counts = new Map<string, number>();
    for (let i = 0; i < block.length; i += 4) {
      const key = `${block[i]},${block[i + 1]},${block[i + 2]}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '0,0,0';
    return best.split(',').map(Number);
  }, p);
}

const near = (got: number[], want: number[]) =>
  got.every((c, i) => Math.abs(c - (want[i] ?? 0)) <= 4);

test.describe('draw box (T11)', () => {
  test('b, two clicks and a height of 12 feet make one typed room (AC1)', async ({ page }) => {
    const errors = await load(page);
    await view(page, 'view.top');
    const m = await topMapping(page);
    expect(m.pxPerStep).toBeGreaterThan(3);
    const a = m.at(m.g0.x - 8 * STEP, m.g0.y - 5 * STEP);
    const b = m.at(m.g0.x + 6 * STEP, m.g0.y + 4 * STEP);
    const ga = await groundAt(page, a.x, a.y);
    const gb = await groundAt(page, b.x, b.y);

    await page.keyboard.press('b');
    expect(await tool(page)).toBe('drawBox');
    await clickAt(page, a);
    await clickAt(page, b);
    const input = page.getByTestId('height-input');
    await expect(input).toBeVisible();
    await expect(input).toBeFocused();
    await typeHeight(page, "12'");
    await page.keyboard.press('Enter');

    const list = await rooms(page);
    expect(list).toHaveLength(1);
    const r = list[0]!;
    expect(r.x).toBeCloseTo(Math.min(ga.x, gb.x), 5);
    expect(r.y).toBeCloseTo(Math.min(ga.y, gb.y), 5);
    expect(r.width).toBeCloseTo(Math.abs(gb.x - ga.x), 5);
    expect(r.depth).toBeCloseTo(Math.abs(gb.y - ga.y), 5);
    expect(r.width / STEP).toBeCloseTo(Math.round(r.width / STEP), 4); // snapped
    expect(r.width).toBeGreaterThan(0);
    expect(r.base).toBe(0);
    expect(r.height).toBe(3.6576);
    expect(await tool(page)).toBe('select');

    const s = await surfaces(page);
    expect(s.violations).toEqual([]);
    expect(s.surfaces).toHaveLength(6);
    const byFace = Object.fromEntries(s.surfaces.map((x) => [x.face, x]));
    expect(byFace.bottom).toMatchObject({ type: { effective: 'floor' }, boundary: 'ground' });
    expect(byFace.top).toMatchObject({ type: { effective: 'roof' }, boundary: 'outdoors' });
    for (const f of ['north', 'south', 'east', 'west']) {
      expect(byFace[f]).toMatchObject({
        type: { effective: 'externalWall' },
        boundary: 'outdoors',
      });
    }
    expect(errors).toEqual([]);
  });

  test('a room beside another makes both walls internal; one on a roof stacks (AC2)', async ({
    page,
  }) => {
    await load(page);
    await view(page, 'view.top');
    const m = await topMapping(page);
    const x0 = m.g0.x;
    const y0 = m.g0.y;
    // A: 10 x 8 steps. B: 6 x 8 steps against A's east wall.
    await drawBox(page, m.at(x0 - 8 * STEP, y0 - 4 * STEP), m.at(x0 + 2 * STEP, y0 + 4 * STEP));
    const [A0] = await rooms(page);
    // B starts clear of A (a press on its edge would pick the roof) and ends on A's east edge.
    const east = A0!.x + A0!.width;
    await drawBox(page, m.at(east + 6 * STEP, A0!.y), m.at(east, A0!.y + A0!.depth));
    const [A, B] = await rooms(page);
    expect(A!.x + A!.width).toBeCloseTo(B!.x, 5);

    let s = await surfaces(page);
    const get = (id: string) => s.surfaces.find((x) => x.id === id)!;
    expect(get(`${A!.id}:east`)).toMatchObject({
      type: { effective: 'internalWall' },
      boundary: 'surface',
    });
    expect(get(`${B!.id}:west`)).toMatchObject({
      type: { effective: 'internalWall' },
      boundary: 'surface',
    });
    expect(get(`${A!.id}:east`).partners.map((p) => p.surfaceId)).toEqual([`${B!.id}:west`]);
    expect(get(`${B!.id}:west`).partners.map((p) => p.surfaceId)).toEqual([`${A!.id}:east`]);
    expect(get(`${A!.id}:west`).type.effective).toBe('externalWall');
    expect(s.violations).toEqual([]);

    // Stack: start on A's roof. The top centre is where the first press lands.
    const centre = await page.evaluate(
      (id) => (window as unknown as HookWindow).__solid.screenPoint(id, 'top'),
      A!.id,
    );
    expect(centre).not.toBeNull();
    await drawBox(
      page,
      { x: centre!.x - 1.2 * m.pxPerStep, y: centre!.y - 1.2 * m.pxPerStep },
      { x: centre!.x + 1.2 * m.pxPerStep, y: centre!.y + 1.2 * m.pxPerStep },
      '8',
    );
    const all = await rooms(page);
    expect(all).toHaveLength(3);
    const U = all[2]!;
    expect(U.base).toBeCloseTo(A!.base + A!.height, 5);
    expect(U.x).toBeGreaterThanOrEqual(A!.x - 1e-6);
    expect(U.x + U.width).toBeLessThanOrEqual(A!.x + A!.width + 1e-6);

    s = await surfaces(page);
    expect(get(`${A!.id}:top`)).toMatchObject({
      type: { effective: 'ceiling' },
      boundary: 'surface',
    });
    expect(get(`${U.id}:bottom`)).toMatchObject({
      type: { effective: 'floor' },
      boundary: 'surface',
    });
    expect(get(`${A!.id}:top`).partners.map((p) => p.surfaceId)).toEqual([`${U.id}:bottom`]);
    expect(get(`${U.id}:bottom`).partners.map((p) => p.surfaceId)).toEqual([`${A!.id}:top`]);
    expect(get(`${U.id}:top`)).toMatchObject({ type: { effective: 'roof' }, boundary: 'outdoors' });
    expect(s.violations).toEqual([]);
  });

  test('every type shows its colour at the face centre (AC3)', async ({ page }) => {
    await load(page);
    // A (4 x 2), B (4 x 8) against A's east wall, U (1.5 x 2) on A's roof.
    const run = (args: unknown) =>
      page.evaluate((a) => (window as unknown as HookWindow).__solid.run('room.drawBox', a), args);
    await run({ x: 0, y: 0, width: 4, depth: 2, base: 0, height: 3 });
    await run({ x: 4, y: 0, width: 4, depth: 8, base: 0, height: 3 });
    await run({ x: 0, y: 0, width: 1.5, depth: 2, base: 3, height: 3 });
    const [A, B, U] = await rooms(page);
    const s = await surfaces(page);
    expect(s.violations).toEqual([]);
    const type = (id: string) => s.surfaces.find((x) => x.id === id)!.type.effective;

    const checks: {
      name: string;
      viewId: 'view.top' | 'view.bottom' | 'view.front' | 'view.left';
      room: RoomInfo;
      face: string;
      expected: string;
    }[] = [
      { name: 'roof', viewId: 'view.top', room: B!, face: 'top', expected: 'roof' },
      { name: 'ceiling', viewId: 'view.top', room: A!, face: 'top', expected: 'ceiling' },
      { name: 'floor', viewId: 'view.bottom', room: B!, face: 'bottom', expected: 'floor' },
      {
        name: 'externalWall',
        viewId: 'view.front',
        room: B!,
        face: 'south',
        expected: 'externalWall',
      },
      {
        name: 'internalWall',
        viewId: 'view.left',
        room: B!,
        face: 'west',
        expected: 'internalWall',
      },
    ];
    void U;
    for (const c of checks) {
      expect(type(`${c.room.id}:${c.face}`), c.name).toBe(c.expected);
      await view(page, c.viewId);
      // Re-read the face point and the pixel together until a frame with the final camera is shown.
      await expect
        .poll(
          async () => {
            const p = await page.evaluate(
              ([id, face]) => (window as unknown as HookWindow).__solid.screenPoint(id!, face!),
              [c.room.id, c.face],
            );
            if (!p) return 'no point';
            const px = await pixelAt(page, p);
            return near(px, COLORS[c.expected]!) ? 'ok' : `got ${px.join(',')}`;
          },
          { message: c.name, timeout: 10_000, intervals: [100, 200, 400] },
        )
        .toBe('ok');
    }
  });

  test('Esc cancels with no undo step; one draw is one undo step (AC4)', async ({ page }) => {
    await load(page);
    await view(page, 'view.top');
    const m = await topMapping(page);
    const a = m.at(m.g0.x - 4 * STEP, m.g0.y - 3 * STEP);
    const b = m.at(m.g0.x + 4 * STEP, m.g0.y + 3 * STEP);
    const undoRuns = () => hook(page, (h) => h.run('edit.undo').ran);

    // Esc after the first corner.
    await page.keyboard.press('b');
    await clickAt(page, a);
    await page.mouse.move(b.x, b.y);
    await page.keyboard.press('Escape');
    expect(await tool(page)).toBe('select');
    expect(await rooms(page)).toHaveLength(0);
    await page.mouse.move(a.x, a.y);
    await clickAt(page, b); // the select tool: draws nothing
    await expect(page.getByTestId('height-prompt')).toHaveCount(0);

    // Esc from the height field.
    await page.keyboard.press('b');
    await clickAt(page, a);
    await clickAt(page, b);
    await expect(page.getByTestId('height-input')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('height-prompt')).toHaveCount(0);
    expect(await tool(page)).toBe('select');
    expect(await rooms(page)).toHaveLength(0);
    expect(await undoRuns()).toBe(false);

    // One draw is one step.
    await drawBox(page, a, b, "12'");
    expect(await rooms(page)).toHaveLength(1);
    await page.keyboard.press('Control+z');
    expect(await rooms(page)).toHaveLength(0);
    await page.keyboard.press('Control+y');
    const back = await rooms(page);
    expect(back).toHaveLength(1);
    expect(back[0]!.height).toBe(3.6576);
    await page.keyboard.press('Control+z');
    expect(await rooms(page)).toHaveLength(0);
    expect(await undoRuns()).toBe(false);
  });

  test('a refused height keeps the prompt open and typed digits are not shortcuts', async ({
    page,
  }) => {
    await load(page);
    await view(page, 'view.top');
    const m = await topMapping(page);
    await page.keyboard.press('b');
    await clickAt(page, m.at(m.g0.x - 4 * STEP, m.g0.y - 3 * STEP));
    await clickAt(page, m.at(m.g0.x + 4 * STEP, m.g0.y + 3 * STEP));
    const input = page.getByTestId('height-input');
    await input.fill('');
    await page.keyboard.type('bv t');
    await expect(input).toHaveValue('bv t');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('height-error')).toBeVisible();
    expect(await rooms(page)).toHaveLength(0);
    expect(await tool(page)).toBe('drawBox');
    await input.fill('9');
    await page.keyboard.press('Enter');
    const list = await rooms(page);
    expect(list).toHaveLength(1);
    expect(list[0]!.height).toBeCloseTo(9 * STEP, 6);
  });

  test('the toolbar Draw box button does what b does (AC5)', async ({ page }) => {
    await load(page);
    await view(page, 'view.top');
    const m = await topMapping(page);
    const button = page.locator('[data-command="room.drawBox"]');
    await expect(button).toBeVisible();
    await button.click();
    expect(await tool(page)).toBe('drawBox');
    await clickAt(page, m.at(m.g0.x - 3 * STEP, m.g0.y - 3 * STEP));
    await clickAt(page, m.at(m.g0.x + 3 * STEP, m.g0.y + 3 * STEP));
    await page.keyboard.press('Enter');
    expect(await rooms(page)).toHaveLength(1);
    await page.keyboard.press('b');
    expect(await tool(page)).toBe('drawBox');
    const log = await hook(page, (h) => h.log().filter((e) => e.id === 'room.drawBox'));
    expect(log.map((e) => e.source)).toEqual(['toolbar', 'mouse', 'keyboard']);
    expect(log.every((e) => e.ran)).toBe(true);
  });

  test('toolbar Select after the first corner drops the gesture (M1)', async ({ page }) => {
    await load(page);
    await view(page, 'view.top');
    const m = await topMapping(page);
    await page.keyboard.press('b');
    await clickAt(page, m.at(m.g0.x - 4 * STEP, m.g0.y - 3 * STEP));
    const far = m.at(m.g0.x + 4 * STEP, m.g0.y + 3 * STEP);
    await page.mouse.move(far.x, far.y);
    expect(await hook(page, (h) => h.drawPreview())).toEqual({ phase: 'second', preview: true });
    await page.locator('[data-command="tool.select"]').click();
    expect(await tool(page)).toBe('select');
    expect(await hook(page, (h) => h.drawPreview())).toEqual({ phase: 'idle', preview: false });
    // b and one click must start a new first corner, not open the height prompt.
    await page.keyboard.press('b');
    await clickAt(page, m.at(m.g0.x + 4 * STEP, m.g0.y + 3 * STEP));
    await expect(page.getByTestId('height-prompt')).toHaveCount(0);
    expect(await hook(page, (h) => h.drawPreview().phase)).toBe('second');
    expect(await rooms(page)).toHaveLength(0);
  });

  test('toolbar Select in the height phase drops the prompt and adds no room (M1)', async ({
    page,
  }) => {
    await load(page);
    await view(page, 'view.top');
    const m = await topMapping(page);
    await page.keyboard.press('b');
    await clickAt(page, m.at(m.g0.x - 4 * STEP, m.g0.y - 3 * STEP));
    await clickAt(page, m.at(m.g0.x + 4 * STEP, m.g0.y + 3 * STEP));
    await expect(page.getByTestId('height-prompt')).toBeVisible();
    await page.locator('[data-command="tool.select"]').click();
    await expect(page.getByTestId('height-prompt')).toHaveCount(0);
    expect(await hook(page, (h) => h.drawPreview())).toEqual({ phase: 'idle', preview: false });
    expect(await rooms(page)).toHaveLength(0);
  });

  test('the legend lists the five surface types', async ({ page }) => {
    await load(page);
    await expect(page.getByTestId('legend').locator('li')).toHaveCount(5);
  });
});
