import { expect, test, type Page } from '@playwright/test';
import {
  clickAt,
  clickEmpty,
  faceScreenPoint,
  pickRoom,
  pickSurface,
  runCommand,
  screenOf,
  selectionOf,
  type Pt,
} from './helpers/canvas';

// T30 (P2-R1, P2-1, P2-2): room-first selection, Esc steps up, and a canvas click commits an
// Inspector field first. Real mouse and keyboard input, in both browsers. Waits poll observable
// state with a bound; nothing sleeps (D48). The first describe shares one page load.

interface Room {
  id: string;
  width: number;
}
interface Hook {
  state(): {
    selection: { kind: string; roomId: string; face?: string }[];
    mode: { kind: string };
    project: { model: { rooms: Room[] } };
  };
  log(): { id: string; source: string; ran: boolean }[];
  camera(): { animating: boolean };
  viewport(): { frames: number } | null;
  dragPreview(): { roomId: string; face: string; distance: number } | null;
}
type HookWindow = Window & { __solid: Hook };

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const logIds = (page: Page) => hook(page, (h) => h.log()).then((l) => l.map((e) => e.id));
const runsOf = (page: Page, id: string) =>
  hook(page, (h) => h.log()).then((l) => l.filter((e) => e.id === id && e.ran));

const surf = (roomId: string, face: string) => ({ kind: 'surface', roomId, face });
const roomItem = (roomId: string) => ({ kind: 'room', roomId });
const expectSel = (page: Page, want: unknown[]) =>
  expect.poll(() => selectionOf(page), { timeout: 10_000 }).toEqual(want);

/** Three rooms in a row (A, B, C), 4 x 3 x 3 m. Returns their ids in order. */
async function load(page: Page, n = 3): Promise<string[]> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
  for (let i = 0; i < n; i++) {
    await runCommand(page, 'room.drawBox', {
      x: i * 10,
      y: 0,
      width: 4,
      depth: 3,
      base: 0,
      height: 3,
    });
  }
  await runCommand(page, 'view.zoomExtents');
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
  const ids = (await rooms(page)).map((r) => r.id);
  expect(ids).toHaveLength(n);
  return ids;
}

