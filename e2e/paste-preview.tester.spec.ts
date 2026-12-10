import { expect, test, type Page } from '@playwright/test';

// T15b tester cases (Tab cycle, exact offsets, Esc twice).
// Setup goes through file.open and the hook; the behaviour under test uses keys, the mouse and
// the toolbar.

interface Room {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  base: number;
  height: number;
}
interface Ghost {
  strategy: string;
  state: { side?: string; at?: { x: number; y: number } | null };
  offset: { x: number; y: number; z: number };
  bounds: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } };
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): {
    project: { model: { rooms: Room[] }; settings: { gridSize: number } };
    mode: { kind: string };
    selection: { kind: string; roomId: string; face?: string }[];
  };
  log(): { id: string; source: string; ran: boolean; reason?: string }[];
  ghost(): Ghost | null;
  dragPreview(): unknown;
  surfaces(): {
    surfaces: {
      roomId?: string;
      face?: string;
      boundary?: string;
      type?: { effective: string };
      partners?: unknown[];
    }[];
    violations: string[];
  };
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
  camera(): { animating: boolean };
  viewport(): { frames: number } | null;
}
type HookWindow = Window & { __solid: Hook };
type Pt = { x: number; y: number };

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const selection = (page: Page) => hook(page, (h) => h.state().selection);
const mode = (page: Page) => hook(page, (h) => h.state().mode.kind);
const ghost = (page: Page) => hook(page, (h) => h.ghost());

const room = (id: string, x: number, y: number, depth = 3) => ({
  id,
  name: id,
  x,
  y,
  width: 4,
  depth,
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

/** Selects room A (a real click on its wall, then `s r`) and copies it with Ctrl+C. */
async function copyRoom(page: Page, id = 'A'): Promise<void> {
  const p = await pointOf(page, id, 'south');
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.up();
  await page.keyboard.press('s');
  await page.keyboard.press('r');
  expect(await selection(page)).toEqual([{ kind: 'room', roomId: id }]);
  await page.keyboard.press('Control+c');
  expect(await hook(page, (h) => h.log()).then((l) => l.some((e) => e.id === 'edit.copy'))).toBe(
    true,
  );
}

const ONE = [room('A', 0, 0)];

test.describe('paste previews (T15b tester)', () => {
  test('Tab cycles the six sides and Shift+Tab goes back; ghost offset is exact; placing is one undo', async ({
    page,
  }) => {
    await load(page, ONE);
    await copyRoom(page);
    await page.keyboard.type('pa');
    await expect.poll(() => mode(page)).toBe('pastePreview');
    const side = async () => (await ghost(page))!.state.side;
    expect(await side()).toBe('right');
    const seen: (string | undefined)[] = [];
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      seen.push(await side());
    }
    expect(seen).toEqual(['back', 'left', 'front', 'above', 'below']);
    await page.keyboard.press('Shift+Tab');
    expect(await side()).toBe('above');
    await page.keyboard.press('Shift+Tab');
    expect(await side()).toBe('front');
    await page.keyboard.press('ArrowLeft');
    expect(await side()).toBe('left');
    const g = (await ghost(page))!;
    expect(g.offset.x).toBeCloseTo(-4, 6);
    expect(g.offset.y).toBeCloseTo(0, 6);
    expect(await rooms(page)).toHaveLength(1);
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await rooms(page)).length).toBe(2);
    const copy = (await rooms(page)).find((r) => r.id !== 'A')!;
    expect(copy.x).toBeCloseTo(-4, 6);
    expect(copy.base).toBe(0);
    expect(await mode(page)).toBe('idle');
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await rooms(page)).length).toBe(1);
  });

  test('Esc cancels a paste-adjacent preview; a second Esc changes nothing', async ({ page }) => {
    await load(page, ONE);
    await copyRoom(page);
    await page.keyboard.type('pa');
    await expect.poll(() => mode(page)).toBe('pastePreview');
    await page.keyboard.press('Escape');
    await expect.poll(() => mode(page)).toBe('idle');
    expect(await ghost(page)).toBeNull();
    expect(await rooms(page)).toHaveLength(1);
    await page.keyboard.press('Escape');
    expect(await mode(page)).toBe('idle');
  });
});
