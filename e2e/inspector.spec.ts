import { expect, test, type Page } from '@playwright/test';

// T14 Inspector with real keyboard and mouse input in both browsers (PLAN T14 AC 1-4, 6, 7).

interface SelItem {
  kind: string;
  roomId: string;
  face?: string;
}
interface Room {
  id: string;
  height: number;
  width: number;
  y: number;
  x: number;
  typeOverrides: Record<string, string>;
}
interface HookSurface {
  roomId: string;
  face: string;
  area: number;
  partners: {
    surfaceId: string;
    area: number;
    full: boolean;
    overlap: { x: number; y: number; z: number }[];
  }[];
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): { selection: SelItem[]; project: { model: { rooms: Room[] } } };
  surfaces(): { surfaces: HookSurface[] };
  camera(): { animating: boolean };
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
  camera(): { animating: boolean };
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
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
  hook(page, (h) => h).then(() =>
    page.evaluate(
      ([r, f]) =>
        (window as unknown as HookWindow).__solid.run('selection.selectSurface', {
          roomId: r,
          face: f,
        }),
      [roomId, face],
    ),
  );

/** Select a whole room through the keyboard path: a surface of it, then `s r`. */
async function selectRoom(page: Page, roomId: string) {
  await select(page, roomId, 'south');
  await page
    .locator('body')
    .click({ position: { x: 1, y: 1 }, force: true })
    .catch(() => {});
  await select(page, roomId, 'south');
  await page.keyboard.press('s');
  await page.keyboard.press('r');
  await expect.poll(() => selection(page)).toEqual([{ kind: 'room', roomId }]);
}

const field = (page: Page, name: string) => page.getByTestId(`field-${name}`);
const A = room('A', 0, 0);
// B east of A, shifted 1 m north: A's east wall and B's west wall overlap 2 m wide.
const B = room('B', 4, 1);
// C stacked on A.
const C = room('C', 0, 0, 3);
test('AC1: an Internal wall override survives push, a neighbour and undo/redo; Reset restores', async ({
  page,
}) => {
  await load(page, [A]);
  await select(page, 'A', 'east');
  const type = page.getByTestId('surface-type');
  const state = page.getByTestId('type-state');
  await expect(type.locator('option:checked')).toHaveText('Automatic (External wall)');
  await type.selectOption('internalWall');
  await expect
    .poll(async () => (await rooms(page))[0]!.typeOverrides)
    .toEqual({ east: 'internalWall' });
  await expect(state).toHaveText('Type overridden (automatic: External wall)');
  // Push the wall, then add a neighbour that touches the pushed wall: the automatic type
  // changes to Internal wall, and the override stays.
  await hook(page, (h) => h.run('surface.push', { roomId: 'A', face: 'east', distance: 0.3048 }));
  expect((await rooms(page))[0]!.typeOverrides).toEqual({ east: 'internalWall' });
  await hook(page, (h) =>
    h.run('room.drawBox', { x: 4.3048, y: 0, width: 4, depth: 3, height: 3, base: 0 }),
  );
  expect((await rooms(page)).length).toBe(2);
  expect((await rooms(page))[0]!.typeOverrides).toEqual({ east: 'internalWall' });
  await select(page, 'A', 'east');
  await expect(page.getByTestId('boundary-value')).toHaveText('Surface (faces another room)');
  await expect(state).toHaveText('Type overridden (automatic: Internal wall)');
  await expect(type.locator('option:checked')).toHaveText('Internal wall');
  await expect(type.locator('option').first()).toHaveText('Automatic (Internal wall)');
  // Undo the neighbour and the push: still overridden, automatic text follows the geometry.
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect((await rooms(page)).length).toBe(1);
  expect((await rooms(page))[0]!.typeOverrides).toEqual({ east: 'internalWall' });
  await expect(state).toHaveText('Type overridden (automatic: External wall)');
  // One more undo removes the override itself; redo brings back all three edits.
  await page.keyboard.press('Control+z');
  expect((await rooms(page))[0]!.typeOverrides).toEqual({});
  await page.keyboard.press('Control+y');
  expect((await rooms(page))[0]!.typeOverrides).toEqual({ east: 'internalWall' });
  await page.keyboard.press('Control+y');
  await page.keyboard.press('Control+y');
  expect((await rooms(page)).length).toBe(2);
  expect((await rooms(page))[0]!.typeOverrides).toEqual({ east: 'internalWall' });
  await expect(state).toHaveText('Type overridden (automatic: Internal wall)');
  // Reset restores automatic, and is undoable
  await page.getByTestId('surface-reset').click();
  expect((await rooms(page))[0]!.typeOverrides).toEqual({});
  await expect(state).toHaveText('Type is automatic');
  await expect(type.locator('option:checked')).toHaveText('Automatic (Internal wall)');
  await page.keyboard.press('Control+z');
  expect((await rooms(page))[0]!.typeOverrides).toEqual({ east: 'internalWall' });
  await expect(state).toHaveText('Type overridden (automatic: Internal wall)');
});