test.describe('room-first selection (P2-1)', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page;
  let ids: string[];

  test.beforeAll(async ({ browser }, info) => {
    page = await browser.newPage({ baseURL: info.project.use.baseURL });
    ids = await load(page);
  });
  test.afterAll(async () => {
    await page.close();
  });
  test.beforeEach(async () => {
    await runCommand(page, 'selection.clear');
    await expectSel(page, []);
  });

  test('click: unselected room -> room; then its surfaces; another room replaces', async () => {
    const [a, b] = ids as [string, string, string];
    const aSouth = await faceScreenPoint(page, a, 'south');
    const aTop = await faceScreenPoint(page, a, 'top');
    await clickAt(page, aSouth);
    await expectSel(page, [roomItem(a)]);
    await clickAt(page, aSouth);
    await expectSel(page, [surf(a, 'south')]);
    await clickAt(page, aTop);
    await expectSel(page, [surf(a, 'top')]);
    await clickAt(page, await faceScreenPoint(page, b, 'south'));
    await expectSel(page, [roomItem(b)]);
    await clickEmpty(page);
    await expectSel(page, []);
  });

  test('Shift-click adds a third room, removes it again, and removes a room-level room', async () => {
    const [a, b, c] = ids as [string, string, string];
    await clickAt(page, await faceScreenPoint(page, a, 'south'));
    await clickAt(page, await faceScreenPoint(page, b, 'south'), { shift: true });
    await expectSel(page, [roomItem(a), roomItem(b)]);
    await clickAt(page, await faceScreenPoint(page, c, 'south'), { shift: true });
    await expectSel(page, [roomItem(a), roomItem(b), roomItem(c)]);
    await clickAt(page, await faceScreenPoint(page, c, 'south'), { shift: true });
    await expectSel(page, [roomItem(a), roomItem(b)]);
    // Q20: Shift-click on a surface of a room selected as a whole removes the room.
    await clickAt(page, await faceScreenPoint(page, a, 'top'), { shift: true });
    await expectSel(page, [roomItem(b)]);
  });

  test('Shift-click on a second surface of the same room adds it; the last one off unselects the room', async () => {
    const [a] = ids as [string, string, string];
    const south = await faceScreenPoint(page, a, 'south');
    const top = await faceScreenPoint(page, a, 'top');
    await pickSurface(page, a, 'south');
    await clickAt(page, top, { shift: true });
    await expectSel(page, [surf(a, 'south'), surf(a, 'top')]);
    await clickAt(page, south, { shift: true });
    await expectSel(page, [surf(a, 'top')]);
    await clickAt(page, top, { shift: true });
    await expectSel(page, []);
  });

  test('an Inspector surface row still selects that surface; s r and Ctrl+A still work', async () => {
    const [a, b, c] = ids as [string, string, string];
    await clickAt(page, await faceScreenPoint(page, a, 'south'));
    await expectSel(page, [roomItem(a)]);
    await page.getByTestId('surface-row-top').getByRole('button').first().click();
    await expectSel(page, [surf(a, 'top')]);
    await page.keyboard.press('s');
    await page.keyboard.press('r');
    await expectSel(page, [roomItem(a)]);
    await page.keyboard.press('Control+a');
    await expectSel(page, [roomItem(a), roomItem(b), roomItem(c)]);
  });

  test('Esc steps up from surfaces to their rooms, then clears; nothing selected is harmless', async () => {
    const [a, b] = ids as [string, string, string];
    await pickSurface(page, a, 'south');
    await clickAt(page, await faceScreenPoint(page, b, 'south'), { shift: true });
    await expectSel(page, [surf(a, 'south'), roomItem(b)]);
    await page.keyboard.press('Escape');
    await expectSel(page, [roomItem(a), roomItem(b)]);
    await page.keyboard.press('Escape');
    await expectSel(page, []);
    const before = (await runsOf(page, 'selection.stepUp')).length;
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await runsOf(page, 'selection.stepUp')).length).toBe(before + 1);
    await expectSel(page, []);
  });

  test('the first click picks the room, so pickSurface needs its one retry (T29 carry-over)', async () => {
    const [, b] = ids as [string, string, string];
    const picks0 = (await runsOf(page, 'selection.pick')).length;
    await pickSurface(page, b, 'south');
    expect(await selectionOf(page)).toEqual([surf(b, 'south')]);
    // Two clicks ran: the first selected the room, the retry selected the surface.
    expect((await runsOf(page, 'selection.pick')).length - picks0).toBe(2);
  });
});

test.describe('commit before click (P2-2)', () => {
  test('a typed width commits first, then the click selects the surface; undo restores in order', async ({
    page,
  }) => {
    const [a] = await load(page, 2);
    await pickRoom(page, a!);
    const width = page.getByTestId('field-room.width');
    await width.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('6');
    await expect(width).toBeFocused();

    // A point on the south wall that is still on it after the width shrinks from 4 m to 6 ft.
    const onWall = await screenOf(page, { x: 0.5, y: 0, z: 1.5 });
    await clickAt(page, onWall);

    await expect.poll(async () => (await rooms(page))[0]!.width).toBeCloseTo(1.8288, 5);
    await expectSel(page, [surf(a!, 'south')]);
    await expect(width).not.toBeFocused();
    const ids = await logIds(page);
    const commit = ids.indexOf('room.setSize');
    const pick = ids.lastIndexOf('selection.pick');
    expect(commit).toBeGreaterThanOrEqual(0);
    expect(pick).toBeGreaterThan(commit);
    // The click ran after the commit, and no pick came before it that could have taken the click.
    expect(ids.slice(0, commit).filter((i) => i === 'selection.pick')).toHaveLength(1); // pickRoom's

    // One Ctrl+Z restores the old width only; the second undoes the step before (room B's draw).
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await rooms(page))[0]!.width).toBe(4);
    expect(await rooms(page)).toHaveLength(2);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await rooms(page)).length).toBe(1);
    expect((await rooms(page))[0]!.width).toBe(4);
  });
});

