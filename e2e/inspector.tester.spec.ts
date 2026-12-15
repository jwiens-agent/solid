import { expect, test, type Page } from '@playwright/test';
import { surfaceLabel } from './helpers/names';

// Tester additions for T14: AC6 reverse link, AC7 push and base elevation, AC8 override note and vertex order.

interface SelItem {
  kind: string;
  roomId: string;
  face?: string;
}
interface Room {
  id: string;
  height: number;
  width: number;
  base: number;
  y: number;
  x: number;
  typeOverrides: Record<string, string>;
}
interface HookSurface {
  roomId: string;
  face: string;
  area: number;
  partners: { area: number }[];
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): { selection: SelItem[]; project: { model: { rooms: Room[] } } };
  surfaces(): { surfaces: HookSurface[]; violations: string[] };
  viewport(): { frames: number } | null;
}
type HookWindow = Window & { __solid: Hook };

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const selection = (page: Page) => hook(page, (h) => h.state().selection);

const room = (id: string, x: number, y: number, base = 0) => ({
  id,
  name: id,
  x,
  y,
  width: 4,
  depth: 3,
  base,
  height: 3,
  typeOverrides: {},
});

function fileText(rs: unknown[]): string {
  return JSON.stringify({
    format: 'solid-project',
    schemaVersion: 1,
    units: 'IP',
    gridSize: 0.3048,
    snap: true,
    northAngle: 0,
    site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
    rooms: rs,
  });
}

async function load(page: Page, rs: unknown[]): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
  const text = fileText(rs);
  await page.evaluate(
    (t) => (window as unknown as HookWindow).__solid.run('file.open', { text: t }),
    text,
  );
  await expect.poll(async () => (await rooms(page)).length).toBe(rs.length);
}

const select = (page: Page, roomId: string, face: string) =>
  page.evaluate(
    ([r, f]) =>
      (window as unknown as HookWindow).__solid.run('selection.selectSurface', {
        roomId: r,
        face: f,
      }),
    [roomId, face],
  );

/** Select a whole room through the keyboard path: a surface of it, then `s r`. */
async function selectRoom(page: Page, roomId: string) {
  await select(page, roomId, 'south');
  await page.keyboard.press('s');
  await page.keyboard.press('r');
  await expect.poll(() => selection(page)).toEqual([{ kind: 'room', roomId }]);
}

const field = (page: Page, name: string) => page.getByTestId(`field-${name}`);
const A = room('A', 0, 0);
const B = room('B', 4, 1);
const C = room('C', 0, 0, 3);

