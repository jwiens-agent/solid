import { expect, test, type Page } from '@playwright/test';

interface Room {
  id: string;
  name: string;
  x: number;
  y: number;
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): {
    project: { model: { rooms: Room[] } };
    clipboard: { rooms: Room[] } | null;
    selection: { kind: string; roomId: string }[];
  };
}
type W = Window & { __solid: Hook };

const mk = (id: string, x: number) => ({
  id,
  name: id,
  x,
  y: 0,
  width: 4,
  depth: 3,
  base: 0,
  height: 3,
  typeOverrides: {},
});

async function load(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as W).__solid);
  const text = JSON.stringify({
    format: 'solid-project',
    schemaVersion: 1,
    units: 'IP',
    gridSize: 0.3048,
    snap: true,
    northAngle: 0,
    site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
    rooms: [mk('A', 0), mk('B', 10)],
  });
  await page.evaluate((t) => (window as unknown as W).__solid.run('file.open', { text: t }), text);
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as W).__solid.state().project.model.rooms.length),
    )
    .toBe(2);
}
const rooms = (page: Page) =>
  page.evaluate(() => (window as unknown as W).__solid.state().project.model.rooms);

test.describe('clipboard (tester)', () => {
  test('toolbar copy then paste in place; undo removes the copy', async ({ page }) => {
    await load(page);
    await page.evaluate(() => {
      const h = (window as unknown as W).__solid;
      h.run('selection.selectSurface', { roomId: 'A', face: 'south' });
      h.run('selection.selectRoom');
    });
    await page.locator('[data-command="edit.copy"]').click();
    await page.locator('[data-command="edit.paste"]').click();
    const rs = await rooms(page);
    expect(rs).toHaveLength(3);
    expect(rs[2]).toMatchObject({ x: 0, y: 0, name: 'A copy' });
    expect(rs[2]!.id).not.toBe('A');
    await page.keyboard.press('Control+z');
    expect(await rooms(page)).toHaveLength(2);
    await page.keyboard.press('Control+y');
    expect(await rooms(page)).toHaveLength(3);
  });

  test('paste with empty clipboard changes nothing', async ({ page }) => {
    await load(page);
    await page.keyboard.press('Control+v');
    expect(await rooms(page)).toHaveLength(2);
  });

  test('Ctrl+X removes the room, Ctrl+V restores it in place with a new id', async ({ page }) => {
    await load(page);
    await page.evaluate(() => {
      const h = (window as unknown as W).__solid;
      h.run('selection.selectSurface', { roomId: 'B', face: 'south' });
      h.run('selection.selectRoom');
    });
    await page.keyboard.press('Control+x');
    expect((await rooms(page)).map((r) => r.id)).toEqual(['A']);
    await page.keyboard.press('Control+v');
    const rs = await rooms(page);
    expect(rs).toHaveLength(2);
    expect(rs[1]).toMatchObject({ x: 10, y: 0 });
    expect(rs[1]!.id).not.toBe('B');
  });
});