test.describe('Esc belongs to a drag or a paste preview first (P2-1, contexts unchanged)', () => {
  test('Esc during a surface drag cancels it and leaves the selection as it was', async ({
    page,
  }) => {
    const [a] = await load(page, 2);
    await pickSurface(page, a!, 'south');
    const south = await faceScreenPoint(page, a!, 'south');
    const north = await faceScreenPoint(page, a!, 'north');
    const to: Pt = {
      x: south.x + (south.x - north.x) * 0.4,
      y: south.y + (south.y - north.y) * 0.4,
    };
    await page.mouse.move(south.x, south.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await expect.poll(() => hook(page, (h) => h.dragPreview())).not.toBeNull();
    const before = await rooms(page);
    await page.keyboard.press('Escape');
    await expect.poll(() => hook(page, (h) => h.dragPreview())).toBeNull();
    await page.mouse.up();
    expect(await rooms(page)).toEqual(before);
    expect(await runsOf(page, 'surface.push')).toHaveLength(0);
    expect(await runsOf(page, 'selection.stepUp')).toHaveLength(0);
    await expectSel(page, [surf(a!, 'south')]);
  });

  test('Esc during a paste preview cancels it and leaves the selection as it was', async ({
    page,
  }) => {
    const [a] = await load(page, 2);
    await pickRoom(page, a!);
    await page.keyboard.press('Control+c');
    await expect.poll(async () => (await runsOf(page, 'edit.copy')).length).toBe(1);
    await page.keyboard.press('Control+Shift+v');
    await expect.poll(() => hook(page, (h) => h.state().mode.kind)).toBe('pastePreview');
    await page.keyboard.press('Escape');
    await expect.poll(() => hook(page, (h) => h.state().mode.kind)).toBe('idle');
    expect(await runsOf(page, 'selection.stepUp')).toHaveLength(0);
    expect(await rooms(page)).toHaveLength(2);
    await expectSel(page, [roomItem(a!)]);
  });
});

// Owner rule Q19/D46: a shortcut saved in Phase 1 (a second key on Clear selection) wins over the
// new default Esc -> Step selection up. The record is written before the app loads.
test.describe('saved Phase 1 shortcut (Q19/D46)', () => {
  test('Escape still runs selection.clear, one message, manager shows 0 conflicts and Save is on', async ({
    page,
  }) => {
    const record = JSON.stringify({
      format: 'keymap',
      version: 1,
      overrides: { 'selection.clear': ['Escape', 'Alt+u'] },
    });
    await page.addInitScript((r) => {
      if (!localStorage.getItem('solid.keymap.v1')) localStorage.setItem('solid.keymap.v1', r);
    }, record);
    await page.goto('/');
    await expect(page.getByTestId('viewport')).toBeVisible();
    await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
    const notices = await page.evaluate(
      () => (window as unknown as { __solidNotices: string[] }).__solidNotices,
    );
    expect(notices.filter((n) => n.includes('Step selection up'))).toEqual([
      'Shortcuts: "Escape" is bound to Clear selection, so "Step selection up" has no key now. Pick one in the shortcut manager.',
    ]);
    await runCommand(page, 'room.drawBox', {
      x: 0,
      y: 0,
      width: 4,
      depth: 3,
      base: 0,
      height: 3,
    });
    await runCommand(page, 'view.zoomExtents');
    await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
    const [a] = (await rooms(page)).map((r) => r.id) as [string];
    await pickSurface(page, a, 'south');
    await page.keyboard.press('Escape');
    await expectSel(page, []);
    expect(await runsOf(page, 'selection.clear')).toHaveLength(1);
    expect(await runsOf(page, 'selection.stepUp')).toHaveLength(0);
    // Loading wrote nothing: the stored record is still the Phase 1 one.
    expect(await page.evaluate(() => localStorage.getItem('solid.keymap.v1'))).toBe(record);
    await page.keyboard.press('k');
    await page.keyboard.press('m');
    await expect(page.getByTestId('shortcut-manager')).toBeVisible();
    await expect(page.getByTestId('conflict-summary')).toHaveAttribute('data-count', '0');
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
  });
});
