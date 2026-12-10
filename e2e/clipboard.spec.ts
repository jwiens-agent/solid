import { expect, test, type Page } from '@playwright/test';

// T15a: copy, cut, paste in place and delete, with real key presses and toolbar clicks.
// Setup goes through file.open { text } and the hook; the behaviour under test uses the keyboard
// or the toolbar, except the mixed selection (AC 9), which uses a real Shift-click.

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
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): {
    project: { model: { rooms: Room[] } };
    clipboard: { rooms: Room[] } | null;
    selection: { kind: string; roomId: string; face?: string }[];
  };
  log(): { id: string; source: string; ran: boolean; reason?: string }[];
  surfaces(): {
    surfaces: {
      roomId?: string;
      face?: string;
      boundary?: string;
      partners?: unknown[];
      [k: string]: unknown;
    }[];
    violations: string[];
  };
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
  camera(): { animating: boolean };
  viewport(): { frames: number } | null;
}
type HookWindow = Window & { __solid: Hook };

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const selection = (page: Page) => hook(page, (h) => h.state().selection);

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

/** Opens a project of the given rooms (inline, through file.open). */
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

/** Selects exactly the given rooms: a surface click path is not needed, so use selectSurface + s r. */
async function selectRooms(page: Page, ...ids: string[]): Promise<void> {
  await page.evaluate(() => (window as unknown as HookWindow).__solid.run('selection.selectAll'));
  if (ids.length === (await rooms(page)).length) return;
  // Narrow: select one surface per wanted room, then the whole room (s r through the command).
  await page.evaluate((list) => {
    const w = window as unknown as HookWindow;
    list.forEach((id, i) =>
      w.__solid.run('selection.selectSurface', { roomId: id, face: 'south', toggle: i > 0 }),
    );
    w.__solid.run('selection.selectRoom');
  }, ids);
}

const strip = (v: unknown): unknown =>
  JSON.parse(JSON.stringify(v), (k, val) => (k === 'id' || k === 'roomId' ? undefined : val));
const snapshot = (page: Page) =>
  hook(page, (h) => ({ project: h.state().project, clipboard: h.state().clipboard })).then(strip);

const toolbar = (page: Page, id: string) => page.locator(`[data-command="${id}"]`);

