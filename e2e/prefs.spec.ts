import { expect, test, type Page } from '@playwright/test';

// The hook is installed by src/testing/hook.ts; the e2e project does not see the app's types.
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  state(): {
    project: { settings: { units: string; gridSize: number; snap: boolean } };
    prefs: { units: string; gridSize: number; snap: boolean; gestures: Record<string, string[]> };
  };
}
type HookWindow = Window & { __solid: Hook; __solidNotices?: string[] };

const PREFS_KEY = 'solid.prefs.v1';
const KEYMAP_KEY = 'solid.keymap.v1';

const settings = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.state().project.settings);
// The preference notices only: the keymap store has its own notice (keyboard.spec.ts covers it).
const notices = (page: Page) =>
  page
    .evaluate(() => (window as unknown as HookWindow).__solidNotices ?? [])
    .then((all) => all.filter((n) => !n.startsWith('Saved shortcuts were not loaded')));
const stored = (page: Page, key: string) =>
  page.evaluate((k) => window.localStorage.getItem(k), key);

test('with nothing stored the app starts with IP, 1 ft and snap on, and no notice', async ({
  page,
}) => {
  await page.goto('/');
  expect(await settings(page)).toEqual({ units: 'IP', gridSize: 0.3048, snap: true });
  expect(await notices(page)).toEqual([]);
});

test('units and snap changes are saved and a reload starts from them (AC5, D14, A13)', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate((k) => window.localStorage.setItem(k, 'KEYMAP-VALUE'), KEYMAP_KEY);
  await page.evaluate(() => {
    const h = (window as unknown as HookWindow).__solid;
    h.run('units.toggle');
    h.run('grid.toggleSnap');
  });
  expect(await settings(page)).toEqual({ units: 'SI', gridSize: 0.3048, snap: false });
  expect(JSON.parse((await stored(page, PREFS_KEY)) ?? 'null')).toMatchObject({
    format: 'solid-prefs',
    version: 1,
    units: 'SI',
    snap: false,
  });

  await page.reload();
  expect(await settings(page)).toEqual({ units: 'SI', gridSize: 0.3048, snap: false });
  expect(await notices(page)).toEqual([]);

  // The keyboard store is untouched, and clearing it does not change the preferences.
  expect(await stored(page, KEYMAP_KEY)).toBe('KEYMAP-VALUE');
  await page.evaluate((k) => window.localStorage.removeItem(k), KEYMAP_KEY);
  await page.reload();
  expect(await settings(page)).toEqual({ units: 'SI', gridSize: 0.3048, snap: false });
  expect(JSON.parse((await stored(page, PREFS_KEY)) ?? 'null')).toMatchObject({
    units: 'SI',
    snap: false,
  });
});

test('grid size and gestures are saved too', async ({ page }) => {
  await page.goto('/');
  const r = await page.evaluate(() => {
    const h = (window as unknown as HookWindow).__solid;
    return [
      h.run('grid.setSize', { size: 0.5 }),
      h.run('prefs.setGestures', {
        gesture: 'orbit',
        chords: ['Alt+Right'],
      }),
    ];
  });
  expect(r.map((x) => x.ran)).toEqual([true, true]);
  await page.reload();
  const state = await page.evaluate(() => (window as unknown as HookWindow).__solid.state());
  expect(state.project.settings.gridSize).toBe(0.5);
  expect(state.prefs.gestures).toEqual({ orbit: ['Alt+Right'] });
});

for (const [name, value] of [
  ['bad JSON', '{nope'],
  ['a wrong format', JSON.stringify({ format: 'x', version: 1, units: 'SI' })],
  ['a newer version', JSON.stringify({ format: 'solid-prefs', version: 2, units: 'SI' })],
] as const) {
  test(`corrupt preferences (${name}): the app starts with defaults and reports once (AC6)`, async ({
    page,
  }) => {
    await page.addInitScript(
      ([k, v]) => {
        window.localStorage.setItem(k as string, v as string);
      },
      [PREFS_KEY, value],
    );
    await page.goto('/');
    expect(await settings(page)).toEqual({ units: 'IP', gridSize: 0.3048, snap: true });
    expect(await notices(page)).toHaveLength(1);
  });
}

test('an invalid field takes its default and the rest is kept, with one notice', async ({
  page,
}) => {
  await page.addInitScript(
    ([k, v]) => {
      window.localStorage.setItem(k as string, v as string);
    },
    [
      PREFS_KEY,
      JSON.stringify({ format: 'solid-prefs', version: 1, units: 'SI', gridSize: -2, snap: false }),
    ],
  );
  await page.goto('/');
  expect(await settings(page)).toEqual({ units: 'SI', gridSize: 0.3048, snap: false });
  expect(await notices(page)).toHaveLength(1);
});

test('a localStorage that throws does not stop the app (AC6)', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked');
      },
    });
  });
  await page.goto('/');
  expect(await settings(page)).toEqual({ units: 'IP', gridSize: 0.3048, snap: true });
  expect(await notices(page)).toHaveLength(1);
  await page.evaluate(() => (window as unknown as HookWindow).__solid.run('units.toggle'));
  expect(await settings(page)).toMatchObject({ units: 'SI' });
  expect(await notices(page)).toHaveLength(2); // the failed save is reported once, too
  await page.evaluate(() => (window as unknown as HookWindow).__solid.run('grid.toggleSnap'));
  expect(await notices(page)).toHaveLength(2);
});

