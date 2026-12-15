import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  clickAt,
  faceScreenPoint,
  pickSurface,
  runCommand,
  screenOf,
  selectionOf,
  setView,
  type Pt,
  type World,
} from './helpers/canvas';

// T33 (P2-R3, P2-4): the orthographic projection and its preference. Real mouse and keyboard
// input, in both browsers. Waits poll observable state with a bound; nothing sleeps (D48).
// The first describe shares one page load, as the second does for its own model.

interface Vec {
  x: number;
  y: number;
  z: number;
}
interface CameraInfo {
  position: Vec;
  target: Vec;
  animating: boolean;
  projection: 'perspective' | 'orthographic';
}
interface Room {
  id: string;
  base: number;
  x: number;
  y: number;
  width: number;
  depth: number;
  height: number;
}
interface Hook {
  state(): {
    project: { model: { rooms: Room[] } };
    prefs: { projection: string };
    selection: { kind: string; roomId: string; face?: string }[];
    mode: { kind: string };
  };
  camera(): CameraInfo;
  viewport(): { frames: number; cube?: { regions: Record<string, Pt | null> } } | null;
  ghost(): { bounds: { min: Vec; max: Vec } } | null;
  dragPreview(): { roomId: string; face: string; distance: number } | null;
}
type HookWindow = Window & { __solid: Hook };

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const camera = (page: Page) => hook(page, (h) => h.camera());
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const projectionNow = (page: Page) => hook(page, (h) => h.camera().projection);
const settled = (page: Page) =>
  expect.poll(() => hook(page, (h) => h.camera().animating), { timeout: 10_000 }).toBe(false);
const dist = (c: CameraInfo) =>
  Math.hypot(c.position.x - c.target.x, c.position.y - c.target.y, c.position.z - c.target.z);
const near = (a: Pt, b: Pt, px: number) => Math.hypot(a.x - b.x, a.y - b.y) <= px;

