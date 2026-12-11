import { expect, test, type Page } from '@playwright/test';

// T28 (D47): a press on the canvas takes the keyboard focus away from a control outside the
// viewport. Real mouse and keyboard input in both browsers. Canvas reads poll (§3.7, D48).

interface Room {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  height: number;
  typeOverrides: Record<string, string>;
}
interface SelItem {
  kind: string;
  roomId: string;
  face?: string;
}
interface LogEntry {
  id: string;
  source: string;
  ran: boolean;
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean };
  state(): { selection: SelItem[]; tool: string; project: { model: { rooms: Room[] } } };
  log(): LogEntry[];
  camera(): { animating: boolean };
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
  viewport(): { frames: number; cursor?: { x: number; y: number } | null } | null;
  drawPreview(): { phase: string; preview: boolean };
}
type HookWindow = Window & { __solid: Hook };
type Pt = { x: number; y: number };

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const selection = (page: Page) => hook(page, (h) => h.state().selection);
const log = (page: Page) => hook(page, (h) => h.log());
const activeTag = (page: Page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return a ? a.tagName.toLowerCase() : null;
  });

const room = (id: string, x: number, y: number) => ({
  id,
  name: id,
  x,
  y,
  width: 4,
  depth: 3,
  base: 0,
  height: 3,
  typeOverrides: {},
});

const fileText = (rs: unknown[]) =>
  JSON.stringify({
    format: 'solid-project',
    schemaVersion: 1,
    units: 'IP',
    gridSize: 0.3048,
    snap: true,
    northAngle: 0,
    site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
    rooms: rs,
  });

async function load(page: Page, rs: unknown[]): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
  await page.evaluate(
    (t) => (window as unknown as HookWindow).__solid.run('file.open', { text: t }),
    fileText(rs),
  );
  await expect.poll(async () => (await rooms(page)).length).toBe(rs.length);
  await hook(page, (h) => h.run('view.zoomExtents'));
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
}

async function pointOf(page: Page, id: string, face: string): Promise<Pt> {
  const box = (await page.getByTestId('viewport').boundingBox())!;
  let p: Pt | null = null;
  await expect
    .poll(async () => {
      p = await page.evaluate(
        ([r, f]) => (window as unknown as HookWindow).__solid.screenPoint(r!, f!),
        [id, face],
      );
      return p !== null && p.x > box.x && p.x < box.x + box.width;
    })
    .toBe(true);
  return p!;
}

/** Moves the mouse and waits until the app has a cursor point (D48: moves again on null). */
async function moveTo(page: Page, p: Pt): Promise<void> {
  await page.mouse.move(p.x, p.y);
  await expect
    .poll(
      async () => {
        const c = await hook(page, (h) => h.viewport()?.cursor ?? null);
        if (!c) await page.mouse.move(p.x, p.y);
        return c !== null;
      },
      { timeout: 10_000 },
    )
    .toBe(true);
}

async function clickAt(page: Page, p: Pt): Promise<void> {
  await moveTo(page, p);
  await page.mouse.down();
  await page.mouse.up();
}

/** Real click on a wall of a room; the surface is selected. */
async function clickWall(page: Page, id: string, face: string): Promise<void> {
  await clickAt(page, await pointOf(page, id, face));
  await expect.poll(() => selection(page)).toEqual([{ kind: 'surface', roomId: id, face }]);
}

const nudgeRuns = async (page: Page) =>
  (await log(page)).filter((e) => e.id === 'nudge.right' && e.source === 'keyboard' && e.ran);

const TWO = [room('A', 0, 0), room('B', 10, 0)];

