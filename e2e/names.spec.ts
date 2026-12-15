import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runCommand } from './helpers/canvas';
import { surfaceLabel, type Face } from './helpers/names';

// T31 (P2-6, D55): the Inspector shows generic surface names, never compass names, and a name never
// changes under move, resize, retype or undo. One page load serves the whole describe; every wait
// polls observable state with a bound.

interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): { selection: unknown[]; project: { model: { rooms: { id: string; x: number }[] } } };
  surfaces(): { surfaces: { id: string }[] };
  viewport(): { frames: number } | null;
}
type HookWindow = Window & { __solid: Hook };

const BOUND = { timeout: 10_000 };
const FACES: Face[] = ['bottom', 'top', 'north', 'south', 'east', 'west'];
const COMPASS = /\b(north|south|east|west)\b/i;
const room = (id: string, x: number, y: number, base: number) => ({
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
const fileText = (rooms: unknown[]) =>
  JSON.stringify({
    format: 'solid-project',
    schemaVersion: 1,
    units: 'IP',
    gridSize: 0.3048,
    snap: true,
    northAngle: 0,
    site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
    rooms,
  });

let page: Page;

async function open(text: string, count: number) {
  await runCommand(page, 'file.open', { text, discard: true });
  await expect
    .poll(
      () =>
        page.evaluate(
          () => (window as unknown as HookWindow).__solid.state().project.model.rooms.length,
        ),
      BOUND,
    )
    .toBe(count);
}
const selectRoom = async (id: string) => {
  await runCommand(page, 'selection.selectSurface', { roomId: id, face: 'south', toggle: false });
  await runCommand(page, 'selection.selectRoom');
  await expect(page.getByTestId('inspector-room')).toBeVisible(BOUND);
};
/** The name each Inspector surface row shows for the selected room. */
const rowNames = () =>
  Promise.all(
    FACES.map((f) => page.getByTestId(`surface-row-${f}`).getByRole('button').innerText()),
  );

const GENERIC = ['Floor 1', 'Roof 1', 'Wall 3', 'Wall 1', 'Wall 2', 'Wall 4']; // FACES order

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ browser, baseURL }) => {
  page = await browser.newPage({ baseURL });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
});
test.afterAll(async () => page.close());

test('a lone room shows Floor 1, Wall 1 to Wall 4 and Roof 1, and no compass word', async () => {
  await open(fileText([room('A', 0, 0, 0)]), 1);
  await selectRoom('A');
  await expect.poll(rowNames, BOUND).toEqual(GENERIC);
  expect(await page.getByTestId('inspector-room').innerText()).not.toMatch(COMPASS);
  // Wall 1 is the south wall, then counter-clockwise: east, north, west (D55, Q29).
  const walls = await Promise.all(
    (['south', 'east', 'north', 'west'] as Face[]).map((f) =>
      page.getByTestId(`surface-row-${f}`).getByRole('button').innerText(),
    ),
  );
  expect(walls).toEqual(['Wall 1', 'Wall 2', 'Wall 3', 'Wall 4']);
});

test('a surface panel names its own surface generically and shows no compass word', async () => {
  for (const f of FACES) {
    await runCommand(page, 'selection.selectSurface', { roomId: 'A', face: f, toggle: false });
    const heading = page.getByTestId('inspector-surface').getByRole('heading');
    await expect(heading).toHaveText(
      new RegExp(`^Surface: A · ${GENERIC[FACES.indexOf(f)]}$`),
      BOUND,
    );
    expect(await page.getByTestId('inspector-surface').innerText()).not.toMatch(COMPASS);
  }
});

test('a room stacked on it makes the lower top Ceiling 1, still number 1; retyping flips only the word', async () => {
  await open(fileText([room('A', 0, 0, 0), room('B', 0, 0, 3)]), 2);
  await selectRoom('A');
  await expect(page.getByTestId('surface-row-top').getByRole('button')).toHaveText(
    'Ceiling 1',
    BOUND,
  );
  await expect(page.getByTestId('surface-row-top-type')).toHaveText('Ceiling', BOUND);
  await runCommand(page, 'surface.setType', { roomId: 'A', face: 'top', type: 'roof' });
  await expect(page.getByTestId('surface-row-top').getByRole('button')).toHaveText('Roof 1', BOUND);
  await runCommand(page, 'edit.undo');
  await expect(page.getByTestId('surface-row-top').getByRole('button')).toHaveText(
    'Ceiling 1',
    BOUND,
  );
});

test('after a move, a resize, a retype and an undo the names are the same', async () => {
  await open(fileText([room('A', 0, 0, 0)]), 1);
  await selectRoom('A');
  await expect.poll(rowNames, BOUND).toEqual(GENERIC);
  const x0 = await page.evaluate(
    () => (window as unknown as HookWindow).__solid.state().project.model.rooms[0]!.x,
  );
  await runCommand(page, 'nudge.right');
  await expect
    .poll(
      () =>
        page.evaluate(
          () => (window as unknown as HookWindow).__solid.state().project.model.rooms[0]!.x,
        ),
      BOUND,
    )
    .toBeGreaterThan(x0);
  expect(await rowNames()).toEqual(GENERIC);
  await runCommand(page, 'room.setSize', { roomId: 'A', width: 6, depth: 5 });
  await expect(page.getByTestId('field-room.width')).not.toHaveValue(/^$/, BOUND);
  expect(await rowNames()).toEqual(GENERIC);
  await runCommand(page, 'surface.setType', { roomId: 'A', face: 'east', type: 'internalWall' });
  await expect(page.getByTestId('surface-row-east-type')).toContainText('Internal wall', BOUND);
  expect(await rowNames()).toEqual(GENERIC);
  await runCommand(page, 'edit.undo');
  await expect(page.getByTestId('surface-row-east-type')).toContainText('External wall', BOUND);
  expect(await rowNames()).toEqual(GENERIC);
});

test("a partner row names the partner's wall by its generic name", async () => {
  await open(fileText([room('A', 0, 0, 0), room('B', 4, 0, 0)]), 2);
  await runCommand(page, 'selection.selectSurface', { roomId: 'A', face: 'east', toggle: false });
  await expect(page.getByTestId('partner-name')).toHaveText(surfaceLabel('west', 'B'), BOUND);
  await expect(page.getByTestId('partner-name')).toHaveText('B · Wall 4', BOUND);
  await runCommand(page, 'selection.selectSurface', { roomId: 'B', face: 'west', toggle: false });
  await expect(page.getByTestId('partner-name')).toHaveText('A · Wall 2', BOUND);
  expect(await page.getByTestId('inspector-surface').innerText()).not.toMatch(COMPASS);
});

test('a Phase 1 file (rooms-50) saves unchanged and its surface ids are unchanged (AC4)', async () => {
  const text = readFileSync(resolve('e2e/fixtures/rooms-50.solid.json'), 'utf8');
  await open(text, 50);
  const ids = await page.evaluate(() =>
    (window as unknown as HookWindow).__solid.surfaces().surfaces.map((s) => s.id),
  );
  expect(ids).toHaveLength(300);
  expect(ids.every((id) => /^[^:]+:(bottom|top|north|south|east|west)$/.test(id))).toBe(true);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    runCommand(page, 'file.save'),
  ]);
  const saved = readFileSync((await download.path())!, 'utf8');
  expect(JSON.parse(saved)).toEqual(JSON.parse(text));
});