const room = (id: string, x: number, y: number, w = 4, d = 3, h = 3) => ({
  id,
  name: id,
  x,
  y,
  width: w,
  depth: d,
  base: 0,
  height: h,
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

async function loadModel(page: Page, text: string, count: number): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
  await runCommand(page, 'file.open', { text });
  await expect.poll(async () => (await rooms(page)).length).toBe(count);
  await runCommand(page, 'view.zoomExtents');
  await settled(page);
}

const toggle = (page: Page) => page.locator('[data-command="view.toggleProjection"]');

async function setProjection(page: Page, want: 'perspective' | 'orthographic') {
  if ((await projectionNow(page)) !== want) await toggle(page).click();
  await expect.poll(() => projectionNow(page)).toBe(want);
}

async function drag(
  page: Page,
  button: 'left' | 'middle' | 'right',
  modifiers: string[],
  delta: { dx: number; dy: number },
) {
  const box = (await page.getByTestId('viewport').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  for (const m of modifiers) await page.keyboard.down(m);
  await page.mouse.down({ button });
  await page.mouse.move(x + delta.dx / 2, y + delta.dy / 2, { steps: 4 });
  await page.mouse.move(x + delta.dx, y + delta.dy, { steps: 4 });
  await page.mouse.up({ button });
  for (const m of modifiers.slice().reverse()) await page.keyboard.up(m);
}

// A and B side by side; F directly behind A (+y), so from the front A hides F.
const MODEL = [room('A', 0, 0), room('B', 10, 0), room('F', 0, 10)];
const CORNERS = (rs: Room[]): World[] => {
  const xs = [Math.min(...rs.map((r) => r.x)), Math.max(...rs.map((r) => r.x + r.width))];
  const ys = [Math.min(...rs.map((r) => r.y)), Math.max(...rs.map((r) => r.y + r.depth))];
  const zs = [0, Math.max(...rs.map((r) => r.height))];
  return xs.flatMap((x) => ys.flatMap((y) => zs.map((z) => ({ x, y, z }))));
};

test.describe('orthographic projection (T33)', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page;
  const errors: string[] = [];

  test.beforeAll(async ({ browser }, info) => {
    page = await browser.newPage({ baseURL: info.project.use.baseURL });
    page.on('pageerror', (e) => errors.push(e.message));
    await loadModel(page, fileText(MODEL), MODEL.length);
  });
  test.afterAll(async () => {
    expect(errors).toEqual([]);
    await page.close();
  });

  test('the toolbar button and Ctrl+Shift+O toggle the projection (AC1, AC4)', async () => {
    await expect(toggle(page)).toHaveText('Perspective');
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
    await toggle(page).click();
    await expect.poll(() => projectionNow(page)).toBe('orthographic');
    await expect(toggle(page)).toHaveText('Orthographic');
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Control+Shift+O');
    await expect.poll(() => projectionNow(page)).toBe('perspective');
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Control+Shift+O');
    await expect.poll(() => projectionNow(page)).toBe('orthographic');
  });

  test('the switch is at once and keeps the target and the scale there (D61, Q27)', async () => {
    await setProjection(page, 'perspective');
    await runCommand(page, 'view.home');
    await settled(page);
    const before = await camera(page);
    const target = before.target;
    // A point 2 m from the target across the view (perpendicular to it), so the pixel span is the
    // scale at the target and perspective foreshortening does not enter.
    const d = { x: target.x - before.position.x, y: target.y - before.position.y };
    const l = Math.hypot(d.x, d.y);
    const ground = { x: target.x, y: target.y, z: target.z };
    const side = { x: target.x - (2 * d.y) / l, y: target.y + (2 * d.x) / l, z: target.z };
    const a0 = await screenOf(page, ground);
    const b0 = await screenOf(page, side);
    await toggle(page).click();
    await expect.poll(() => projectionNow(page)).toBe('orthographic');
    const after = await camera(page);
    expect(after.animating).toBe(false); // no animation: one step, not a flight
    expect(after.target).toEqual(before.target);
    expect(dist(after)).toBeCloseTo(dist(before), 6);
    // The target stays where it was and a 2 m step beside it spans the same pixels (within 1 px).
    const a1 = await screenOf(page, ground);
    const b1 = await screenOf(page, side);
    expect(near(a1, a0, 1)).toBe(true);
    expect(
      Math.abs(Math.hypot(b1.x - a1.x, b1.y - a1.y) - Math.hypot(b0.x - a0.x, b0.y - a0.y)),
    ).toBeLessThan(1);
  });

  test('pan, orbit, wheel with and without Ctrl, and Ctrl+middle zoom work in ortho (AC2)', async () => {
    await setProjection(page, 'orthographic');
    await runCommand(page, 'view.home');
    await settled(page);
    const start = await camera(page);
    await drag(page, 'middle', [], { dx: 100, dy: 60 });
    const panned = await camera(page);
    expect(
      Math.hypot(panned.target.x - start.target.x, panned.target.y - start.target.y),
    ).toBeGreaterThan(0.1);

    await drag(page, 'middle', ['Shift'], { dx: 100, dy: 40 });
    const orbited = await camera(page);
    expect(
      Math.hypot(
        orbited.position.x - panned.position.x,
        orbited.position.y - panned.position.y,
        orbited.position.z - panned.position.z,
      ),
    ).toBeGreaterThan(0.1);
    expect(dist(orbited)).toBeCloseTo(dist(panned), 4);

    const box = (await page.getByTestId('viewport').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 20);
    const d0 = dist(await camera(page));
    await page.mouse.wheel(0, -200);
    await expect.poll(async () => dist(await camera(page))).toBeLessThan(d0);
    const d1 = dist(await camera(page));
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, 300);
    await page.keyboard.up('Control');
    await expect.poll(async () => dist(await camera(page))).toBeGreaterThan(d1);

    const d2 = dist(await camera(page));
    await drag(page, 'middle', ['Control'], { dx: 0, dy: -80 });
    expect(dist(await camera(page))).toBeLessThan(d2 - 0.05);
    expect(await projectionNow(page)).toBe('orthographic');
  });

  for (const projection of ['perspective', 'orthographic'] as const) {
    test(`zoom to cursor keeps the ground point under the cursor within 1 px (${projection})`, async () => {
      await setProjection(page, projection);
      await runCommand(page, 'view.home');
      await settled(page);
      const world = { x: 3, y: 5, z: 0 };
      const p = await screenOf(page, world);
      await page.mouse.move(p.x, p.y);
      const d0 = dist(await camera(page));
      await page.mouse.wheel(0, -400);
      await expect.poll(async () => dist(await camera(page))).toBeLessThan(d0 - 0.2);
      await expect
        .poll(async () => near(await screenOf(page, world), p, 1), { timeout: 10_000 })
        .toBe(true);
      await page.mouse.wheel(0, 700);
      await expect.poll(async () => dist(await camera(page))).toBeGreaterThan(d0 - 0.2);
      await expect
        .poll(async () => near(await screenOf(page, world), p, 1), { timeout: 10_000 })
        .toBe(true);
    });
  }

  test('zoom extents keeps all 8 corners on screen, and the orbit cube still turns the view (AC2)', async () => {
    const rs = await rooms(page);
    for (const projection of ['perspective', 'orthographic'] as const) {
      await setProjection(page, projection);
      await runCommand(page, 'view.home');
      await settled(page);
      await runCommand(page, 'view.zoomExtents');
      await settled(page);
      const box = (await page.getByTestId('viewport').boundingBox())!;
      for (const c of CORNERS(rs)) {
        const p = await screenOf(page, c);
        expect(p.x, `${projection} ${JSON.stringify(c)}`).toBeGreaterThan(box.x);
        expect(p.x).toBeLessThan(box.x + box.width);
        expect(p.y).toBeGreaterThan(box.y);
        expect(p.y).toBeLessThan(box.y + box.height);
      }
      await page.screenshot({ path: `docs/tasks/t_ec85122e/${projection}.png` });
    }
    // The cube keeps its own camera: a click on its Top region looks straight down in ortho.
    await expect
      .poll(() => hook(page, (h) => h.viewport()?.cube?.regions['0,0,1'] ?? null))
      .not.toBeNull();
    const p = (await hook(page, (h) => h.viewport()!.cube!.regions['0,0,1']))!;
    const box = (await page.getByTestId('viewport').boundingBox())!;
    await page.mouse.click(box.x + p.x, box.y + p.y);
    await settled(page);
    const c = await camera(page);
    expect(c.projection).toBe('orthographic');
    expect(Math.hypot(c.position.x - c.target.x, c.position.y - c.target.y)).toBeLessThan(1e-4);
    expect(c.position.z).toBeGreaterThan(c.target.z);
  });

  test('Frame selection (view.orbitToSelection) frames the selection in ortho (AC5)', async () => {
    await setProjection(page, 'orthographic');
    await setView(page, 'front');
    await runCommand(page, 'view.zoomExtents');
    await settled(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await pickSurface(page, 'A', 'south');
    const a = (await rooms(page)).find((r) => r.id === 'A')!;
    const before = (await camera(page)).target;
    await runCommand(page, 'view.orbitToSelection');
    await settled(page);
    expect((await camera(page)).projection).toBe('orthographic');
    const after = (await camera(page)).target;
    expect(Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z)).toBeGreaterThan(
      0.01,
    );
    const box = (await page.getByTestId('viewport').boundingBox())!;
    for (const corner of CORNERS([a])) {
      const p = await screenOf(page, corner);
      expect(p.x, JSON.stringify(corner)).toBeGreaterThan(box.x);
      expect(p.x).toBeLessThan(box.x + box.width);
      expect(p.y).toBeGreaterThan(box.y);
      expect(p.y).toBeLessThan(box.y + box.height);
    }
  });

  test('picking is right in the six named views and an oblique view (AC3)', async () => {
    await setProjection(page, 'orthographic');
    // [view, room, face]: the room named is the nearest one in that view.
    const cases: [
      'home' | 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right',
      string,
      string,
    ][] = [
      ['top', 'A', 'top'],
      ['bottom', 'A', 'bottom'],
      ['front', 'A', 'south'],
      ['back', 'F', 'north'],
      ['left', 'A', 'west'],
      ['right', 'B', 'east'],
      ['home', 'A', 'south'],
    ];
    for (const [view, roomId, face] of cases) {
      await setView(page, view);
      await runCommand(page, 'view.zoomExtents');
      await settled(page);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await pickSurface(page, roomId, face);
      expect(await selectionOf(page), view).toEqual([{ kind: 'surface', roomId, face }]);
    }
  });

  test('a nearer room in front wins: two rooms on one pixel in the front view (AC3)', async () => {
    await setProjection(page, 'orthographic');
    await setView(page, 'front');
    await runCommand(page, 'view.zoomExtents');
    await settled(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    const a = await faceScreenPoint(page, 'A', 'south');
    const f = await faceScreenPoint(page, 'F', 'south');
    expect(near(a, f, 1)).toBe(true); // the same pixel: in perspective F would sit higher up
    await clickAt(page, a);
    const sel = await selectionOf(page);
    expect(sel.length).toBe(1);
    expect(sel[0]!.roomId).toBe('A');
  });

  test('a box draws in the ortho top view (AC3)', async () => {
    await setProjection(page, 'orthographic');
    await setView(page, 'top');
    await runCommand(page, 'view.zoomExtents');
    await settled(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    const before = (await rooms(page)).length;
    await page.keyboard.press('b');
    const a = await screenOf(page, { x: 5, y: 5, z: 0 });
    const b = await screenOf(page, { x: 9, y: 8, z: 0 });
    await clickAt(page, a);
    await clickAt(page, b);
    await expect(page.getByTestId('height-input')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('height-prompt')).toHaveCount(0);
    const rs = await rooms(page);
    expect(rs).toHaveLength(before + 1);
    const made = rs[rs.length - 1]!;
    expect(Math.abs(made.x - 5)).toBeLessThan(0.31);
    expect(Math.abs(made.y - 5)).toBeLessThan(0.31);
    expect(Math.abs(made.width - 4)).toBeLessThan(0.62);
    expect(Math.abs(made.depth - 3)).toBeLessThan(0.62);
    await runCommand(page, 'edit.undo');
    expect(await rooms(page)).toHaveLength(before);
  });

  test('a surface drags and a paste ghost follows the cursor in ortho (AC3)', async () => {
    await setProjection(page, 'orthographic');
    await setView(page, 'home');
    await runCommand(page, 'view.zoomExtents');
    await settled(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    // Drag A's south wall one metre out. South is -y, so aim along the line from the north wall.
    await pickSurface(page, 'A', 'south');
    const south = await faceScreenPoint(page, 'A', 'south');
    const out = await screenOf(page, { x: 2, y: -1.2192, z: 1.5 }); // 4 steps out
    await page.mouse.move(south.x, south.y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(
        south.x + ((out.x - south.x) * i) / 8,
        south.y + ((out.y - south.y) * i) / 8,
      );
    }
    const preview = await hook(page, (h) => h.dragPreview());
    expect(preview).toMatchObject({ roomId: 'A', face: 'south' });
    expect(preview!.distance).toBeGreaterThan(0.9);
    await page.mouse.up();
    const a = (await rooms(page)).find((r) => r.id === 'A')!;
    expect(a.depth).toBeGreaterThan(3.9);
    await runCommand(page, 'edit.undo');
    expect((await rooms(page)).find((r) => r.id === 'A')!.depth).toBe(3);

    // The paste ghost: copy A, preview at the cursor, and move across the ground.
    await page.keyboard.press('s');
    await page.keyboard.press('r');
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+Shift+v');
    await expect.poll(() => hook(page, (h) => h.state().mode.kind)).toBe('pastePreview');
    const p1 = await screenOf(page, { x: 4, y: 5, z: 0 });
    const p2 = await screenOf(page, { x: 10, y: 5, z: 0 });
    const seen: number[] = [];
    for (const p of [p1, p2]) {
      await page.mouse.move(p.x, p.y);
      await expect
        .poll(async () => {
          const g = await hook(page, (h) => h.ghost());
          return g !== null && (seen.length === 0 || g.bounds.min.x !== seen[0]);
        })
        .toBe(true);
      seen.push((await hook(page, (h) => h.ghost()))!.bounds.min.x);
    }
    // The cursor moved 6 m along the ground; the ghost followed by about that much (grid 0.3 m).
    expect(Math.abs(seen[1]! - seen[0]! - 6)).toBeLessThan(0.7);
    await page.keyboard.press('Escape');
    await expect.poll(() => hook(page, (h) => h.state().mode.kind)).toBe('idle');
  });

  test('the choice survives a reload and is not in the saved project (AC1, D62)', async () => {
    await setProjection(page, 'orthographic');
    await expect
      .poll(() =>
        page.evaluate(() => {
          const raw = Object.entries(localStorage).find(([k]) => k.startsWith('solid.prefs'));
          return raw ? (JSON.parse(raw[1]) as { projection?: string; version?: number }) : null;
        }),
      )
      .toMatchObject({ projection: 'orthographic', version: 1 });
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-command="file.save"]').click(),
    ]);
    const saved = readFileSync((await download.path())!, 'utf8');
    expect(saved).not.toMatch(/projection|orthographic/i);
    await page.reload();
    await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
    await expect.poll(() => projectionNow(page)).toBe('orthographic');
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
    await setProjection(page, 'perspective'); // leave the preference clean
  });
});

