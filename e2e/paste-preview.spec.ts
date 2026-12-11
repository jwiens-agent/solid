import { expect, test, type Page } from '@playwright/test';

// T15b: paste at cursor and paste adjacent, with real mouse and keyboard in both browsers.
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
  camera(): {
    animating: boolean;
    position: { x: number; y: number; z: number };
    target: { x: number; y: number; z: number };
  };
  viewport(): { frames: number } | null;
}
type HookWindow = Window & { __solid: Hook };
type Pt = { x: number; y: number };

/** Unit view direction (target - position) from the camera hook. */
const viewDir = (page: Page): Promise<number[]> =>
  hook(page, (h) => {
    const c = h.camera();
    const d = [c.target.x - c.position.x, c.target.y - c.position.y, c.target.z - c.position.z];
    const n = Math.hypot(d[0]!, d[1]!, d[2]!);
    return d.map((v) => v / n);
  });

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const selection = (page: Page) => hook(page, (h) => h.state().selection);
const mode = (page: Page) => hook(page, (h) => h.state().mode.kind);
const ghost = (page: Page) => hook(page, (h) => h.ghost());
const logIds = (page: Page) => hook(page, (h) => h.log()).then((l) => l.map((e) => e.id));
const undoCount = (page: Page) =>
  hook(page, (h) => h.log()).then((l) => l.filter((e) => e.id === 'edit.undo' && e.ran).length);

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

const snap = (v: number, g: number) => Math.round(v / g) * g;
const onGrid = (v: number, g: number) => Math.abs(v - snap(v, g)) < 1e-6;

const ONE = [room('A', 0, 0)];
const TWO = [room('A', 0, 0), room('B', 10, 0)];

