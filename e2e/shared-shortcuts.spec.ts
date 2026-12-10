import { expect, test, type Page } from '@playwright/test';

// T15b, shortcuts that share keys across contexts (R3.6, R3.9, A9, D35), real keys, both browsers.
//   AC 6: the manager with the paste preview commands (rebinding, no false conflicts, markers).
//   AC 9: PageUp on nudge.up (global) and paste.side.above (paste preview), each in its own context.

interface Room {
  id: string;
  x: number;
  y: number;
  base: number;
  depth: number;
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean };
  state(): {
    project: { model: { rooms: Room[] } };
    mode: { kind: string };
    selection: { kind: string; roomId: string; face?: string }[];
  };
  log(): { id: string; source: string; ran: boolean }[];
  ghost(): { state: { side?: string } } | null;
  screenPoint(roomId: string, face: string): { x: number; y: number } | null;
  camera(): { animating: boolean };
  viewport(): { frames: number } | null;
}
type HookWindow = Window & { __solid: Hook };

const hook = <T>(page: Page, fn: (h: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
const rooms = (page: Page) => hook(page, (h) => h.state().project.model.rooms);
const mode = (page: Page) => hook(page, (h) => h.state().mode.kind);
const runs = (page: Page, id: string) =>
  hook(page, (h) => h.log()).then((l) => l.filter((e) => e.id === id && e.ran));

const room = (id: string, x: number, y: number) => ({
  id,
  name: id,
  x,
  y,
  width: 4,
  depth: 3,
  base: 0,
  height: 3,
  typeOverrides: {},
});
const text = JSON.stringify({
  format: 'solid-project',
  schemaVersion: 1,
  units: 'IP',
  gridSize: 0.3048,
  snap: true,
  northAngle: 0,
  site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
  rooms: [room('A', 0, 0)],
});

/** Opens the app and a one-room project. `fresh` clears the stored preferences first. */
async function start(page: Page, fresh: boolean): Promise<void> {
  await page.goto('/');
  if (fresh) {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  }
  await expect(page.getByTestId('viewport')).toBeVisible();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid?.viewport());
  await page.evaluate(
    (t) => (window as unknown as HookWindow).__solid.run('file.open', { text: t }),
    text,
  );
  await expect.poll(async () => (await rooms(page)).length).toBe(1);
  await hook(page, (h) => h.run('view.zoomExtents'));
  await expect.poll(() => hook(page, (h) => h.camera().animating)).toBe(false);
}

async function clickWall(page: Page, face: string): Promise<void> {
  const box = (await page.getByTestId('viewport').boundingBox())!;
  let p: { x: number; y: number } | null = null;
  await expect
    .poll(async () => {
      p = await page.evaluate(
        (f) => (window as unknown as HookWindow).__solid.screenPoint('A', f),
        face,
      );
      return p !== null && p.x > box.x && p.x < box.x + box.width;
    })
    .toBe(true);
  await page.mouse.move(p!.x, p!.y);
  await page.mouse.down();
  await page.mouse.up();
}

async function selectAndCopyRoom(page: Page): Promise<void> {
  await clickWall(page, 'south');
  await page.keyboard.press('s');
  await page.keyboard.press('r');
  await page.keyboard.press('Control+c');
  expect((await runs(page, 'edit.copy')).length).toBeGreaterThan(0);
}

async function openManager(page: Page): Promise<void> {
  await page.keyboard.press('k');
  await page.keyboard.press('m');
  await expect(page.getByTestId('shortcut-manager')).toBeVisible();
}
const row = (page: Page, id: string) =>
  page.locator(`[data-testid="command-row"][data-command="${id}"]`);
const chip = (page: Page, id: string, keys: string) =>
  row(page, id).locator(`[data-testid="chip"][data-keys="${keys}"]`);
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });

