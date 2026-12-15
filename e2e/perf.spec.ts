import { expect, test, type Page } from '@playwright/test';
import { pickRoom, pickSurface } from './helpers/canvas';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// T18: responsiveness with 50 rooms (R4.6). Scripted orbit, pan, surface drag, 20 nudges and a
// paste-at-cursor ghost of 10 rooms on a generated 25x2 fixture, all with real mouse and keyboard
// input. The sandbox numbers are the gate (AC1). With CI set the spec runs in report-only mode:
// it logs the numbers and never fails on them (AC2), because runner hardware varies. The
// correctness checks (AC3) always run.

const FIXTURE = readFileSync(resolve('e2e/fixtures/rooms-50.solid.json'), 'utf8');
const ROOMS = 50;
// 5x5 grid on 2 storeys: shared walls on both storeys, plus the floor/ceiling pairs.
const WALL_PAIRS = 2 * (5 * 4 + 5 * 4);
const FLOOR_PAIRS = 25;
const PAIR_SURFACES = 2 * (WALL_PAIRS + FLOOR_PAIRS);

// Orbit/pan frame intervals have no sandbox gate (owner decision, T18 AC1 option b): software
// rendering sets a frame floor of its own. They are measured and logged; the Mac walk (T19, AC4) judges them.
const LIMITS = { eventP95: 8, frameP95: null as number | null };
const reportOnly = !!process.env.CI;

interface Surf {
  roomId: string;
  face: string;
  boundary: string;
  type: { effective: string };
  partners: unknown[];
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): {
    project: {
      model: { rooms: { id: string; x: number; y: number; base: number }[] };
      settings: { gridSize: number };
    };
    mode: { kind: string };
    selection: { kind: string; roomId: string; face?: string }[];
  };
  log(): { id: string; ran: boolean }[];
  surfaces(): { surfaces: Surf[]; violations: string[] };
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
  camera(): { animating: boolean };
  viewport(): { frames: number } | null;
  ghost(): unknown;
  dragPreview(): { distance: number } | null;
  perf(opts?: { reset?: boolean }): { events: { kind: string; ms: number }[]; frames: number[] };
}
type HookWindow = Window & { __solid: Hook };
type Pt = { x: number; y: number };
type Ev = { kind: string; ms: number };

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const partnered = (page: Page) =>
  hook(page, (h) => h.surfaces().surfaces.filter((s) => s.partners.length > 0).length);

function stats(xs: number[]): { n: number; median: number; p95: number; max: number } {
  const s = [...xs].sort((a, b) => a - b);
  const at = (q: number) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1))]!;
  return { n: s.length, median: at(0.5), p95: at(0.95), max: s[s.length - 1]! };
}

/** Logs the numbers (always) and checks the limit unless this is a CI run. */
function report(label: string, xs: number[], limit: number | null, project: string): void {
  const st = stats(xs);
  const top = [...xs]
    .sort((a, b) => b - a)
    .slice(0, 3)
    .map((v) => v.toFixed(1))
    .join('/');
  const line = `PERF ${project} ${label}: n=${st.n} median=${st.median.toFixed(2)}ms p95=${st.p95.toFixed(2)}ms max=${st.max.toFixed(2)}ms top3=${top} limit=${limit === null ? 'none' : `${limit}ms`}${reportOnly || limit === null ? ' (report only)' : ''}`;
  console.log(line);
  test.info().annotations.push({ type: 'perf', description: line });
  expect(st.n, `${label}: no samples`).toBeGreaterThan(0);
  if (!reportOnly && limit !== null) expect(st.p95, line).toBeLessThanOrEqual(limit);
}

async function load(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
  await page.evaluate(
    (t) => (window as unknown as HookWindow).__solid.run('file.open', { text: t }),
    FIXTURE,
  );
  await expect.poll(async () => (await rooms(page)).length).toBe(ROOMS);
  await hook(page, (h) => h.run('view.zoomExtents'));
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
}

/** A face's centre on the page; polls for up to 10 s and re-moves the mouse on a null read. */
async function pointOf(page: Page, id: string, face: string): Promise<Pt> {
  const box = (await page.getByTestId('viewport').boundingBox())!;
  let p: Pt | null = null;
  await expect
    .poll(
      async () => {
        p = await page.evaluate(
          ([r, f]) => (window as unknown as HookWindow).__solid.screenPoint(r!, f!),
          [id, face],
        );
        if (p === null) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        return p !== null && p.x > box.x && p.x < box.x + box.width;
      },
      { timeout: 10_000 },
    )
    .toBe(true);
  return p!;
}