test.describe('ortho clipping and scale (R-P2-3)', () => {
  test('a 0.3 m room picks in ortho, and the 50-room fixture draws and picks in both', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await loadModel(page, fileText([room('tiny', 0, 0, 0.3, 0.3, 0.3)]), 1);
    await setProjection(page, 'orthographic');
    await setView(page, 'front');
    await runCommand(page, 'view.zoomExtents');
    await settled(page);
    await pickSurface(page, 'tiny', 'south');
    expect(await selectionOf(page)).toEqual([{ kind: 'surface', roomId: 'tiny', face: 'south' }]);

    const text = readFileSync('e2e/fixtures/rooms-50.solid.json', 'utf8');
    const n = (JSON.parse(text) as { rooms: unknown[] }).rooms.length;
    await runCommand(page, 'file.open', { text, discard: true });
    await expect.poll(async () => (await rooms(page)).length).toBe(n);
    for (const projection of ['orthographic', 'perspective'] as const) {
      await setProjection(page, projection);
      await runCommand(page, 'view.zoomExtents');
      await settled(page);
      const frames0 = (await hook(page, (h) => h.viewport()!.frames)) as number;
      await drag(page, 'middle', ['Shift'], { dx: 80, dy: 30 });
      await expect
        .poll(async () => ((await hook(page, (h) => h.viewport()!.frames)) as number) > frames0)
        .toBe(true);
      // The highest room: nothing is above it, so its top is what a top view shows.
      const first = (await rooms(page))
        .slice()
        .sort((a, b) => b.base + b.height - (a.base + a.height))[0]!;
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await runCommand(page, 'view.top');
      await settled(page);
      await runCommand(page, 'view.zoomExtents');
      await settled(page);
      await pickSurface(page, first.id, 'top');
    }
    expect(errors).toEqual([]);
  });
});