test.describe('paste previews (T15b)', () => {
  test('AC1: at cursor follows the snapped cursor; a click places the copy there as one undo step', async ({
    page,
  }) => {
    await load(page, TWO);
    await copyRoom(page);
    const before = await rooms(page);
    const g = await hook(page, (h) => h.state().project.settings.gridSize);
    await page.keyboard.press('Control+Shift+v');
    expect(await mode(page)).toBe('pastePreview');
    const box = (await page.getByTestId('viewport').boundingBox())!;
    const seen: Ghost[] = [];
    for (const [fx, fy] of [
      [0.35, 0.3],
      [0.7, 0.75],
    ] as const) {
      await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy);
      await expect
        .poll(async () => {
          const gh = await ghost(page);
          return gh !== null && (seen.length === 0 || gh.bounds.min.x !== seen[0]!.bounds.min.x);
        })
        .toBe(true);
      seen.push((await ghost(page))!);
    }
    for (const gh of seen) {
      expect(gh.strategy).toBe('atCursor');
      expect(onGrid(gh.bounds.min.x, g)).toBe(true);
      expect(onGrid(gh.bounds.min.y, g)).toBe(true);
      expect(gh.bounds.min.z).toBe(0);
    }
    expect(await rooms(page)).toEqual(before);
    const target = seen[1]!.bounds.min;
    await page.mouse.down();
    await page.mouse.up();
    expect(await mode(page)).toBe('idle');
    const after = await rooms(page);
    expect(after).toHaveLength(3);
    expect(after[2]).toMatchObject({ x: target.x, y: target.y, base: 0 });
    expect(await selection(page)).toEqual([{ kind: 'room', roomId: after[2]!.id }]);
    await page.keyboard.press('Control+z');
    expect(await rooms(page)).toEqual(before);
  });

  test('AC2: Esc during the at-cursor preview changes nothing', async ({ page }) => {
    await load(page, TWO);
    await copyRoom(page);
    const before = await hook(page, (h) => ({
      rooms: h.state().project.model.rooms,
      sel: h.state().selection,
      undo: h.log().filter((e) => e.id === 'edit.undo').length,
    }));
    await page.keyboard.press('Control+Shift+v');
    const box = (await page.getByTestId('viewport').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    expect(await ghost(page)).not.toBeNull();
    await page.keyboard.press('Escape');
    expect(await mode(page)).toBe('idle');
    expect(await ghost(page)).toBeNull();
    expect(await rooms(page)).toEqual(before.rooms);
    expect(await selection(page)).toEqual(before.sel);
    await page.keyboard.press('Control+z'); // nothing of the paste to undo
    expect(await rooms(page)).toEqual(before.rooms);
  });

  test('AC3: paste adjacent sides, cycling, Enter; shared walls become internal', async ({
    page,
  }) => {
    await load(page, ONE);
    await copyRoom(page);
    await page.keyboard.press('p');
    await page.keyboard.press('a');
    expect(await mode(page)).toBe('pastePreview');
    const side = async () => (await ghost(page))!.state.side;
    expect(await side()).toBe('right');
    expect((await ghost(page))!.bounds.min).toEqual({ x: 4, y: 0, z: 0 });
    await page.keyboard.press('ArrowUp');
    expect((await ghost(page))!.bounds.min).toEqual({ x: 0, y: 3, z: 0 });
    await page.keyboard.press('PageUp');
    expect((await ghost(page))!.bounds.min).toEqual({ x: 0, y: 0, z: 3 });
    await page.keyboard.press('PageDown');
    expect((await ghost(page))!.bounds.min).toEqual({ x: 0, y: 0, z: -3 });
    const order = ['right', 'back', 'left', 'front', 'above', 'below'];
    await page.keyboard.press('ArrowRight');
    const seen: (string | undefined)[] = [await side()];
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      seen.push(await side());
    }
    expect(seen).toEqual(order);
    await page.keyboard.press('Shift+Tab');
    expect(await side()).toBe('above');
    await page.keyboard.press('Shift+Tab');
    expect(await side()).toBe('front');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    expect(await mode(page)).toBe('idle');
    const rs = await rooms(page);
    expect(rs).toHaveLength(2);
    expect(rs[1]).toMatchObject({ x: 4, y: 0, base: 0 });
    const s = await hook(page, (h) => h.surfaces());
    expect(s.violations).toEqual([]);
    const east = s.surfaces.find((x) => x.roomId === 'A' && x.face === 'east')!;
    expect(east.boundary).toBe('surface');
    expect(east.type?.effective).toBe('internalWall');
    expect(east.partners).toHaveLength(1);

    // Above: the original's roof becomes a ceiling.
    await page.keyboard.press('Control+z');
    await page.keyboard.press('p');
    await page.keyboard.press('a');
    await page.keyboard.press('PageUp');
    await page.keyboard.press('Enter');
    const up = await rooms(page);
    expect(up[1]).toMatchObject({ x: 0, y: 0, base: 3 });
    const s2 = await hook(page, (h) => h.surfaces());
    expect(s2.violations).toEqual([]);
    const roof = s2.surfaces.find((x) => x.roomId === 'A' && x.face === 'top')!;
    expect(roof.boundary).toBe('surface');
    expect(roof.type?.effective).toBe('ceiling');
  });

  test('AC4: a plain click also confirms paste adjacent; Esc cancels with no change', async ({
    page,
  }) => {
    await load(page, ONE);
    await copyRoom(page);
    await page.keyboard.press('p');
    await page.keyboard.press('a');
    await page.keyboard.press('Escape');
    expect(await mode(page)).toBe('idle');
    expect(await rooms(page)).toHaveLength(1);
    await page.keyboard.press('p');
    await page.keyboard.press('a');
    const box = (await page.getByTestId('viewport').boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6);
    await page.mouse.down();
    await page.mouse.up();
    expect(await mode(page)).toBe('idle');
    const rs = await rooms(page);
    expect(rs).toHaveLength(2);
    expect(rs[1]).toMatchObject({ x: 4, y: 0 });
  });

  test('AC5: arrows steer the ghost, other commands are refused, the camera still works', async ({
    page,
  }) => {
    await load(page, ONE);
    await copyRoom(page);
    // An undoable edit first (a nudge), so Ctrl+Z would have something to undo.
    const original = await rooms(page);
    await page.keyboard.press('ArrowRight');
    const edited = await rooms(page);
    expect(edited).not.toEqual(original);
    await page.keyboard.press('p');
    await page.keyboard.press('a');
    const before = await rooms(page);
    expect(before).toEqual(edited);
    await page.keyboard.press('ArrowLeft');
    expect((await ghost(page))!.state.side).toBe('left');
    expect(await rooms(page)).toEqual(before);
    expect(await logIds(page)).not.toContain('nudge.left');

    const msg = page.getByTestId('status-message');
    await page.keyboard.press('Control+z');
    await expect(msg).toContainText('Finish or cancel the paste first');
    expect(await rooms(page)).toEqual(before);
    expect(await undoCount(page)).toBe(0);
    // aria-disabled buttons still take a real click (the registry then refuses it)
    await page.locator('[data-command="edit.undo"]').click({ force: true });
    expect(await rooms(page)).toEqual(before);
    expect(await mode(page)).toBe('pastePreview');
    const refused = (await hook(page, (h) => h.log())).filter(
      (e) => e.id === 'edit.undo' && e.source !== 'keyboard',
    );
    expect(refused.length).toBeGreaterThan(0);
    expect(refused.every((e) => !e.ran && e.reason === 'mode')).toBe(true);
    expect(await undoCount(page)).toBe(0);

    // Camera gestures keep working: pan (middle drag), orbit (Shift + middle drag), the view key.
    const cam0 = await hook(page, (h) => JSON.stringify(h.camera()));
    const box = (await page.getByTestId('viewport').boundingBox())!;
    await page.mouse.move(box.x + 300, box.y + 300);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(box.x + 360, box.y + 330, { steps: 6 });
    await page.mouse.up({ button: 'middle' });
    const cam1 = await hook(page, (h) => JSON.stringify(h.camera()));
    expect(cam1).not.toBe(cam0);
    // A pan moves the camera but keeps the view direction.
    const dir1 = await viewDir(page);
    await page.keyboard.down('Shift');
    await page.mouse.move(box.x + 300, box.y + 300);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(box.x + 340, box.y + 270, { steps: 6 });
    await page.mouse.up({ button: 'middle' });
    await page.keyboard.up('Shift');
    expect(await hook(page, (h) => JSON.stringify(h.camera()))).not.toBe(cam1);
    // R1: an orbit changes the view direction (a pan would not).
    await expect
      .poll(async () => {
        const d = await viewDir(page);
        return Math.hypot(d[0]! - dir1[0]!, d[1]! - dir1[1]!, d[2]! - dir1[2]!);
      })
      .toBeGreaterThan(0.01);
    expect(await mode(page)).toBe('pastePreview');
    expect(await ghost(page)).not.toBeNull();
    await page.keyboard.press('v');
    await page.keyboard.press('t');
    expect(await logIds(page)).toContain('view.top');
    expect(await mode(page)).toBe('pastePreview');
    expect(await ghost(page)).not.toBeNull();
    // Esc ends the preview; the history was there all along, so Ctrl+Z undoes the nudge.
    await page.keyboard.press('Escape');
    expect(await mode(page)).toBe('idle');
    await page.keyboard.press('Control+z');
    expect(await rooms(page)).toEqual(original);
  });

  test('AC7: the toolbar buttons start the previews; Enter after a button click places once', async ({
    page,
  }) => {
    await load(page, ONE);
    await copyRoom(page);
    await page.locator('[data-command="edit.pasteAtCursor"]').click();
    expect(await mode(page)).toBe('pastePreview');
    expect((await ghost(page))!.strategy).toBe('atCursor');
    await page.keyboard.press('Escape');
    expect(await mode(page)).toBe('idle');
    await page.locator('[data-command="edit.pasteAdjacent"]').click();
    expect((await ghost(page))!.strategy).toBe('adjacent');
    await page.keyboard.press('Enter');
    expect(await mode(page)).toBe('idle');
    expect(await rooms(page)).toHaveLength(2);
    const starts = await hook(page, (h) => h.log()).then(
      (l) => l.filter((e) => e.id === 'edit.pasteAdjacent' && e.ran).length,
    );
    expect(starts).toBe(1);
  });

  test('AC10: starting a paste during a drag cancels the drag; the release does nothing', async ({
    page,
  }) => {
    await load(page, ONE);
    await copyRoom(page);
    const south = await pointOf(page, 'A', 'south');
    const north = await pointOf(page, 'A', 'north');
    await page.mouse.move(south.x, south.y);
    await page.mouse.down();
    await page.mouse.up();
    const sel = await selection(page);
    expect(sel).toEqual([{ kind: 'surface', roomId: 'A', face: 'south' }]);
    const rs = await rooms(page);
    const to = { x: south.x + (south.x - north.x) / 3, y: south.y + (south.y - north.y) / 3 };
    await page.mouse.move(south.x, south.y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(
        south.x + ((to.x - south.x) * i) / 8,
        south.y + ((to.y - south.y) * i) / 8,
      );
    }
    expect(await hook(page, (h) => h.dragPreview())).not.toBeNull();
    await page.keyboard.press('Control+Shift+v');
    expect(await mode(page)).toBe('pastePreview');
    expect(await hook(page, (h) => h.dragPreview())).toBeNull();
    await page.mouse.up();
    expect(await logIds(page)).not.toContain('surface.push');
    expect(await rooms(page)).toEqual(rs);
    expect(await mode(page)).toBe('pastePreview');
    expect(await ghost(page)).not.toBeNull();
    await page.keyboard.press('Escape');
    expect(await mode(page)).toBe('idle');
    expect(await rooms(page)).toEqual(rs);
    expect(await selection(page)).toEqual(sel);
  });
});
