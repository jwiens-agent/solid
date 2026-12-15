import { expect, test, type Page } from '@playwright/test';
import {
  clickAt,
  clickEmpty,
  dragOnCanvas,
  faceScreenPoint,
  pickRoom,
  pickSurface,
  runCommand,
  screenOf,
  selectionOf,
  setView,
} from './helpers/canvas';
import { surfaceLabel, surfaceLabels } from './helpers/names';

interface Hook {
  viewport(): unknown;
  state(): { project: { model: { rooms: { id: string; depth: number }[] } } };
}
const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;

// T29: each shared e2e helper is used once, in both browsers (PLAN T29 AC2).

async function load(page: Page): Promise<{ a: string; b: string }> {
  await page.goto('/');
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as { __solid?: Hook }).__solid?.viewport());
  await runCommand(page, 'room.drawBox', { x: 0, y: 0, width: 4, depth: 3, base: 0, height: 3 });
  await runCommand(page, 'room.drawBox', { x: 10, y: 0, width: 4, depth: 3, base: 0, height: 3 });
  await setView(page, 'zoomExtents');
  const ids = await hook(page, (h) => h.state().project.model.rooms.map((r) => r.id));
  return { a: ids[0]!, b: ids[1]! };
}

test.describe('shared e2e helpers (T29)', () => {
  test('pickSurface selects exactly that surface; pickRoom selects exactly that room', async ({
    page,
  }) => {
    const { a, b } = await load(page);
    await pickSurface(page, a, 'south');
    expect(await selectionOf(page)).toEqual([{ kind: 'surface', roomId: a, face: 'south' }]);
    await pickSurface(page, b, 'east');
    expect(await selectionOf(page)).toEqual([{ kind: 'surface', roomId: b, face: 'east' }]);
    await pickRoom(page, a);
    expect(await selectionOf(page)).toEqual([{ kind: 'room', roomId: a }]);
  });

  test('clickEmpty clears; clickAt with Shift adds a surface', async ({ page }) => {
    const { a, b } = await load(page);
    await pickSurface(page, a, 'south');
    await clickAt(page, await faceScreenPoint(page, b, 'south'), { shift: true });
    expect(await selectionOf(page)).toHaveLength(2);
    await clickEmpty(page);
    expect(await selectionOf(page)).toEqual([]);
  });

  test('screenOf agrees with the face centre the app reports', async ({ page }) => {
    const { a } = await load(page);
    const viaFace = await faceScreenPoint(page, a, 'top');
    // The top face of the 4 x 3 room at the origin is centred at (2, 1.5, 3).
    const viaPoint = await screenOf(page, { x: 2, y: 1.5, z: 3 });
    expect(Math.abs(viaPoint.x - viaFace.x)).toBeLessThan(0.5);
    expect(Math.abs(viaPoint.y - viaFace.y)).toBeLessThan(0.5);
  });

  test('dragOnCanvas pulls a selected wall out; setView waits; runCommand reports', async ({
    page,
  }) => {
    const { a } = await load(page);
    await setView(page, 'zoomExtents');
    await pickSurface(page, a, 'south');
    const depth = () => hook(page, (h) => h.state().project.model.rooms[0]!.depth);
    expect(await depth()).toBe(3);
    // One metre outward from the south wall's centre (south is -y).
    const from = await faceScreenPoint(page, a, 'south');
    const to = await screenOf(page, { x: 2, y: -1, z: 1.5 });
    await dragOnCanvas(page, from, to, 8);
    await expect.poll(depth, { timeout: 10_000 }).toBeGreaterThan(3);
    const bad = await runCommand(page, 'no.such.command');
    expect(bad.ran).toBe(false);
  });

  test('surfaceLabel accepts the D55 name and nothing else (T31)', () => {
    expect(surfaceLabels('west')).toEqual(['Wall 4']);
    const re = surfaceLabel('west', 'B');
    expect(re.test('B · Wall 4')).toBe(true);
    expect(re.test('B · West wall')).toBe(false);
    expect(re.test('B · Wall 2')).toBe(false);
    expect(re.test('A · Wall 4')).toBe(false);
    expect(surfaceLabel('top', 'A').test('A · Top')).toBe(false);
    expect(surfaceLabel('top', 'A').test('A · Roof 1')).toBe(true);
    expect(surfaceLabel('top', 'A').test('A · Ceiling 1')).toBe(true);
  });
});