test.describe('canvas focus (T28, D47)', () => {
  test('AC1: a canvas click takes the keys back from the surface type list', async ({ page }) => {
    await load(page, TWO);
    await hook(page, (h) => h.run('selection.selectSurface', { roomId: 'A', face: 'east' }));
    const type = page.getByTestId('surface-type');
    await type.focus();
    await expect(type).toBeFocused();
    const before = await rooms(page);

    // Another wall of the same room: the list stays mounted, so only the blur can free the keys.
    await clickWall(page, 'A', 'south');

    // The list gave up the focus, and its value did not change.
    await expect(type).not.toBeFocused();
    expect(['body', 'canvas']).toContain(await activeTag(page));
    expect((await rooms(page)).map((r) => r.typeOverrides)).toEqual(
      before.map((r) => r.typeOverrides),
    );

    // ArrowRight now runs the nudge it is bound to: one new keyboard entry, and A's south wall is pushed.
    const runs0 = (await nudgeRuns(page)).length;
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await nudgeRuns(page)).length).toBe(runs0 + 1);
    await expect.poll(async () => (await rooms(page))[0]).not.toEqual(before[0]);
    expect((await rooms(page))[1]).toEqual(before[1]);
    expect((await rooms(page)).map((r) => r.typeOverrides)).toEqual(
      before.map((r) => r.typeOverrides),
    );
    expect(await selection(page)).toEqual([{ kind: 'surface', roomId: 'A', face: 'south' }]);
  });

  test('AC1: a typed Inspector width commits once on the click, then arrows nudge', async ({
    page,
  }) => {
    await load(page, TWO);
    await hook(page, (h) => h.run('selection.selectSurface', { roomId: 'A', face: 'south' }));
    await hook(page, (h) => h.run('selection.selectRoom'));
    await expect.poll(() => selection(page)).toEqual([{ kind: 'room', roomId: 'A' }]);
    const width = page.getByTestId('field-room.width');
    await width.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('6');
    const bBefore = (await rooms(page))[1]!;

    await clickWall(page, 'B', 'south');

    // 6 ft committed for A, once. The field is no longer focused.
    await expect.poll(async () => (await rooms(page))[0]!.width).toBeCloseTo(1.8288, 5);
    await expect(width).not.toBeFocused();
    expect(['body', 'canvas']).toContain(await activeTag(page));
    expect((await rooms(page))[1]).toEqual(bBefore);

    const runs0 = (await nudgeRuns(page)).length;
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await nudgeRuns(page)).length).toBe(runs0 + 1);
    await expect.poll(async () => (await rooms(page))[1]).not.toEqual(bBefore);

    // One undo step for the field: the first undo reverts the nudge, the second the width.
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await rooms(page))[1]).toEqual(bBefore);
    expect((await rooms(page))[0]!.width).toBeCloseTo(1.8288, 5);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await rooms(page))[0]!.width).toBe(4);
    expect((await rooms(page)).length).toBe(2);
  });

  test('AC2: a focused toolbar button loses the focus to a canvas click; Enter runs nothing', async ({
    page,
  }) => {
    await load(page, TWO);
    // Tab from the page to the first toolbar button.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    let commandId: string | null = null;
    for (let i = 0; i < 40 && commandId === null; i++) {
      await page.keyboard.press('Tab');
      commandId = await page.evaluate(
        () =>
          document.activeElement?.closest('[data-command]')?.getAttribute('data-command') ?? null,
      );
    }
    expect(commandId, 'Tab reaches a toolbar button').not.toBeNull();
    expect(await page.evaluate(() => document.querySelector('dialog, [role="dialog"]'))).toBeNull();

    await clickWall(page, 'B', 'south');
    expect(await activeTag(page)).not.toBe('button');
    expect(
      await page.evaluate(() => document.activeElement?.closest('[data-command]') ?? null),
    ).toBeNull();
    expect(['body', 'canvas']).toContain(await activeTag(page));

    const count = (await log(page)).filter((e) => e.id === commandId).length;
    await page.keyboard.press('Enter');
    // Give a (wrongly) triggered click time to run before checking that nothing did.
    await page.waitForTimeout(300);
    expect((await log(page)).filter((e) => e.id === commandId).length).toBe(count);
  });

  test('AC3: the height prompt keeps its focus rule; a canvas click acts as before T28', async ({
    page,
  }) => {
    await load(page, []);
    await hook(page, (h) => h.run('view.top'));
    await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
    const box = (await page.getByTestId('viewport').boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const R = Math.min(box.width, box.height) / 4;

    await page.keyboard.press('b');
    expect(await hook(page, (h) => h.state().tool)).toBe('drawBox');
    await clickAt(page, { x: cx - R, y: cy - R });
    await clickAt(page, { x: cx + R, y: cy + R });
    const input = page.getByTestId('height-input');
    await expect(input).toBeVisible();
    await expect(input).toBeFocused();

    // Watch the field. The new rule would blur it before the tool runs, while the draw phase is
    // still 'height'; the blur from the prompt closing comes after the phase has changed.
    await page.evaluate(() => {
      const el = document.querySelector('[data-testid="height-input"]')!;
      const w = window as unknown as { __blurWhileConnected: number; __solid: Hook };
      w.__blurWhileConnected = 0;
      el.addEventListener('blur', () => {
        if (w.__solid.drawPreview().phase === 'height') w.__blurWhileConnected++;
      });
    });

    // On main a click on the canvas in the height phase confirms the typed height: one room,
    // the prompt closed, the draw state idle.
    await clickAt(page, { x: cx, y: cy + R * 1.5 });
    await expect(page.getByTestId('height-prompt')).toHaveCount(0);
    await expect.poll(async () => (await rooms(page)).length).toBe(1);
    expect(await hook(page, (h) => h.drawPreview().phase)).toBe('idle');
    expect(
      await page.evaluate(
        () => (window as unknown as { __blurWhileConnected: number }).__blurWhileConnected,
      ),
    ).toBe(0);
  });
});