test('M1: a typed height commits as one undo step when a canvas click ends the edit', async ({
  page,
}) => {
  await load(page, [A, room('D', 10, 0)]);
  await hook(page, (h) => h.run('view.zoomExtents'));
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
  await selectRoom(page, 'A');
  await field(page, 'room.height').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('5');
  // Click D's south wall on the canvas. The canvas keeps the focus where it was.
  const box = (await page.getByTestId('viewport').boundingBox())!;
  let p: { x: number; y: number } | null = null;
  await expect
    .poll(async () => {
      p = await page.evaluate(() =>
        (window as unknown as HookWindow).__solid.screenPoint('D', 'south'),
      );
      return p !== null && p.x > box.x && p.x < box.x + box.width;
    })
    .toBe(true);
  await page.mouse.move(p!.x, p!.y);
  await page.mouse.down();
  await page.mouse.up();
  // 5 ft, committed once, for A (the room the field showed), and D's wall is now selected.
  await expect.poll(async () => (await rooms(page))[0]!.height).toBeCloseTo(1.524, 5);
  expect((await rooms(page))[1]!.height).toBe(3);
  await expect
    .poll(() => selection(page))
    .toEqual([{ kind: 'surface', roomId: 'D', face: 'south' }]);
  // The next shortcut reaches the app, not the text box: `s r` selects room D.
  await expect(field(page, 'room.height')).not.toBeFocused();
  await page.keyboard.press('s');
  await page.keyboard.press('r');
  await expect.poll(() => selection(page)).toEqual([{ kind: 'room', roomId: 'D' }]);
  // One undo step: A's height is back to 3 after a single Ctrl+Z, and both rooms remain.
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await rooms(page))[0]!.height).toBe(3);
  expect((await rooms(page)).length).toBe(2);
  await page.keyboard.press('Control+y');
  await expect.poll(async () => (await rooms(page))[0]!.height).toBeCloseTo(1.524, 5);
});

