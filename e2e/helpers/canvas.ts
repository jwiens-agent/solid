import { expect, type Page } from '@playwright/test';

// Shared e2e helpers for the canvas (PLAN T29, D66). Frozen for Phase 2: a task that needs another
// helper puts it in its own spec or in a new e2e/helpers/<topic>.ts it owns.
// Every wait polls state the page shows, with a bound. None sleeps.

export interface Pt {
  x: number;
  y: number;
}
export interface World {
  x: number;
  y: number;
  z: number;
}
export interface SelItem {
  kind: string;
  roomId: string;
  face?: string;
}

interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): { selection: SelItem[] };
  camera(): { animating: boolean };
  screenPoint(roomId: string, face: string): Pt | null;
  screenOf(point: World): Pt | null;
}
type HookWindow = Window & { __solid: Hook };

const BOUND = { timeout: 10_000 };

/** The selection now. */
export const selectionOf = (page: Page): Promise<SelItem[]> =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.state().selection);

async function canvasBox(page: Page) {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('the viewport is not on the page');
  return box;
}

/**
 * Where a world point shows on the page. The first frame after a view change can be stale, so this
 * waits (bounded) for a point inside the canvas, and fails with the last value when none comes.
 */
export async function screenOf(page: Page, point: World): Promise<Pt> {
  const box = await canvasBox(page);
  let p: Pt | null = null;
  await expect
    .poll(async () => {
      p = await page.evaluate((w) => (window as unknown as HookWindow).__solid.screenOf(w), point);
      return (
        p !== null &&
        p.x > box.x &&
        p.x < box.x + box.width &&
        p.y > box.y &&
        p.y < box.y + box.height
      );
    }, BOUND)
    .toBe(true);
  return p!;
}

/** Where the centre of a face shows on the page (same wait as `screenOf`). */
export async function faceScreenPoint(page: Page, roomId: string, face: string): Promise<Pt> {
  const box = await canvasBox(page);
  let p: Pt | null = null;
  await expect
    .poll(async () => {
      p = await page.evaluate(
        ([r, f]) => (window as unknown as HookWindow).__solid.screenPoint(r!, f!),
        [roomId, face],
      );
      return (
        p !== null &&
        p.x > box.x &&
        p.x < box.x + box.width &&
        p.y > box.y &&
        p.y < box.y + box.height
      );
    }, BOUND)
    .toBe(true);
  return p!;
}

/** A real mouse click (move, press, release), optionally with Shift held. */
export async function clickAt(page: Page, p: Pt, opts: { shift?: boolean } = {}): Promise<void> {
  await page.mouse.move(p.x, p.y);
  if (opts.shift) await page.keyboard.down('Shift');
  try {
    await page.mouse.down();
    await page.mouse.up();
  } finally {
    if (opts.shift) await page.keyboard.up('Shift');
  }
}

const describe = (sel: SelItem[]) =>
  JSON.stringify(
    sel.map((i) => (i.face ? `${i.kind}:${i.roomId}:${i.face}` : `${i.kind}:${i.roomId}`)),
  );

/**
 * Selects exactly the surface `roomId:face` with real clicks. Under the Phase 1 click rule one click
 * does it. Under the Phase 2 rule (D52) a first click on an unselected room selects the room, so a
 * second click is needed. That is the only retry: one more click, never a loop. If the selection is
 * still not exactly that surface, it fails and says what the selection is.
 */
export async function pickSurface(page: Page, roomId: string, face: string): Promise<void> {
  const p = await faceScreenPoint(page, roomId, face);
  const isIt = (sel: SelItem[]) =>
    sel.length === 1 &&
    sel[0]!.kind === 'surface' &&
    sel[0]!.roomId === roomId &&
    sel[0]!.face === face;
  await clickAt(page, p);
  let sel = await selectionOf(page);
  if (isIt(sel)) return;
  await clickAt(page, p);
  sel = await selectionOf(page);
  if (!isIt(sel)) {
    throw new Error(
      `pickSurface(${roomId}, ${face}): after two clicks at (${Math.round(p.x)}, ${Math.round(p.y)}) the selection is ${describe(sel)}`,
    );
  }
}

/**
 * Selects exactly the room `roomId`: one click on one of its faces, then, if the Phase 1 rule picked
 * the surface instead, `selection.selectRoom` (the `s r` command). Fails with the selection if that
 * is not exactly the room.
 */
export async function pickRoom(page: Page, roomId: string, face = 'south'): Promise<void> {
  const isIt = (sel: SelItem[]) =>
    sel.length === 1 && sel[0]!.kind === 'room' && sel[0]!.roomId === roomId;
  await clickAt(page, await faceScreenPoint(page, roomId, face));
  let sel = await selectionOf(page);
  if (!isIt(sel)) {
    await runCommand(page, 'selection.selectRoom');
    sel = await selectionOf(page);
  }
  if (!isIt(sel)) throw new Error(`pickRoom(${roomId}): the selection is ${describe(sel)}`);
}

/** A click on empty canvas: left of the middle by default. With Shift it must keep the selection. */
export async function clickEmpty(
  page: Page,
  opts: { shift?: boolean; at?: Pt } = {},
): Promise<void> {
  const box = await canvasBox(page);
  const at = opts.at ?? { x: box.x + 12, y: box.y + box.height / 2 };
  await clickAt(page, at, { shift: opts.shift });
}

/** Press at `from`, move to `to` in `steps` equal moves, release. */
export async function dragOnCanvas(page: Page, from: Pt, to: Pt, steps = 10): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  try {
    await page.mouse.move(to.x, to.y, { steps: Math.max(1, steps) });
  } finally {
    await page.mouse.up();
  }
}

/** Runs a command through the hook and returns its result. */
export function runCommand(
  page: Page,
  id: string,
  args?: unknown,
): Promise<{ ran: boolean; reason?: string }> {
  return page.evaluate(([i, a]) => (window as unknown as HookWindow).__solid.run(i as string, a), [
    id,
    args,
  ] as const);
}

export type ViewName =
  'home' | 'zoomExtents' | 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right';

/** Runs `view.<name>` and waits (bounded) until the view animation has ended. */
export async function setView(page: Page, name: ViewName): Promise<void> {
  const r = await runCommand(page, `view.${name}`);
  if (!r.ran) throw new Error(`setView(${name}) did not run: ${r.reason ?? 'no reason given'}`);
  await expect
    .poll(
      () => page.evaluate(() => (window as unknown as HookWindow).__solid.camera().animating),
      BOUND,
    )
    .toBe(false);
}
