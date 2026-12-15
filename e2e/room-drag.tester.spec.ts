import { expect, test, type Page } from '@playwright/test';
import {
  clickEmpty,
  dragOnCanvas,
  faceScreenPoint,
  pickRoom,
  runCommand,
  setView,
  type Pt,
} from './helpers/canvas';

// Tester cases for T34 (AC5), real mouse and keyboard input in Chromium. Adds what room-drag.spec.ts
// leaves out: the back, left and bottom views, Q22 in every straight-on view and both projections,
// and the oblique message once per drag over two drags. One page load; waits poll with a bound.

interface Room {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  base: number;
  height: number;
}
interface Hook {
  state(): { project: { model: { rooms: Room[] }; settings: { gridSize: number } } };
  camera(): { projection: string; animating: boolean };
  probe(name: string, ...args: unknown[]): unknown;
  viewport(): { frames: number } | null;
}
type HookWindow = Window & { __solid: Hook };
const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const getA = async (page: Page) => (await rooms(page)).find((r) => r.id === 'A')!;
const notices = (page: Page) =>
  page.evaluate(
    () =>
      ((window as unknown as HookWindow).__solid.probe('roomDrag') as { notices: number }).notices,
  );
const onGrid = (v: number, g: number) => Math.abs(v - Math.round(v / g) * g) <= 1e-6;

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

async function reset(page: Page, projection: 'perspective' | 'orthographic'): Promise<void> {
  await runCommand(page, 'file.open', {
    text: fileText([room('A', 0.1, 0.1), room('C', 12, 10)]),
  });
  await expect.poll(async () => (await rooms(page)).length).toBe(2);
  if ((await hook(page, (h) => h.camera().projection)) !== projection) {
    await runCommand(page, 'view.toggleProjection');
  }
  await expect.poll(() => hook(page, (h) => h.camera().projection)).toBe(projection);
}
async function look(page: Page, view: 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right') {
  await setView(page, view);
  await runCommand(page, 'view.zoomExtents');
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
}
async function drag(page: Page, face: string, dx: number, dy: number) {
  const p = await faceScreenPoint(page, 'A', face);
  const to: Pt = { x: p.x + dx, y: p.y + dy };
  await dragOnCanvas(page, p, to, 12);
}

const VIEWS = {
  bottom: { face: 'bottom', moves: { x: true, y: true, z: false } },
  back: { face: 'north', moves: { x: true, y: false, z: true } },
  left: { face: 'west', moves: { x: false, y: true, z: true } },
} as const;

test.describe('room drag, tester cases (T34)', () => {
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(60_000);
  let page: Page;

  test.beforeAll(async ({ browser }, info) => {
    page = await browser.newPage({ baseURL: info.project.use.baseURL });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByTestId('viewport')).toBeVisible();
    await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport?.());
  });
  test.afterAll(async () => {
    await page.close();
  });

  for (const projection of ['perspective', 'orthographic'] as const) {
    test(`${projection}: bottom, back and left views move in the right axes, on grid lines, one Ctrl+Z`, async () => {
      await reset(page, projection);
      const g = await hook(page, (h) => h.state().project.settings.gridSize);
      for (const [view, spec] of Object.entries(VIEWS) as [
        keyof typeof VIEWS,
        (typeof VIEWS)[keyof typeof VIEWS],
      ][]) {
        await look(page, view);
        await pickRoom(page, 'A', spec.face);
        const before = await getA(page);
        await drag(page, spec.face, 60, -50);
        await expect
          .poll(async () => JSON.stringify(await getA(page)) !== JSON.stringify(before))
          .toBe(true);
        const after = await getA(page);
        expect([after.width, after.depth, after.height]).toEqual([4, 3, 3]);
        const moved = {
          x: after.x !== before.x,
          y: after.y !== before.y,
          z: after.base !== before.base,
        };
        expect(moved).toEqual(spec.moves);
        if (moved.x) expect(onGrid(after.x, g)).toBe(true);
        if (moved.y) expect(onGrid(after.y, g)).toBe(true);
        if (moved.z) expect(onGrid(after.base, g)).toBe(true);
        await page.keyboard.press('Control+z');
        await expect.poll(async () => await getA(page)).toEqual(before);
      }
    });

    test(`${projection}: a press-drag on an unselected room does not move it (Q22), in top, front and right`, async () => {
      await reset(page, projection);
      for (const [view, face] of [
        ['top', 'top'],
        ['front', 'south'],
        ['right', 'east'],
      ] as const) {
        await look(page, view);
        await clickEmpty(page);
        const before = await getA(page);
        await drag(page, face, 70, -40);
        expect(await getA(page)).toEqual(before);
      }
    });

    test(`${projection}: oblique view, two drags give exactly two messages and nothing moves`, async () => {
      await reset(page, projection);
      await runCommand(page, 'view.home');
      await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
      expect(
        await page.evaluate(() => (window as unknown as HookWindow).__solid.probe('straightOn')),
      ).toBeNull();
      await pickRoom(page, 'A', 'top');
      const before = await getA(page);
      const n0 = await notices(page);
      await drag(page, 'top', 80, 30);
      await expect.poll(() => notices(page)).toBe(n0 + 1);
      await expect(page.getByTestId('status-message')).toContainText(
        'Rooms move only in a straight-on view',
      );
      // A click without a drag adds no message; pickRoom puts the selection back at room level
      // (a click on a selected room goes down to its surface, T30).
      await pickRoom(page, 'A', 'top');
      expect(await notices(page)).toBe(n0 + 1);
      await drag(page, 'top', -60, 40);
      await expect.poll(() => notices(page)).toBe(n0 + 2);
      expect(await getA(page)).toEqual(before);
    });
  }
});