// T27 (Q19, D46): preferences stored before T24 keep their gesture overrides.
test.describe('gestures stored before T24 (T27)', () => {
  const MESSAGE =
    'Preferences: "Alt+Left" is bound to orbit, so "Draw box on the ground" has no chord now. Pick one in Preferences.';
  type V3 = { x: number; y: number; z: number };
  interface CamHook {
    camera(): { position: V3; target: V3; animating: boolean };
    log(): { id: string; source: string; ran: boolean }[];
    state(): { project: { model: { rooms: unknown[] } } };
    drawPreview(): { phase: string; preview: boolean };
  }
  const hook = <T>(page: Page, fn: (h: CamHook) => T): Promise<T> =>
    page.evaluate(`(${fn.toString()})(window.__solid)`) as Promise<T>;
  const viewDir = (page: Page) =>
    hook(page, (h) => {
      const c = h.camera();
      return [c.target.x - c.position.x, c.target.y - c.position.y, c.target.z - c.position.z];
    });

  test('the overrides are kept, the message shows once, and Alt+left orbits (AC6)', async ({
    page,
  }) => {
    // Seed once: a reload must see what the app saved, not the seed again.
    await page.addInitScript(
      ([k, v]) => {
        if (window.localStorage.getItem(k as string) === null) {
          window.localStorage.setItem(k as string, v as string);
        }
      },
      [
        PREFS_KEY,
        JSON.stringify({ format: 'solid-prefs', version: 1, gestures: { orbit: ['Alt+Left'] } }),
      ],
    );
    await page.goto('/');
    await expect(page.getByTestId('viewport')).toBeVisible();
    await expect(page.getByTestId('status-message')).toHaveText(MESSAGE);
    expect(await notices(page)).toEqual([MESSAGE]);
    // Loading wrote nothing.
    expect(JSON.parse((await stored(page, PREFS_KEY)) ?? 'null').gestures).toEqual({
      orbit: ['Alt+Left'],
    });

    // The dialog shows both rows.
    await page.keyboard.press('o');
    await page.keyboard.press('p');
    await expect(page.getByTestId('preferences-dialog')).toBeVisible();
    await expect(page.getByTestId('chip-orbit')).toHaveText(['Alt+Left×']);
    await expect(page.getByTestId('nobinding-drawOnGround')).toBeVisible();
    await expect(page.getByTestId('chip-drawOnGround')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('preferences-dialog')).toHaveCount(0);

    // An Alt+left drag orbits (draw box is armed, so a box would show if the chord drew).
    await page.keyboard.press('b');
    const before = await viewDir(page);
    const rooms = (await hook(page, (h) => h.state().project.model.rooms)).length;
    const box = (await page.getByTestId('viewport').boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    // One drag, outside the poll (D48: poll reads, not input).
    await page.mouse.move(cx, cy);
    await page.keyboard.down('Alt');
    await page.mouse.down();
    await page.mouse.move(cx + 60, cy + 20, { steps: 6 });
    await page.mouse.move(cx + 120, cy + 40, { steps: 6 });
    await page.mouse.up();
    await page.keyboard.up('Alt');
    await expect
      .poll(
        async () => (await viewDir(page)).some((v, i) => Math.abs(v - (before[i] ?? 0)) > 1e-3),
        {
          timeout: 10_000,
        },
      )
      .toBe(true);
    // No box was started: no half-drawn preview and no height prompt.
    expect(await hook(page, (h) => h.drawPreview())).toEqual({ phase: 'idle', preview: false });
    await expect(page.getByTestId('height-prompt')).toHaveCount(0);
    expect((await hook(page, (h) => h.state().project.model.rooms)).length).toBe(rooms);
    expect(
      await hook(
        page,
        (h) => h.log().filter((e) => e.id === 'room.drawBox' && e.source === 'mouse').length,
      ),
    ).toBe(0);

    // A later change saves the record; the message does not come back and orbit stays.
    await page.evaluate(() =>
      (window as unknown as HookWindow).__solid.run('grid.setSize', { size: 0.5 }),
    );
    await page.reload();
    await expect(page.getByTestId('viewport')).toBeVisible();
    expect(await notices(page)).toEqual([]);
    expect(
      (await page.evaluate(() => (window as unknown as HookWindow).__solid.state())).prefs.gestures,
    ).toEqual({ orbit: ['Alt+Left'], drawOnGround: [] });
    expect(JSON.parse((await stored(page, PREFS_KEY)) ?? 'null').gridSize).toBe(0.5);
  });

  test('the keyboard store is not read or written by the load (AC7)', async ({ page }) => {
    await page.addInitScript(
      ([p, k]) => {
        window.localStorage.setItem(
          p as string,
          JSON.stringify({ format: 'solid-prefs', version: 1, gestures: { pan: ['Alt+Left'] } }),
        );
        window.localStorage.setItem(k as string, 'KEYMAP-VALUE');
      },
      [PREFS_KEY, KEYMAP_KEY],
    );
    await page.goto('/');
    await expect(page.getByTestId('viewport')).toBeVisible();
    expect(await stored(page, KEYMAP_KEY)).toBe('KEYMAP-VALUE');
  });
});
