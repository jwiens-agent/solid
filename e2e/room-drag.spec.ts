import { expect, test, type Page } from '@playwright/test';
import {
  clickAt,
  clickEmpty,
  dragOnCanvas,
  faceScreenPoint,
  pickRoom,
  runCommand,
  setView,
  type Pt,
} from './helpers/canvas';

// T34 (P2-R2, P2-3): dragging selected rooms in straight-on views, in both projections, with real
// mouse and keyboard input. Waits poll observable state with a bound; nothing sleeps (D48).
// One page load for the whole file; each test puts the model back with `file.open`.

interface Room {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  base: number;
  height: number;
}
interface DragProbe {
  active: boolean;
  moving: boolean;
  notices: number;
}
interface Hook {
  state(): { project: { model: { rooms: Room[] }; settings: { gridSize: number } } };
  camera(): { projection: string; animating: boolean };
  viewport(): { frames: number } | null;
  probe(name: string, ...args: unknown[]): unknown;
}
type HookWindow = Window & { __solid: Hook };

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const get = async (page: Page, id: string) => (await rooms(page)).find((r) => r.id === id)!;
const gridSize = (page: Page) => hook(page, (h) => h.state().project.settings.gridSize);
const probe = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as HookWindow).__solid.probe('roomDrag'),
  ) as Promise<DragProbe>;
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

// A at the origin; B beside it and C behind it, none in front of A in the top, front or right view.
const A0 = room('A', 0.1, 0.1);
const C0 = room('C', 12, 10);

async function reset(page: Page, rs: unknown[]): Promise<void> {
  await runCommand(page, 'file.open', { text: fileText(rs) });
  await expect.poll(async () => (await rooms(page)).length).toBe(rs.length);
  await runCommand(page, 'view.zoomExtents');
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
}
async function setProjection(page: Page, want: 'perspective' | 'orthographic') {
  if ((await hook(page, (h) => h.camera().projection)) !== want) {
    await runCommand(page, 'view.toggleProjection');
  }
  await expect.poll(() => hook(page, (h) => h.camera().projection)).toBe(want);
}
const facing = { top: 'top', front: 'south', right: 'east' } as const;

/** Turns to a straight-on view and refits it, so the rooms are on screen in both projections. */
async function look(page: Page, view: 'top' | 'front' | 'right') {
  await setView(page, view);
  await runCommand(page, 'view.zoomExtents');
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
}

/** Presses on A's face for the view, drags by (dx, dy) pixels, releases. */
async function dragRoom(page: Page, face: string, dx: number, dy: number, release = true) {
  const p = await faceScreenPoint(page, 'A', face);
  const to: Pt = { x: p.x + dx, y: p.y + dy };
  if (release) {
    await dragOnCanvas(page, p, to, 12);
    return;
  }
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
}