test.describe('Inspector (T14)', () => {
  test('AC2: 9\' 6" in IP, units toggle shows 2.896 m, 3 m sets 3.0; one undo step per edit', async ({
    page,
  }) => {
    await load(page, [A]);
    await selectRoom(page, 'A');
    await field(page, 'room.height').fill(`9' 6"`);
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await rooms(page))[0]!.height).toBeCloseTo(2.8956, 5);
    await page.keyboard.press('Escape'); // leave the field
    await page.keyboard.press('u');
    await page.keyboard.press('t');
    await expect(field(page, 'room.height')).toHaveValue('2.896 m');
    await field(page, 'room.height').fill('3 m');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await rooms(page))[0]!.height).toBe(3);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await rooms(page))[0]!.height).toBeCloseTo(2.8956, 5);
    await page.keyboard.press('Control+z');
    // two undos reach the start: the unit switch was not a step
    await expect.poll(async () => (await rooms(page))[0]!.height).toBe(3);
    await expect(field(page, 'room.height')).toHaveValue('3 m');
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await rooms(page)).length).toBe(1);
  });

  test('AC3: an invalid entry shows an error and adds no undo step', async ({ page }) => {
    await load(page, [A]);
    await selectRoom(page, 'A');
    await field(page, 'room.height').fill('abc');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('error-room.height')).toBeVisible();
    expect((await rooms(page))[0]!.height).toBe(3);
    const ran = await hook(page, (h) =>
      (h as unknown as { log(): { id: string; ran: boolean }[] }).log(),
    );
    expect(ran.filter((e) => e.id === 'room.setHeight')).toEqual([]);
  });

  test('AC4: the Inspector reflects keyboard nudges', async ({ page }) => {
    await load(page, [A]);
    await selectRoom(page, 'A');
    await page.keyboard.press('ArrowUp');
    await expect.poll(async () => (await rooms(page))[0]!.y).toBeCloseTo(0.3048, 5);
    await select(page, 'A', 'north');
    await page.keyboard.press('ArrowUp'); // pushes the north wall out by one grid step
    await expect(page.getByTestId('geometry')).toBeVisible();
    await selectRoom(page, 'A');
    await expect(field(page, 'room.depth')).toHaveValue('10\' 10 1/8"');
  });

  test('AC6: A, partial B and stacked C: boundary, partners and geometry', async ({ page }) => {
    await load(page, [A, B, C]);
    await select(page, 'A', 'east');
    await expect(page.getByTestId('boundary-value')).toHaveText('Surface (faces another room)');
    await expect(page.getByTestId('partner-name')).toHaveText('B · West wall');
    await expect(page.getByTestId('partner-tag')).toHaveText('partial');
    const hs = await hook(page, (h) => h.surfaces().surfaces);
    const east = hs.find((s) => s.roomId === 'A' && s.face === 'east')!;
    expect(east.partners).toHaveLength(1);
    const p = east.partners[0]!;
    expect(p.full).toBe(false);
    // 2 m wide x 3 m high overlap = 6 m2 = 64.58 ft2, as the model says
    expect(p.area).toBeCloseTo(6, 6);
    await expect(page.getByTestId('partner-overlap')).toHaveText(
      `6' 6 3/4" × 9' 10 1/8" · 64.58 ft²`,
    );
    await page.getByTestId('geometry').locator('summary').click();
    await expect(page.getByTestId('geometry-normal')).toContainText('+x, east');
    await expect(page.getByTestId('geometry-vertices').locator('li')).toHaveCount(4);
    await page.getByTestId('partner-row').click();
    expect(await selection(page)).toEqual([{ kind: 'surface', roomId: 'B', face: 'west' }]);

    await select(page, 'A', 'bottom');
    await expect(page.getByTestId('boundary-value')).toHaveText('Ground');
    await select(page, 'C', 'bottom');
    await expect(page.getByTestId('boundary-value')).toHaveText('Surface (faces another room)');
    await expect(page.getByTestId('partner-name')).toHaveText('A · Top');
    await select(page, 'C', 'top');
    await expect(page.getByTestId('boundary-value')).toHaveText('Outdoors');
  });

  test("AC7: moving B away makes A's east wall Outdoors; undo and redo through real input", async ({
    page,
  }) => {
    await load(page, [A, B]);
    await selectRoom(page, 'B');
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await rooms(page))[1]!.x).toBeCloseTo(4.3048, 5);
    await select(page, 'A', 'east');
    await expect(page.getByTestId('boundary-value')).toHaveText('Outdoors');
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await rooms(page))[1]!.x).toBe(4);
    await select(page, 'A', 'east');
    await expect(page.getByTestId('boundary-value')).toHaveText('Surface (faces another room)');
    await page.keyboard.press('Control+y');
    await expect.poll(async () => (await rooms(page))[1]!.x).toBeCloseTo(4.3048, 5);
    await select(page, 'A', 'east');
    await expect(page.getByTestId('boundary-value')).toHaveText('Outdoors');
    // resize B through the Inspector too
    await selectRoom(page, 'B');
    await field(page, 'room.width').fill('6');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await rooms(page))[1]!.width).toBeCloseTo(1.8288, 5);
  });

  test('D38: several selected items show a count by kind', async ({ page }) => {
    await load(page, [A, B]);
    await select(page, 'A', 'east');
    await hook(page, (h) =>
      h.run('selection.selectSurface', { roomId: 'B', face: 'east', toggle: true }),
    );
    await expect(page.getByTestId('inspector-count')).toHaveText('2 surfaces selected');
    await expect(field(page, 'room.height')).toHaveCount(0);
  });
});
