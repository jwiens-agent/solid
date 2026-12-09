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