const reset = (page: Page) => hook(page, (h) => h.perf({ reset: true }));
const perf = (page: Page) => hook(page, (h) => h.perf());
const times = (events: Ev[], kind: string) =>
  events.filter((e) => e.kind === kind).map((e) => e.ms);

/** A scripted Shift+middle orbit of 40 moves; returns the frame intervals seen. */
async function orbitFrames(page: Page): Promise<number[]> {
  const box = (await page.getByTestId('viewport').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await reset(page);
  await page.mouse.move(x, y);
  await page.keyboard.down('Shift');
  await page.mouse.down({ button: 'middle' });
  for (let i = 1; i <= 40; i++) await page.mouse.move(x + i * 4, y + i * 1.5);
  await page.mouse.up({ button: 'middle' });
  await page.keyboard.up('Shift');
  return (await perf(page)).frames;
}

test.describe('responsiveness with 50 rooms (T18)', () => {
  test.beforeEach(async ({ page }) => {
    await load(page);
  });

  test('the fixture has 50 rooms and the generated partner count', async ({ page }) => {
    expect(await rooms(page)).toHaveLength(ROOMS);
    const s = await hook(page, (h) => h.surfaces());
    expect(s.violations).toEqual([]);
    expect(s.surfaces.filter((x) => x.partners.length > 0)).toHaveLength(PAIR_SURFACES);
  });

  test('orbit and pan: frame intervals', async ({ page }, info) => {
    const box = (await page.getByTestId('viewport').boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await orbitFrames(page); // warm-up: first frames build shaders and caches
    const orbit = { frames: await orbitFrames(page) };
    await reset(page);
    await page.mouse.move(x, y);
    await page.mouse.down({ button: 'middle' });
    for (let i = 1; i <= 20; i++) await page.mouse.move(x - i * 4, y - i * 2);
    await page.mouse.up({ button: 'middle' });
    const pan = await perf(page);

    // Control: the same orbit with 2 rooms. Software rendering in the sandbox has a frame floor
    // of its own (80-100 ms, the same with 2 rooms), so the control is reported next to the 50-room numbers (report only).
    const two = JSON.parse(FIXTURE) as { rooms: unknown[] };
    two.rooms = two.rooms.slice(0, 2);
    await page.evaluate(
      (t) => (window as unknown as HookWindow).__solid.run('file.open', { text: t }),
      JSON.stringify(two),
    );
    await expect.poll(async () => (await rooms(page)).length).toBe(2);
    await hook(page, (h) => h.run('view.zoomExtents'));
    await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
    await orbitFrames(page);
    const control = stats((await orbitFrames(page)).slice(1));
    const line = `PERF ${info.project.name} control, 2 rooms, orbit frame interval: median=${control.median.toFixed(2)}ms p95=${control.p95.toFixed(2)}ms max=${control.max.toFixed(2)}ms`;
    console.log(line);
    info.annotations.push({ type: 'perf', description: line });

    report('orbit frame interval', orbit.frames.slice(1), LIMITS.frameP95, info.project.name);
    report('pan frame interval', pan.frames.slice(1), LIMITS.frameP95, info.project.name);
  });

  test('surface drag: pointermove time (plain-box preview; no model is derived on a move)', async ({
    page,
  }, info) => {
    const south = await pointOf(page, 'r1-2-0', 'south');
    const north = await pointOf(page, 'r1-2-0', 'north');
    await pickSurface(page, 'r1-2-0', 'south');
    expect(await hook(page, (h) => h.state().selection)).toEqual([
      { kind: 'surface', roomId: 'r1-2-0', face: 'south' },
    ]);
    const before = await rooms(page);
    const dx = south.x - north.x;
    const dy = south.y - north.y;
    await page.mouse.move(south.x, south.y);
    await page.mouse.down();
    await reset(page);
    for (let i = 1; i <= 50; i++) {
      await page.mouse.move(south.x + (dx * i) / 50, south.y + (dy * i) / 50);
    }
    expect(await hook(page, (h) => h.dragPreview())).not.toBeNull();
    const drag = await perf(page);
    await page.mouse.up();
    const pushes = await hook(page, (h) => h.log().filter((e) => e.id === 'surface.push' && e.ran));
    expect(pushes).toHaveLength(1);
    report('drag pointermove', times(drag.events, 'drag'), LIMITS.eventP95, info.project.name);
    await page.keyboard.press('Control+z');
    expect(await rooms(page)).toEqual(before);
    expect((await hook(page, (h) => h.surfaces())).violations).toEqual([]);
  });

  test('20 nudges: time, one undo step each, surfaces stay correct', async ({ page }, info) => {
    const before = await rooms(page);
    const id = 'r1-4-4';
    await pickRoom(page, id, 'north');
    await hook(page, (h) => h.run('selection.selectRoom'));
    expect(await hook(page, (h) => h.state().selection)).toEqual([{ kind: 'room', roomId: id }]);
    const g = await hook(page, (h) => h.state().project.settings.gridSize);
    const y0 = before.find((r) => r.id === id)!.y;
    const yOf = async () => (await rooms(page)).find((r) => r.id === id)!.y;
    // Warm-up: three nudges, undone, so first-use costs stay out of the measured 20.
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z');
    expect(await yOf()).toBeCloseTo(y0, 6);
    await reset(page);
    for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowUp');
    const nudges = await perf(page);
    // T32: the first nudge ends on the next grid line, the other 19 are one step each.
    const firstLine = (Math.floor(y0 / g + 1e-9) + 1) * g;
    expect(await yOf()).toBeCloseTo(firstLine + 19 * g, 6);
    const s = await hook(page, (h) => h.surfaces());
    expect(s.violations).toEqual([]);
    // The room left the grid: its south wall faces outside now and has no partner.
    const south = s.surfaces.find((x) => x.roomId === id && x.face === 'south')!;
    expect(south.type.effective).toBe('externalWall');
    expect(south.partners).toHaveLength(0);
    expect(times(nudges.events, 'nudge.up')).toHaveLength(20);
    report('nudge', times(nudges.events, 'nudge.up'), LIMITS.eventP95, info.project.name);

    // One undo step each: the first undo takes back exactly one nudge, 19 more reach the start.
    await page.keyboard.press('Control+z');
    expect(await yOf()).toBeCloseTo(firstLine + 18 * g, 6);
    for (let i = 0; i < 19; i++) await page.keyboard.press('Control+z');
    expect(await rooms(page)).toEqual(before);
    expect(await partnered(page)).toBe(PAIR_SURFACES);
    expect((await hook(page, (h) => h.surfaces())).violations).toEqual([]);
  });

  test('paste ghost of 10 rooms: pointermove time over 50 moves', async ({ page }, info) => {
    const ids = Array.from({ length: 10 }, (_, i) => `r0-${i % 5}-${Math.floor(i / 5)}`);
    await page.evaluate((list) => {
      const h = (window as unknown as HookWindow).__solid;
      list.forEach((roomId, i) =>
        h.run('selection.selectSurface', { roomId, face: 'south', toggle: i > 0 }),
      );
      h.run('selection.selectRoom');
    }, ids);
    expect(await hook(page, (h) => h.state().selection)).toHaveLength(10);
    await hook(page, (h) => h.run('edit.copy'));
    await hook(page, (h) => h.run('edit.pasteAtCursor'));
    expect(await hook(page, (h) => h.state().mode.kind)).toBe('pastePreview');
    const box = (await page.getByTestId('viewport').boundingBox())!;
    await expect
      .poll(
        async () => {
          await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
          return hook(page, (h) => h.ghost() !== null);
        },
        { timeout: 10_000 },
      )
      .toBe(true);
    await reset(page);
    for (let i = 0; i < 50; i++) {
      await page.mouse.move(
        box.x + box.width * (0.3 + (0.4 * i) / 50),
        box.y + box.height * (0.3 + (0.3 * ((i * 7) % 50)) / 50),
      );
    }
    const ghost = await perf(page);
    report('ghost pointermove', times(ghost.events, 'ghost'), LIMITS.eventP95, info.project.name);
    await page.keyboard.press('Escape');
    expect(await hook(page, (h) => h.state().mode.kind)).toBe('idle');
    expect(await rooms(page)).toHaveLength(ROOMS);
  });
});