test.describe('room drag (T34)', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page;

  test.beforeAll(async ({ browser }, info) => {
    page = await browser.newPage({ baseURL: info.project.use.baseURL });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByTestId('viewport')).toBeVisible();
    await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
  });
  test.afterAll(async () => {
    await page.close();
  });

  for (const projection of ['perspective', 'orthographic'] as const) {
    test.describe(projection, () => {
      test('top, front and right views move in the right axes, land on grid lines, one Ctrl+Z restores', async () => {
        await reset(page, [A0, C0]);
        await setProjection(page, projection);
        const g = await gridSize(page);
        for (const view of ['top', 'front', 'right'] as const) {
          await look(page, view);
          await pickRoom(page, 'A', facing[view]);
          const before = await get(page, 'A');
          await dragRoom(page, facing[view], 60, -50);
          await expect
            .poll(async () => JSON.stringify(await get(page, 'A')) !== JSON.stringify(before))
            .toBe(true);
          const after = await get(page, 'A');
          // Size never changes. The view axis never moves: z in top, y in front, x in right.
          expect([after.width, after.depth, after.height]).toEqual([4, 3, 3]);
          const moved = {
            x: after.x !== before.x,
            y: after.y !== before.y,
            z: after.base !== before.base,
          };
          expect(moved).toEqual(
            view === 'top'
              ? { x: true, y: true, z: false }
              : view === 'front'
                ? { x: true, y: false, z: true }
                : { x: false, y: true, z: true },
          );
          // The group's lowest corner is on grid lines along each moved axis.
          if (moved.x) expect(onGrid(after.x, g)).toBe(true);
          if (moved.y) expect(onGrid(after.y, g)).toBe(true);
          if (moved.z) expect(onGrid(after.base, g)).toBe(true);
          await page.keyboard.press('Control+z');
          await expect.poll(async () => await get(page, 'A')).toEqual(before);
        }
      });

      test('Esc during the drag restores the room and adds no undo step', async () => {
        await reset(page, [A0, C0]);
        await setProjection(page, projection);
        await look(page, 'top');
        await pickRoom(page, 'A', 'top');
        const before = await get(page, 'A');
        await dragRoom(page, 'top', 70, 0, false);
        await expect.poll(async () => (await probe(page)).moving).toBe(true);
        await page.keyboard.press('Escape');
        await expect.poll(async () => (await probe(page)).active).toBe(false);
        await page.mouse.up();
        expect(await get(page, 'A')).toEqual(before);
        // No step was added: one undo reverts the edit made before the drag, not the drag.
        await runCommand(page, 'edit.undo');
        await expect.poll(async () => (await rooms(page)).length).toBe(2);
        expect(await get(page, 'A')).toEqual(before);
      });

      test('two selected rooms move by the same delta', async () => {
        const B0 = room('B', 4.1, 0.1); // B's west wall is A's east wall
        await reset(page, [A0, B0, C0]);
        await setProjection(page, projection);
        await look(page, 'top');
        await pickRoom(page, 'A', 'top');
        await clickAt(page, await faceScreenPoint(page, 'B', 'top'), { shift: true });
        await expect
          .poll(async () =>
            hook(
              page,
              (h) =>
                (h as unknown as { state(): { selection: unknown[] } }).state().selection.length,
            ),
          )
          .toBe(2);
        await dragRoom(page, 'top', 60, 40);
        await expect.poll(async () => (await get(page, 'A')).x).not.toBe(A0.x);
        const [a, b] = [await get(page, 'A'), await get(page, 'B')];
        expect(b.x - a.x).toBeCloseTo(4, 6); // the shared wall stays shared
        expect(b.y - a.y).toBeCloseTo(0, 6);
        await page.keyboard.press('Control+z');
        await expect.poll(async () => (await get(page, 'B')).x).toBe(B0.x);
        expect((await get(page, 'A')).x).toBe(A0.x);
      });
    });
  }

  test('an oblique view moves nothing and says why once; a surface drag still works', async () => {
    await reset(page, [A0, C0]);
    await setProjection(page, 'perspective');
    await runCommand(page, 'view.home');
    await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
    expect(
      await page.evaluate(() => (window as unknown as HookWindow).__solid.probe('straightOn')),
    ).toBeNull();
    await pickRoom(page, 'A', 'top');
    const before = await get(page, 'A');
    const n0 = (await probe(page)).notices;
    await dragRoom(page, 'top', 80, 30);
    await expect.poll(async () => (await probe(page)).notices).toBe(n0 + 1);
    await expect(page.getByTestId('status-message')).toContainText(
      'Rooms move only in a straight-on view',
    );
    expect(await get(page, 'A')).toEqual(before);
    // A surface drag (Phase 1) keeps working in every view: select the roof, drag it.
    await clickEmpty(page);
    const p = await faceScreenPoint(page, 'A', 'top');
    await clickAt(page, p);
    await clickAt(page, p);
    await dragOnCanvas(page, p, { x: p.x, y: p.y - 40 }, 10);
    await expect.poll(async () => (await get(page, 'A')).height).not.toBe(before.height);
    expect((await get(page, 'A')).x).toBe(before.x);
  });

  test('a press-drag on an unselected room does not move it (Q22)', async () => {
    await reset(page, [A0, C0]);
    await look(page, 'top');
    await clickEmpty(page);
    const before = await get(page, 'A');
    await dragRoom(page, 'top', 70, 0);
    expect(await get(page, 'A')).toEqual(before);
  });
});
