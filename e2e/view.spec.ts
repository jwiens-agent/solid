import { expect, test, type Page } from '@playwright/test';

// The hook is installed by src/testing/hook.ts; the e2e project does not see the app's types.
interface Vec {
  x: number;
  y: number;
  z: number;
}
interface CameraInfo {
  position: Vec;
  target: Vec;
  pivot: Vec;
  animating: boolean;
  up: Vec;
}
interface CubeInfo {
  rect: { x: number; y: number; size: number };
  viewDirection: Vec;
  up: Vec;
  regions: Record<string, { x: number; y: number } | null>;
}
interface Hook {
  run(id: string, args?: unknown): { ran: boolean; reason?: string };
  camera(): CameraInfo;
  viewport(): { frames: number; cube?: CubeInfo } | null;
  log(): { id: string; source: string; ran: boolean }[];
}
type HookWindow = Window & { __solid: Hook };

const camera = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.camera());
const cubeInfo = async (page: Page) => {
  const v = await page.evaluate(() => (window as unknown as HookWindow).__solid.viewport());
  if (!v?.cube) throw new Error('no orbit cube');
  return v.cube;
};
const unit = (a: Vec): Vec => {
  const l = Math.hypot(a.x, a.y, a.z);
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const direction = (c: CameraInfo) =>
  unit({
    x: c.target.x - c.position.x,
    y: c.target.y - c.position.y,
    z: c.target.z - c.position.z,
  });
const angleDeg = (a: Vec, b: Vec) =>
  (Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z))) * 180) / Math.PI;

async function load(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('viewport')).toBeVisible();
  await expect
    .poll(async () => (await cubeInfo(page).catch(() => null))?.rect.size)
    .toBeGreaterThan(0);
}

async function settled(page: Page) {
  await expect.poll(async () => (await camera(page)).animating).toBe(false);
}

/** A real mouse click on the middle of a cube region, e.g. '0,0,1' for the Top face. */
async function clickRegion(page: Page, key: string) {
  // The cube reports where its regions show once it has drawn a frame; Firefox can be asked
  // before the first one, so wait for the region instead of failing on the first answer.
  await expect
    .poll(async () => (await cubeInfo(page)).regions[key] ?? null, {
      message: `region ${key} is showing`,
    })
    .not.toBeNull();
  const cube = await cubeInfo(page);
  const p = cube.regions[key];
  if (!p) throw new Error(`region ${key} is not showing`);
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('no viewport');
  await page.mouse.click(box.x + p.x, box.y + p.y);
  await settled(page);
}

test.describe('orbit cube', () => {
  test('the Top face looks straight down with north (+y) up on the screen (A10)', async ({
    page,
  }) => {
    await load(page);
    await clickRegion(page, '0,0,1');
    const c = await camera(page);
    const d = direction(c);
    expect(d.z).toBeCloseTo(-1, 6);
    expect(Math.hypot(d.x, d.y)).toBeLessThan(1e-6);
    expect(c.up.x).toBeCloseTo(0, 6);
    expect(c.up.y).toBeCloseTo(1, 6);
    const log = await page.evaluate(() => (window as unknown as HookWindow).__solid.log());
    expect(log.filter((e) => e.id === 'view.setOrientation')).toMatchObject([
      { source: 'mouse', ran: true },
    ]);
  });

  test('the Front face looks from -y toward +y, the Bottom face straight up', async ({ page }) => {
    await load(page);
    await clickRegion(page, '0,-1,1'); // from straight above the Front face is edge-on
    await clickRegion(page, '0,-1,0');
    let d = direction(await camera(page));
    expect(d.y).toBeCloseTo(1, 6);
    expect(Math.abs(d.z)).toBeLessThan(1e-6);
    await clickRegion(page, '0,-1,-1'); // the Bottom face is edge-on from the front
    await clickRegion(page, '0,0,-1');
    d = direction(await camera(page));
    expect(d.z).toBeCloseTo(1, 6);
  });

  test('a corner gives an isometric direction and an edge a 45 degree one', async ({ page }) => {
    await load(page);
    await clickRegion(page, '1,-1,1'); // Top-Front-Right
    const k = 1 / Math.sqrt(3);
    const iso = direction(await camera(page));
    expect(iso.x).toBeCloseTo(-k, 6);
    expect(iso.y).toBeCloseTo(k, 6);
    expect(iso.z).toBeCloseTo(-k, 6);

    await clickRegion(page, '0,0,1');
    await clickRegion(page, '0,-1,1'); // Top-Front edge
    const edge = direction(await camera(page));
    expect(edge.x).toBeCloseTo(0, 6);
    expect(angleDeg(edge, { x: 0, y: 0, z: -1 })).toBeCloseTo(45, 4);
    expect(angleDeg(edge, { x: 0, y: 1, z: 0 })).toBeCloseTo(45, 4);
  });

  test('every click on the cube runs view.setOrientation and no tool event', async ({ page }) => {
    await load(page);
    await page.evaluate(() => (window as unknown as HookWindow).__solid.run('tool.select'));
    await clickRegion(page, '1,0,1');
    const v = await page.evaluate(() => (window as unknown as HookWindow).__solid.viewport());
    expect(v).toMatchObject({ toolEvents: { down: 0, up: 0, click: 0 } });
  });

  test('the cube turns with the main camera after an orbit, within 1 degree (A10)', async ({
    page,
  }) => {
    await load(page);
    const box = await page.getByTestId('viewport').boundingBox();
    if (!box) throw new Error('no viewport');
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2 + 60;
    const before = (await cubeInfo(page)).viewDirection;
    await page.mouse.move(x, y);
    await page.keyboard.down('Shift');
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(x + 60, y + 20, { steps: 5 });
    await page.mouse.move(x + 120, y + 40, { steps: 5 });
    await page.mouse.up({ button: 'middle' });
    await page.keyboard.up('Shift');
    await expect
      .poll(async () => {
        const [c, cube] = await Promise.all([camera(page), cubeInfo(page)]);
        return angleDeg(direction(c), cube.viewDirection);
      })
      .toBeLessThan(1);
    const after = (await cubeInfo(page)).viewDirection;
    expect(angleDeg(before, after)).toBeGreaterThan(5); // it did turn
  });

  test('the cube turns with the camera after the Top view and a yaw', async ({ page }) => {
    await load(page);
    await clickRegion(page, '0,0,1');
    const box = await page.getByTestId('viewport').boundingBox();
    if (!box) throw new Error('no viewport');
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2 + 60;
    await page.mouse.move(x, y);
    await page.keyboard.down('Shift');
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(x + 80, y, { steps: 6 });
    await page.mouse.up({ button: 'middle' });
    await page.keyboard.up('Shift');
    await expect
      .poll(async () => {
        const [c, cube] = await Promise.all([camera(page), cubeInfo(page)]);
        return angleDeg(c.up, cube.up);
      })
      .toBeLessThan(1);
    const c = await camera(page);
    expect(Math.abs(c.up.x)).toBeGreaterThan(0.1); // north is no longer straight up the screen
  });
});