async function bind(page: Page, id: string, ...presses: string[]): Promise<void> {
  await row(page, id)
    .getByRole('button', { name: /^Add a shortcut to/ })
    .click();
  await expect(page.getByTestId('capture-panel')).toBeVisible();
  for (const p of presses) await page.keyboard.press(p);
  await page.getByRole('button', { name: 'Add shortcut', exact: true }).click();
}

test.describe('shared shortcuts across contexts (T15b)', () => {
  test('AC6: rebinding paste.side.next, no false conflicts, shared markers, key search, panel keys', async ({
    page,
  }) => {
    await start(page, true);
    await openManager(page);

    // Default bindings: ArrowLeft and Escape are shared across Global and Paste preview.
    const nudge = chip(page, 'nudge.left', 'ArrowLeft');
    const side = chip(page, 'paste.side.left', 'ArrowLeft');
    await expect(nudge.getByTestId('context-tag')).toHaveText('Global');
    await expect(side.getByTestId('context-tag')).toHaveText('Paste preview');
    await expect(nudge.getByTestId('chip-shared')).toContainText('Paste preview');
    await expect(nudge.getByTestId('chip-shared')).toContainText('Paste side left');
    await expect(side.getByTestId('chip-shared')).toContainText('Nudge left');
    await expect(side).toHaveAttribute('data-shared', 'true');
    await expect(nudge).toHaveAttribute('data-shared', 'true');
    await expect(nudge).toHaveAttribute('data-conflict', 'false');
    await expect(side).toHaveAttribute('data-conflict', 'false');
    const clear = chip(page, 'selection.clear', 'Escape');
    const cancel = chip(page, 'paste.cancel', 'Escape');
    await expect(clear.getByTestId('context-tag')).toHaveText('Global');
    await expect(cancel.getByTestId('context-tag')).toHaveText('Paste preview');
    await expect(clear).toHaveAttribute('data-shared', 'true');
    await expect(cancel).toHaveAttribute('data-shared', 'true');
    await expect(clear.getByTestId('chip-shared')).toContainText('Cancel paste');
    await expect(cancel.getByTestId('chip-shared')).toContainText('Clear selection');
    await expect(page.getByTestId('conflict-summary')).toHaveAttribute('data-count', '0');
    await expect(save(page)).toBeEnabled();

    // Capture-searching ArrowLeft lists exactly the two commands, with their contexts.
    await page.getByRole('button', { name: 'Search by keys' }).click();
    await page.keyboard.press('ArrowLeft');
    const hits = page.getByTestId('keys-result');
    await expect(hits).toHaveCount(2);
    await expect(
      page.locator('[data-testid="keys-result"][data-command="nudge.left"]'),
    ).toContainText('Global');
    await expect(
      page.locator('[data-testid="keys-result"][data-command="paste.side.left"]'),
    ).toContainText('Paste preview');
    await page.getByRole('button', { name: 'Search by keys' }).click(); // clear

    // Enter on paste.cancel as well as paste.confirm is a conflict; Save goes off, then on.
    await bind(page, 'paste.cancel', 'Enter');
    await expect(chip(page, 'paste.cancel', 'Enter').getByTestId('chip-conflict')).toBeVisible();
    await expect(page.getByTestId('conflict-summary')).toHaveAttribute('data-count', '1');
    await expect(save(page)).toBeDisabled();
    await chip(page, 'paste.cancel', 'Enter')
      .getByRole('button', { name: /^Remove / })
      .first()
      .click();
    await expect(save(page)).toBeEnabled();

    // Tab off, Space on paste.side.next; Save.
    await chip(page, 'paste.side.next', 'Tab')
      .getByRole('button', { name: /^Remove / })
      .first()
      .click();
    await bind(page, 'paste.side.next', 'Space');
    await expect(save(page)).toBeEnabled();
    await save(page).click();
    await expect(page.getByTestId('dialog-shortcuts')).toHaveCount(0);

    await selectAndCopyRoom(page);
    await page.keyboard.press('p');
    await page.keyboard.press('a');
    await expect(page.getByTestId('paste-preview-keys')).toContainText('Space: next');
    await expect(page.getByTestId('paste-preview-keys')).not.toContainText(/(^| )Tab/);
    expect((await hook(page, (h) => h.ghost()))!.state.side).toBe('right');
    await page.keyboard.press('Space');
    expect((await hook(page, (h) => h.ghost()))!.state.side).toBe('back');
    await page.keyboard.press('Tab');
    expect((await hook(page, (h) => h.ghost()))!.state.side).toBe('back');
    await page.keyboard.press('Escape');
    expect(await mode(page)).toBe('idle');
  });

  test('AC9: PageUp on nudge.up and paste.side.above each run only in their own context', async ({
    page,
  }) => {
    await start(page, true);
    await openManager(page);
    await bind(page, 'nudge.up', 'PageUp');
    const up = chip(page, 'nudge.up', 'PageUp');
    const above = chip(page, 'paste.side.above', 'PageUp');
    await expect(up.getByTestId('context-tag')).toHaveText('Global');
    await expect(above.getByTestId('context-tag')).toHaveText('Paste preview');
    await expect(up).toHaveAttribute('data-shared', 'true');
    await expect(above).toHaveAttribute('data-shared', 'true');
    await expect(up.getByTestId('chip-shared')).toContainText('Paste side above');
    await expect(above.getByTestId('chip-shared')).toContainText('Nudge up');
    await expect(up).toHaveAttribute('data-conflict', 'false');
    await expect(above).toHaveAttribute('data-conflict', 'false');
    await expect(page.getByTestId('conflict-summary')).toHaveAttribute('data-count', '0');
    await expect(save(page)).toBeEnabled();
    await save(page).click();
    await expect(page.getByTestId('dialog-shortcuts')).toHaveCount(0);

    const behaviours = async (): Promise<void> => {
      const nudges0 = (await runs(page, 'nudge.up')).length;
      const above0 = (await runs(page, 'paste.side.above')).length;
      // A wall selected: PageUp nudges, exactly like ArrowUp.
      await clickWall(page, 'south');
      const before = await rooms(page);
      await page.keyboard.press('PageUp');
      const n = await runs(page, 'nudge.up');
      expect(n).toHaveLength(nudges0 + 1);
      expect(n[n.length - 1]!.source).toBe('keyboard');
      expect(await rooms(page)).not.toEqual(before);
      await page.keyboard.press('Control+z');
      expect(await rooms(page)).toEqual(before);
      // Copy, paste adjacent, PageUp: the ghost goes above, nothing nudges.
      await page.keyboard.press('s');
      await page.keyboard.press('r');
      await page.keyboard.press('Control+c');
      await page.keyboard.press('p');
      await page.keyboard.press('a');
      expect(await mode(page)).toBe('pastePreview');
      await page.keyboard.press('PageUp');
      expect((await hook(page, (h) => h.ghost()))!.state.side).toBe('above');
      expect(await rooms(page)).toEqual(before);
      expect(await runs(page, 'paste.side.above')).toHaveLength(above0 + 1);
      expect(await runs(page, 'nudge.up')).toHaveLength(nudges0 + 1);
      await page.keyboard.press('Enter');
      const after = await rooms(page);
      expect(after).toHaveLength(2);
      expect(after[1]).toMatchObject({ x: before[0]!.x, y: before[0]!.y, base: 3 });
    };
    await behaviours();

    await page.reload();
    await start(page, false);
    await behaviours();

    // PageUp on nudge.down as well: a conflict in Global that disables Save.
    await openManager(page);
    await bind(page, 'nudge.down', 'PageUp');
    await expect(chip(page, 'nudge.down', 'PageUp').getByTestId('chip-conflict')).toBeVisible();
    await expect(chip(page, 'nudge.up', 'PageUp').getByTestId('chip-conflict')).toBeVisible();
    await expect(page.getByTestId('conflict-summary')).toHaveAttribute('data-count', '1');
    await expect(save(page)).toBeDisabled();
  });
});
