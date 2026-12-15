import { expect, test, type Page } from '@playwright/test';
import { pickSurface } from './helpers/canvas';

// T12 selection, with real mouse and keyboard input in both browsers (PLAN T12 AC 1-4, and the
// T16 carry-forward: Esc -> selection.stepUp (T30, D53) through the real shortcut manager).

interface SelItem {
  kind: string;
  roomId: string;
  face?: string;
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): { selection: SelItem[]; project: { model: { rooms: { id: string }[] } } };
  camera(): {
    animating: boolean;
    pivot: { x: number; y: number; z: number };
    position: { x: number; y: number; z: number };
  };
  log(): { id: string; source: string; ran: boolean; reason?: string }[];
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
  viewport(): { frames: number } | null;
}
type HookWindow = Window & { __solid: Hook };

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const selection = (page: Page) => hook(page, (h) => h.state().selection);
const runsOf = (page: Page, id: string) =>
  hook(page, (h) => h.log()).then((l) => l.filter((e) => e.id === id));

// Two rooms side by side, 3 m high. Room ids come from the model.
async function load(page: Page): Promise<{ a: string; b: string }> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
  await hook(page, (h) => {
    h.run('room.drawBox', { x: 0, y: 0, width: 4, depth: 3, base: 0, height: 3 });
    h.run('room.drawBox', { x: 10, y: 0, width: 4, depth: 3, base: 0, height: 3 });
    return h.run('view.zoomExtents');
  });
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
  const ids = await hook(page, (h) => h.state().project.model.rooms.map((r) => r.id));
  return { a: ids[0]!, b: ids[1]! };
}