async function pointOf(page: Page, id: string, face: string) {
  const box = (await page.getByTestId('viewport').boundingBox())!;
  let p: { x: number; y: number } | null = null;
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

const TWO = [room('A', 0, 0), room('B', 10, 0)];

test.describe('clipboard (T15a)', () => {
  test('AC3: keyboard and toolbar paths give the same project for every operation', async ({
    page,
  }) => {
    const KEYS: Record<string, string> = {
      'edit.copy': 'Control+c',
      'edit.cut': 'Control+x',
      'edit.paste': 'Control+v',
      'edit.delete': 'Delete',
      'edit.undo': 'Control+z',
      'edit.redo': 'Control+y',
    };
    const prepare: Record<string, string[]> = {
      'edit.copy': [],
      'edit.cut': [],
      'edit.paste': ['edit.copy'],
      'edit.delete': [],
      'edit.undo': ['edit.delete'],
      'edit.redo': ['edit.delete', 'edit.undo'],
    };
    for (const id of Object.keys(KEYS)) {
      const results: unknown[] = [];
      for (const via of ['keyboard', 'toolbar'] as const) {
        await load(page, TWO);
        await selectRooms(page, 'A');
        for (const p of prepare[id]!) {
          await page.evaluate((c) => (window as unknown as HookWindow).__solid.run(c), p);
        }
        if (via === 'keyboard') await page.keyboard.press(KEYS[id]!);
        else await toolbar(page, id).click();
        const log = await hook(page, (h) => h.log().filter((e) => e.source !== 'test'));
        expect(
          log.map((e) => [e.id, e.source, e.ran]),
          `${id} ${via}`,
        ).toContainEqual([id, via, true]);
        results.push(await snapshot(page));
      }
      expect(results[0], id).toEqual(results[1]);
    }
    // The operations really did something.
    await load(page, TWO);
    await selectRooms(page, 'A');
    await page.keyboard.press('Delete');
    expect((await rooms(page)).map((r) => r.id)).toEqual(['B']);
  });

  test('AC4: copy then Ctrl+V pastes in place, selected, one undo; cut then Ctrl+V puts it back', async ({
    page,
  }) => {
    await load(page, TWO);
    await selectRooms(page, 'A');
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    const rs = await rooms(page);
    expect(rs).toHaveLength(3);
    const p = rs[2]!;
    expect(p.id).not.toBe('A');
    expect([p.x, p.y, p.base, p.width, p.depth, p.height]).toEqual([0, 0, 0, 4, 3, 3]);
    expect(await selection(page)).toEqual([{ kind: 'room', roomId: p.id }]);
    await page.keyboard.press('Control+z');
    expect((await rooms(page)).map((r) => r.id)).toEqual(['A', 'B']);

    await selectRooms(page, 'A');
    await page.keyboard.press('Control+x');
    expect((await rooms(page)).map((r) => r.id)).toEqual(['B']);
    await page.keyboard.press('Control+v');
    const back = (await rooms(page)).find((r) => r.id !== 'B')!;
    expect([back.x, back.y, back.base, back.width, back.depth, back.height]).toEqual([
      0, 0, 0, 4, 3, 3,
    ]);
  });

  test('AC5: cut then undo restores the same id; delete then redo removes it again', async ({
    page,
  }) => {
    await load(page, TWO);
    await selectRooms(page, 'A');
    await page.keyboard.press('Control+x');
    await page.keyboard.press('Control+z');
    expect((await rooms(page)).map((r) => r.id)).toEqual(['A', 'B']);
    await selectRooms(page, 'B');
    await page.keyboard.press('Delete');
    expect((await rooms(page)).map((r) => r.id)).toEqual(['A']);
    await page.keyboard.press('Control+z');
    expect((await rooms(page)).map((r) => r.id)).toEqual(['A', 'B']);
    await page.keyboard.press('Control+y');
    expect((await rooms(page)).map((r) => r.id)).toEqual(['A']);
  });

  test('AC6: with only a surface selected, copy, cut and delete are not available', async ({
    page,
  }) => {
    await load(page, TWO);
    await selectRooms(page, 'B');
    await page.keyboard.press('Control+c');
    const before = await hook(page, (h) => h.state().clipboard);
    expect(before?.rooms.map((r) => r.id)).toEqual(['B']);
    await page.evaluate(() =>
      (window as unknown as HookWindow).__solid.run('selection.selectSurface', {
        roomId: 'A',
        face: 'east',
        toggle: false,
      }),
    );
    const project = await rooms(page);
    const NAMES: Record<string, string> = {
      'Control+c': 'Copy',
      'Control+x': 'Cut',
      Delete: 'Delete',
    };
    for (const key of ['Control+c', 'Control+x', 'Delete']) {
      // Each message names its command, so the previous one cannot satisfy the next (m4).
      await page.keyboard.press(key);
      await expect(page.getByTestId('status-message')).toContainText(
        `${NAMES[key]!} is not available`,
      );
    }
    const log = await hook(page, (h) => h.log().filter((e) => e.source === 'keyboard'));
    const edits = log.filter((e) => ['edit.copy', 'edit.cut', 'edit.delete'].includes(e.id));
    expect(
      edits.filter((e) => e.id !== 'edit.copy' || e.reason).map((e) => [e.id, e.ran, e.reason]),
    ).toEqual([
      ['edit.copy', false, 'disabled'],
      ['edit.cut', false, 'disabled'],
      ['edit.delete', false, 'disabled'],
    ]);
    expect(await rooms(page)).toEqual(project);
    expect(await hook(page, (h) => h.state().clipboard)).toEqual(before);
  });

  test('AC7: Backspace deletes like Delete; inside a pending combo it edits the combo', async ({
    page,
  }) => {
    await load(page, TWO);
    await selectRooms(page, 'A');
    await page.keyboard.press('s');
    await expect(page.getByTestId('combo-typed')).toHaveText('s');
    await page.keyboard.press('Backspace');
    await expect(page.getByTestId('combo-panel')).toHaveAttribute('data-active', 'false');
    expect((await rooms(page)).map((r) => r.id)).toEqual(['A', 'B']);
    const runs = await hook(page, (h) => h.log().filter((e) => e.id === 'edit.delete'));
    expect(runs).toEqual([]);
    await page.keyboard.press('Backspace');
    expect((await rooms(page)).map((r) => r.id)).toEqual(['B']);
  });

  test('AC8: delete, undo, cut and paste keep partners and overlaps right (A13.1)', async ({
    page,
  }) => {
    // B shares y 1..3 of A's east wall.
    await load(page, [room('A', 0, 0), room('B', 4, 1)]);
    const eastOf = async (roomId: string, face: string) =>
      hook(page, (h) => h.surfaces()).then((s) =>
        s.surfaces.find((x) => x.roomId === roomId && x.face === face),
      );
    const violations = () => hook(page, (h) => h.surfaces().violations);
    const before = await eastOf('A', 'east');
    expect(JSON.stringify(before)).toContain('B');
    expect(await violations()).toEqual([]);

    await selectRooms(page, 'B');
    await page.keyboard.press('Delete');
    const after = await eastOf('A', 'east');
    expect(after?.boundary).toBe('outdoors');
    expect(after?.partners).toEqual([]);
    expect(await violations()).toEqual([]);

    await page.keyboard.press('Control+z');
    expect(await eastOf('A', 'east')).toEqual(before);
    expect(await violations()).toEqual([]);

    await selectRooms(page, 'B');
    await page.keyboard.press('Control+x');
    expect(await violations()).toEqual([]);
    await page.keyboard.press('Control+v');
    const pasted = (await rooms(page)).find((r) => r.id !== 'A')!;
    expect(pasted.id).not.toBe('B');
    const now = await eastOf('A', 'east');
    expect(JSON.stringify(now).replaceAll(pasted.id, 'B')).toEqual(JSON.stringify(before));
    expect(await violations()).toEqual([]);
  });

  test('AC9: a mixed selection copies, pastes and deletes the room only (D38)', async ({
    page,
  }) => {
    await load(page, TWO);
    await hook(page, (h) => h.run('view.zoomExtents'));
    await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
    const mixed = async () => {
      // Real input: click A's wall, `s r` selects the room, Shift-click B's wall adds it (m2).
      const a = await pointOf(page, 'A', 'south');
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.up();
      await page.keyboard.press('s');
      await page.keyboard.press('r');
      const p = await pointOf(page, 'B', 'south');
      await page.mouse.move(p.x, p.y);
      await page.keyboard.down('Shift');
      await page.mouse.down();
      await page.mouse.up();
      await page.keyboard.up('Shift');
      expect(await selection(page)).toEqual([
        { kind: 'room', roomId: 'A' },
        { kind: 'surface', roomId: 'B', face: 'south' },
      ]);
    };
    await mixed();
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    const rs = await rooms(page);
    expect(rs).toHaveLength(3);
    expect(rs[2]!.name).toBe('A copy');
    const b = rs.find((r) => r.id === 'B');

    await mixed();
    await page.keyboard.press('Delete');
    const left = await rooms(page);
    expect(left.some((r) => r.id === 'A')).toBe(false);
    expect(left.find((r) => r.id === 'B')).toEqual(b);
    expect(await selection(page)).toEqual([{ kind: 'surface', roomId: 'B', face: 'south' }]);
    await page.keyboard.press('Control+z');
    expect((await rooms(page)).some((r) => r.id === 'A')).toBe(true);
  });
});