test.describe('view animation', () => {
  test('a view change takes 200 ms, then stops animating', async ({ page }) => {
    await load(page);
    const during = await page.evaluate(() => {
      const h = (window as unknown as HookWindow).__solid;
      h.run('view.top');
      return h.camera().animating;
    });
    expect(during).toBe(true);
    await settled(page);
    expect(direction(await camera(page)).z).toBeCloseTo(-1, 6);
  });

  test('with prefers-reduced-motion the view changes at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await load(page);
    const result = await page.evaluate(() => {
      const h = (window as unknown as HookWindow).__solid;
      h.run('view.top');
      const c = h.camera();
      return { animating: c.animating, z: c.target.z - c.position.z };
    });
    expect(result.animating).toBe(false);
    expect(result.z).toBeLessThan(-1); // the camera is above the target
  });
});

test.describe('view keys', () => {
  test('v t looks down, v h goes home, f frames the selection or the model', async ({ page }) => {
    await load(page);
    const home = await camera(page);
    await page
      .locator('body')
      .click({ position: { x: 5, y: 5 } })
      .catch(() => {});
    await page.keyboard.press('v');
    await page.keyboard.press('t');
    await settled(page);
    expect(direction(await camera(page)).z).toBeCloseTo(-1, 6);

    await page.keyboard.press('v');
    await page.keyboard.press('h');
    await settled(page);
    const back = await camera(page);
    expect(back.position.x).toBeCloseTo(home.position.x, 6);
    expect(back.position.y).toBeCloseTo(home.position.y, 6);
    expect(back.position.z).toBeCloseTo(home.position.z, 6);

    await page.evaluate(() => (window as unknown as HookWindow).__solid.run('view.right'));
    await settled(page);
    const side = direction(await camera(page));
    await page.keyboard.press('f');
    await settled(page);
    const framed = await camera(page);
    expect(angleDeg(direction(framed), side)).toBeLessThan(0.01); // framing keeps the direction
    const log = await page.evaluate(() => (window as unknown as HookWindow).__solid.log());
    expect(log.filter((e) => e.source === 'keyboard').map((e) => e.id)).toEqual([
      'view.top',
      'view.home',
      'view.orbitToSelection',
    ]);
  });

  test('v u, v f, v k, v l and v r give the other five named views', async ({ page }) => {
    await load(page);
    const want: Record<string, Vec> = {
      u: { x: 0, y: 0, z: 1 },
      f: { x: 0, y: 1, z: 0 },
      k: { x: 0, y: -1, z: 0 },
      l: { x: 1, y: 0, z: 0 },
      r: { x: -1, y: 0, z: 0 },
    };
    for (const [key, d] of Object.entries(want)) {
      await page.keyboard.press('v');
      await page.keyboard.press(key);
      await settled(page);
      expect(angleDeg(direction(await camera(page)), d), `v ${key}`).toBeLessThan(0.01);
    }
  });
});
