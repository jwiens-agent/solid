import { expect, test, type FileChooser, type Page } from '@playwright/test';

// T22 tester e2e: AC3 to AC6 written independently.
type Site = {
  name: string | null;
  latitude: number | null;
  longitude: number | null;
  timeZone: number | null;
  elevation: number | null;
};
type S = { project: { model: { northAngle: number; site: Site } }; dialog: string | null };
const st = (p: Page) =>
  p.evaluate(() => (window as unknown as { __solid: { state(): S } }).__solid.state());
const dlg = (p: Page) => p.getByTestId('dialog-project');
const fld = (p: Page, id: string) => p.locator(`[data-field="${id}"]`);
const queue = new WeakMap<Page, Promise<FileChooser>[]>();
test.beforeEach(async ({ page }) => {
  const q: Promise<FileChooser>[] = [];
  queue.set(page, q);
  const arm = () => q.push(new Promise((r) => page.once('filechooser', r)));
  arm();
  page.on('filechooser', arm);
  await page.goto('/');
  await page.waitForFunction(() => '__solid' in window);
});
async function open(p: Page) {
  await p.keyboard.press('p');
  await p.keyboard.press('s');
  await expect(dlg(p)).toBeVisible();
}
async function typ(p: Page, id: string, t: string) {
  await fld(p, id).click();
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  if (t) await p.keyboard.type(t);
}
async function fill(p: Page) {
  await typ(p, 'northAngle', '30');
  await typ(p, 'name', 'Denver');
  await typ(p, 'latitude', '39.75');
  await typ(p, 'longitude', '-104.87');
  await typ(p, 'timeZone', '-7');
  await typ(p, 'elevation', "5283'");
}
const save = async (p: Page) => {
  await dlg(p).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dlg(p)).toBeHidden();
};

test('AC3 and AC4: apply, undo/redo, save, reload, open', async ({ page }) => {
  await open(page);
  await fill(page);
  await save(page);
  let m = (await st(page)).project.model;
  expect(m.northAngle).toBe(30);
  expect(m.site).toMatchObject({
    name: 'Denver',
    latitude: 39.75,
    longitude: -104.87,
    timeZone: -7,
  });
  expect(Math.abs(m.site.elevation! - 1610.258)).toBeLessThan(0.001);
  await page.keyboard.press('ControlOrMeta+z');
  m = (await st(page)).project.model;
  expect(m.northAngle).toBe(0);
  expect(m.site).toEqual({
    name: null,
    latitude: null,
    longitude: null,
    timeZone: null,
    elevation: null,
  });
  await page.keyboard.press('ControlOrMeta+y');
  expect((await st(page)).project.model.northAngle).toBe(30);
  const saved = (await st(page)).project.model;

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.keyboard.press('ControlOrMeta+s'),
  ]);
  const path = test.info().outputPath('t.solid.json');
  await download.saveAs(path);
  await page.reload();
  await page.waitForFunction(() => '__solid' in window);
  expect((await st(page)).project.model.northAngle).toBe(0);
  const [chooser] = await Promise.all([
    queue.get(page)!.shift()!,
    page.keyboard.press('ControlOrMeta+o'),
  ]);
  await chooser.setFiles(path);
  await expect.poll(async () => (await st(page)).project.model.northAngle).toBe(30);
  expect((await st(page)).project.model).toMatchObject({
    northAngle: saved.northAngle,
    site: saved.site,
  });
  await open(page);
  await expect(fld(page, 'northAngle')).toHaveValue('30');
  await expect(fld(page, 'name')).toHaveValue('Denver');
  await expect(fld(page, 'latitude')).toHaveValue('39.75');
  await expect(fld(page, 'longitude')).toHaveValue('-104.87');
  await expect(fld(page, 'timeZone')).toHaveValue('-7');
  await expect(fld(page, 'elevation')).toHaveValue("5283'");
});

test('AC5: latitude 95 inline message, Save disabled; Cancel and Esc discard; clearing stores null', async ({
  page,
}) => {
  await open(page);
  await typ(page, 'latitude', '95');
  await expect(dlg(page)).toContainText('-90 to 90');
  await expect(dlg(page).getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await dlg(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(dlg(page)).toBeHidden();
  await open(page);
  await typ(page, 'name', 'X');
  await page.keyboard.press('Escape');
  await expect(dlg(page)).toBeHidden();
  expect((await st(page)).project.model.site.name).toBeNull();
  await page.keyboard.press('ControlOrMeta+z'); // nothing to undo; model must stay empty
  expect((await st(page)).project.model.northAngle).toBe(0);

  await open(page);
  await fill(page);
  await save(page);
  await open(page);
  await typ(page, 'latitude', '');
  await save(page);
  const s = (await st(page)).project.model.site;
  expect(s.latitude).toBeNull();
  expect(s.name).toBe('Denver');
  expect(s.longitude).toBe(-104.87);
});

test('AC6: toolbar opens the dialog, shortcuts paused, u t switches elevation to metres', async ({
  page,
}) => {
  await open(page);
  await fill(page);
  await save(page);
  await page.getByRole('button', { name: 'Project settings' }).click();
  await expect(dlg(page)).toBeVisible();
  await dlg(page).click({ position: { x: 3, y: 3 } });
  await page.keyboard.press('u');
  await page.keyboard.press('t');
  await expect(fld(page, 'elevation')).toHaveValue("5283'");
  await page.keyboard.press('Escape');
  await expect(dlg(page)).toBeHidden();
  await page.keyboard.press('u');
  await page.keyboard.press('t');
  await open(page);
  await expect(fld(page, 'elevation')).toHaveValue(/^1610\.2\d* ?m$/);
});