async function pointOf(page: Page, id: string, face: string) {
  // The first frame after a view change can be stale; wait for a point inside the canvas.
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

async function click(page: Page, p: { x: number; y: number }, shift = false) {
  await page.mouse.move(p.x, p.y);
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.down();
  await page.mouse.up();
  if (shift) await page.keyboard.up('Shift');
}

const surf = (roomId: string, face: string) => ({ kind: 'surface', roomId, face });

test.describe('selection (T12)', () => {
  test('click selects a wall, Shift-click adds and removes, empty space clears (AC1)', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const { a, b } = await load(page);
    const pb = await pointOf(page, b, 'south');

    await pickSurface(page, a, 'south');
    expect(await selection(page)).toEqual([surf(a, 'south')]);
    // D68.2 (P2-R1.4, D52): Shift-click on a surface of an unselected room adds the room.
    await click(page, pb, true);
    expect(await selection(page)).toEqual([surf(a, 'south'), { kind: 'room', roomId: b }]);
    // Shift-click on a surface of a room selected as a whole removes the room.
    await click(page, pb, true);
    expect(await selection(page)).toEqual([surf(a, 'south')]);
    // A plain click on another room's surface replaces the selection (pickSurface: room, then surface).
    await pickSurface(page, b, 'south');
    expect(await selection(page)).toEqual([surf(b, 'south')]);
    // Shift-click on empty space keeps it; a plain click on empty space clears it.
    const box = (await page.getByTestId('viewport').boundingBox())!;
    const empty = { x: box.x + 12, y: box.y + box.height / 2 };
    await click(page, empty, true);
    expect(await selection(page)).toHaveLength(1);
    await click(page, empty);
    expect(await selection(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('the selected surface is drawn highlighted (R5.5)', async ({ page }) => {
    const { a } = await load(page);
    const p = await pointOf(page, a, 'south');
    const readPixel = () =>
      page.getByTestId('viewport').evaluate((canvas: HTMLCanvasElement, pt) => {
        const gl = canvas.getContext('webgl2') as WebGL2RenderingContext;
        const r = canvas.getBoundingClientRect();
        const px = Math.round((pt.x - r.left) * (gl.drawingBufferWidth / r.width));
        const py = Math.round(
          gl.drawingBufferHeight - (pt.y - r.top) * (gl.drawingBufferHeight / r.height),
        );
        const out = new Uint8Array(4);
        gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out);
        return [out[0]!, out[1]!, out[2]!];
      }, p);
    // External wall blue before; after the click the pixel is pulled toward the yellow highlight.
    // The first frame after a change is stale, so poll.
    await expect.poll(readPixel).toEqual([0x4a, 0x90, 0xd9]);
    await pickSurface(page, a, 'south');
    await expect.poll(async () => (await readPixel())[0]).toBeGreaterThan(0x4a + 40);
    // D68.2 (P2-R1.8): the first Esc steps up to the room (still highlighted), the second clears.
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect.poll(readPixel).toEqual([0x4a, 0x90, 0xd9]);
  });

  test('s r selects the whole room; with nothing selected it is not available (AC2)', async ({
    page,
  }) => {
    const { a } = await load(page);
    await page.keyboard.press('s');
    await page.keyboard.press('r');
    expect(await selection(page)).toEqual([]);
    const refused = await runsOf(page, 'selection.selectRoom');
    expect(refused.map((e) => [e.source, e.ran, e.reason])).toEqual([
      ['keyboard', false, 'disabled'],
    ]);
    await expect(page.getByTestId('status-message')).toContainText('not available');

    await pickSurface(page, a, 'south');
    expect(await selection(page)).toEqual([surf(a, 'south')]);
    await page.keyboard.press('s');
    await page.keyboard.press('r');
    expect(await selection(page)).toEqual([{ kind: 'room', roomId: a }]);
  });

  test('Esc steps up then clears; Esc with a combo pending only cancels the combo (AC3)', async ({
    page,
  }) => {
    const { a } = await load(page);
    await pickSurface(page, a, 'south');
    await page.keyboard.press('s');
    await expect(page.getByTestId('combo-panel')).toHaveAttribute('data-active', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('combo-panel')).toHaveAttribute('data-active', 'false');
    expect(await selection(page)).toEqual([surf(a, 'south')]);
    expect(await runsOf(page, 'selection.stepUp')).toEqual([]);
    // D68.2 (D53): Esc runs selection.stepUp: surface -> its room -> nothing.
    await page.keyboard.press('Escape');
    expect(await selection(page)).toEqual([{ kind: 'room', roomId: a }]);
    await page.keyboard.press('Escape');
    expect(await selection(page)).toEqual([]);
    expect((await runsOf(page, 'selection.stepUp')).map((e) => e.source)).toEqual([
      'keyboard',
      'keyboard',
    ]);
    expect(await runsOf(page, 'selection.clear')).toEqual([]);
  });

  test('Ctrl+A selects every room', async ({ page }) => {
    const { a, b } = await load(page);
    await page.keyboard.press('Control+a');
    expect(await selection(page)).toEqual([
      { kind: 'room', roomId: a },
      { kind: 'room', roomId: b },
    ]);
  });

  test('the orbit pivot is the selected room, else the model centre (AC4, R4.5)', async ({
    page,
  }) => {
    const { a } = await load(page);
    const box = (await page.getByTestId('viewport').boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const orbit = async () => {
      await page.mouse.move(cx, cy);
      await page.keyboard.down('Shift');
      await page.mouse.down({ button: 'middle' });
      await page.mouse.move(cx + 40, cy + 10, { steps: 5 });
      await page.mouse.move(cx + 80, cy + 20, { steps: 5 });
      // The pivot is read while the button is still held.
      const pivot = await hook(page, (h) => h.camera().pivot);
      await page.mouse.up({ button: 'middle' });
      await page.keyboard.up('Shift');
      return pivot;
    };
    // Nothing selected: the centre of both rooms (x 0..14, y 0..3, z 0..3).
    const none = await orbit();
    expect(none.x).toBeCloseTo(7, 5);
    expect(none.y).toBeCloseTo(1.5, 5);
    expect(none.z).toBeCloseTo(1.5, 5);

    await hook(page, (h) => h.run('view.home'));
    await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
    await pickSurface(page, a, 'south');
    await page.keyboard.press('s');
    await page.keyboard.press('r');
    expect(await selection(page)).toEqual([{ kind: 'room', roomId: a }]);
    const before = await hook(page, (h) => h.camera().position);
    const room = await orbit();
    expect(room.x).toBeCloseTo(2, 5);
    expect(room.y).toBeCloseTo(1.5, 5);
    expect(room.z).toBeCloseTo(1.5, 5);
    const after = await hook(page, (h) => h.camera().position);
    expect(after).not.toEqual(before);
  });

  test('the tool that gets a press keeps it: a click is not split by a tool change', async ({
    page,
  }) => {
    const { a } = await load(page);
    const p = await pointOf(page, a, 'south');
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await hook(page, (h) => h.run('room.drawBox')); // switch to the draw tool mid-press
    await page.mouse.up();
    // The select tool owned the press, so the click still selected (the room, D52), and the draw
    // tool saw none.
    expect(await selection(page)).toEqual([{ kind: 'room', roomId: a }]);
    expect(
      await hook(
        page,
        (h) => (h as unknown as { drawPreview(): { phase: string } }).drawPreview().phase,
      ),
    ).toBe('idle');
  });
});

test.describe('Esc is rebindable through the real shortcut manager (T16 check 11)', () => {
  test('remove Esc from Step selection up, Save; reopen, Reset it, Save', async ({ page }) => {
    const { a } = await load(page);
    const open = async () => {
      await page.keyboard.press('k');
      await page.keyboard.press('m');
      await expect(page.getByTestId('shortcut-manager')).toBeVisible();
    };
    const row = page.locator('[data-testid="command-row"][data-command="selection.stepUp"]');

    await pickSurface(page, a, 'south');
    expect(await selection(page)).toHaveLength(1);

    await open();
    await row.getByRole('button', { name: 'Remove Escape from Step selection up' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByTestId('shortcut-manager')).toHaveCount(0);

    await page.keyboard.press('Escape');
    expect(await selection(page)).toHaveLength(1);
    expect(await runsOf(page, 'selection.stepUp')).toEqual([]);

    await open();
    await row.getByRole('button', { name: 'Reset Step selection up' }).click();
    await expect(row.locator('[data-testid="chip"][data-keys="Escape"]')).toBeVisible();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByTestId('shortcut-manager')).toHaveCount(0);

    await page.keyboard.press('Escape');
    expect(await selection(page)).toEqual([{ kind: 'room', roomId: a }]); // the surface steps up
    expect((await runsOf(page, 'selection.stepUp')).map((e) => e.ran)).toEqual([true]);
  });
});