test.describe('Inspector (T14, tester)', () => {
  test('AC6: the partner row selects B west, which lists A east', async ({ page }) => {
    await load(page, [A, B, C]);
    await select(page, 'A', 'east');
    await page.getByTestId('partner-row').click();
    expect(await selection(page)).toEqual([{ kind: 'surface', roomId: 'B', face: 'west' }]);
    await expect(page.getByTestId('partner-name')).toHaveText(surfaceLabel('east', 'A'));
  });

  test('AC7: push grows the overlap, base elevation makes bottom Outdoors, no violations', async ({
    page,
  }) => {
    await load(page, [A, B]);
    const surf = () => hook(page, (h) => h.surfaces());
    const eastOverlap = async () => {
      const s = (await surf()).surfaces.find((x) => x.roomId === 'A' && x.face === 'east')!;
      return s.partners.reduce((a, p) => a + p.area, 0);
    };
    const before = await eastOverlap();
    expect((await surf()).violations).toEqual([]);
    await selectRoom(page, 'B');
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await rooms(page))[1]!.x).toBeCloseTo(4.2672, 5);
    await select(page, 'A', 'east');
    await expect(page.getByTestId('boundary-value')).toHaveText('Outdoors');
    await expect(page.getByTestId('partner-row')).toHaveCount(0);
    expect((await surf()).violations).toEqual([]);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await rooms(page))[1]!.x).toBe(4);
    await select(page, 'A', 'east');
    await expect(page.getByTestId('partner-row')).toHaveCount(1);
    expect(await eastOverlap()).toBeCloseTo(before, 9);
    expect((await surf()).violations).toEqual([]);
    // T32: ArrowUp pushes the north wall to the next grid line (3 m to 3.048 m): overlap grows by 0.048 x height 3
    await select(page, 'A', 'north');
    await page.keyboard.press('ArrowUp');
    await expect.poll(async () => (await rooms(page))[0]!.height).toBe(3);
    await expect.poll(eastOverlap).toBeCloseTo(before + 0.048 * 3, 5); // T32: the wall goes from 3 m to the 10 ft grid line, 3.048 m
    expect((await surf()).violations).toEqual([]);
    await select(page, 'A', 'east');
    // One grid step more of overlap: 2 m + 0.3048 m wide (7' 6 3/4") by 3 m high, in ft².
    await expect(page.getByTestId('partner-overlap')).toHaveText(
      `6' 8 5/8" × 9' 10 1/8" · 66.13 ft²`,
    );
    // raise A's base by one step in the Inspector
    await selectRoom(page, 'A');
    await field(page, 'room.base').fill('1');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await rooms(page))[0]!.base).toBeCloseTo(0.3048, 5);
    await select(page, 'A', 'bottom');
    await expect(page.getByTestId('boundary-value')).toHaveText('Outdoors');
    expect((await surf()).violations).toEqual([]);
    await page.keyboard.press('Escape'); // leave the field so Ctrl+Z reaches the app
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await rooms(page))[0]!.base).toBe(0);
    await select(page, 'A', 'bottom');
    await expect(page.getByTestId('boundary-value')).toHaveText('Ground');
    expect((await surf()).violations).toEqual([]);
  });

  test('AC8: override keeps boundary and partners, shows the note, lists four vertices', async ({
    page,
  }) => {
    await load(page, [A, B]);
    await select(page, 'A', 'east');
    await expect(page.getByTestId('type-note')).toHaveCount(0);
    await page.getByTestId('surface-type').selectOption('externalWall');
    await expect
      .poll(async () => (await rooms(page))[0]!.typeOverrides)
      .toEqual({ east: 'externalWall' });
    await expect(page.getByTestId('boundary-value')).toHaveText('Surface (faces another room)');
    await expect(page.getByTestId('partner-row')).toHaveCount(1);
    await expect(page.getByTestId('partner-name')).toHaveText(surfaceLabel('west', 'B'));
    await expect(page.getByTestId('type-note')).toHaveText(
      'The boundary condition comes from the geometry, not from the type.',
    );
    const details = page.getByTestId('geometry');
    await expect(details).not.toHaveJSProperty('open', true);
    await details.locator('summary').click();
    const lis = page.getByTestId('geometry-vertices').locator('li');
    await expect(lis).toHaveCount(4);
    const hv = await hook(page, (h) => {
      const s = h.surfaces().surfaces.find((x) => x.roomId === 'A' && x.face === 'east');
      return (s as unknown as { vertices: { x: number; y: number; z: number }[] }).vertices;
    });
    expect(hv).toHaveLength(4);
    // Same four points, same order as `__solid.surfaces()`, written in the current units (IP).
    const ip = (m: number): string => {
      if (m === 0) return '0"';
      const sixteenths = Math.round((m / 0.0254) * 16);
      const feet = Math.floor(sixteenths / 192);
      const rest = sixteenths - feet * 192;
      const inches = Math.floor(rest / 16);
      const frac = rest % 16;
      const parts: string[] = [];
      if (inches > 0 || frac > 0) {
        let f = '';
        if (frac > 0) {
          let n = frac;
          let d = 16;
          while (n % 2 === 0) {
            n /= 2;
            d /= 2;
          }
          f = `${n}/${d}`;
        }
        parts.push(`${[inches > 0 ? String(inches) : '', f].filter(Boolean).join(' ')}"`);
      }
      return [`${feet}'`, ...parts].join(' ');
    };
    const expected = hv.map((v) => `(${ip(v.x)}, ${ip(v.y)}, ${ip(v.z)})`);
    await expect(lis).toHaveText(expected);
    // Reversed order must not satisfy the same check.
    expect(expected.slice().reverse()).not.toEqual(expected);
    await expect(lis.first()).toHaveAttribute('data-vertex', `${hv[0]!.x},${hv[0]!.y},${hv[0]!.z}`);
    await expect(lis.last()).toHaveAttribute('data-vertex', `${hv[3]!.x},${hv[3]!.y},${hv[3]!.z}`);
  });
});
