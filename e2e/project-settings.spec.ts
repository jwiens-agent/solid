import { expect, test, type FileChooser, type Page } from '@playwright/test';

// T22: the Project settings dialog with real key presses, the real file chooser and download.

interface Site {
  name: string | null;
  latitude: number | null;
  longitude: number | null;
  timeZone: number | null;
  elevation: number | null;
}
interface Hook {
  state(): {
    project: { model: { northAngle: number; site: Site }; settings: { units: string } };
    dialog: string | null;
  };
}
type HookWindow = Window & { __solid: Hook };

const model = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.state().project.model);
const units = (page: Page) =>
  page.evaluate(() => (window as unknown as HookWindow).__solid.state().project.settings.units);
const dialog = (page: Page) => page.getByTestId('dialog-project');
const field = (page: Page, id: string) => page.locator(`[data-field="${id}"]`);

const EMPTY = { name: null, latitude: null, longitude: null, timeZone: null, elevation: null };

// A chooser listener added late races with Ctrl+O, so the choosers are queued from the start.
const choosers = new WeakMap<Page, Promise<FileChooser>[]>();
test.beforeEach(async ({ page }) => {
  const queue: Promise<FileChooser>[] = [];
  choosers.set(page, queue);
  const arm = () => queue.push(new Promise((res) => page.once('filechooser', res)));
  arm();
  page.on('filechooser', arm);
  await page.goto('/');
  await page.waitForFunction(() => '__solid' in window);
});

async function openDialog(page: Page) {
  await page.keyboard.press('p');
  await page.keyboard.press('s');
  await expect(dialog(page)).toBeVisible();
}

/** Types into one field, replacing what is there. */
async function typeInto(page: Page, id: string, text: string) {
  await field(page, id).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  if (text) await page.keyboard.type(text);
}

async function fillDenver(page: Page) {
  await typeInto(page, 'northAngle', '30');
  await typeInto(page, 'name', 'Denver');
  await typeInto(page, 'latitude', '39.75');
  await typeInto(page, 'longitude', '-104.87');
  await typeInto(page, 'timeZone', '-7');
  await typeInto(page, 'elevation', "5283'");
}

async function applyDenver(page: Page) {
  await openDialog(page);
  await fillDenver(page);
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
}

test('p s, type the values, Save: the model holds them; one undo and one redo (AC3)', async ({
  page,
}) => {
  await openDialog(page);
  await fillDenver(page);
  expect(await model(page)).toMatchObject({ northAngle: 0, site: EMPTY }); // a draft until Save
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog(page)).toBeHidden();

  const m = await model(page);
  expect(m.northAngle).toBe(30);
  expect(m.site).toMatchObject({
    name: 'Denver',
    latitude: 39.75,
    longitude: -104.87,
    timeZone: -7,
  });
  expect(Math.abs(m.site.elevation! - 1610.258)).toBeLessThan(0.001);

  await page.keyboard.press('Control+z');
  expect(await model(page)).toMatchObject({ northAngle: 0, site: EMPTY });
  await page.keyboard.press('Control+y');
  const again = await model(page);
  expect(again.northAngle).toBe(30);
  expect(again.site).toEqual(m.site);
});

test('Ctrl+S, reload, Open the download: north angle and site survive (AC4, A13.1)', async ({
  page,
}, testInfo) => {
  await applyDenver(page);
  const before = await model(page);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.keyboard.press('Control+s'),
  ]);
  const path = testInfo.outputPath('project.solid.json');
  await download.saveAs(path);

  await page.reload();
  await page.waitForFunction(() => '__solid' in window);
  expect((await model(page)).northAngle).toBe(0);

  const queue = choosers.get(page)!;
  const [chooser] = await Promise.all([queue.shift()!, page.keyboard.press('Control+o')]);
  await chooser.setFiles(path);
  await expect.poll(async () => (await model(page)).northAngle).toBe(30);
  const after = await model(page);
  expect(after.site).toEqual(before.site);

  await openDialog(page);
  await expect(field(page, 'northAngle')).toHaveValue('30');
  await expect(field(page, 'name')).toHaveValue('Denver');
  await expect(field(page, 'latitude')).toHaveValue('39.75');
  await expect(field(page, 'longitude')).toHaveValue('-104.87');
  await expect(field(page, 'timeZone')).toHaveValue('-7');
  await expect(field(page, 'elevation')).toHaveValue("5283'");
});

test('latitude 95 shows a message and disables Save (AC5)', async ({ page }) => {
  await openDialog(page);
  await typeInto(page, 'latitude', '95');
  await expect(page.getByTestId('error-latitude')).toContainText('-90 to 90');
  await expect(dialog(page).getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await typeInto(page, 'latitude', '45');
  await expect(page.getByTestId('error-latitude')).toHaveCount(0);
  await expect(dialog(page).getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
});

test('Cancel and Esc each close with no change and no undo step (AC5)', async ({ page }) => {
  await applyDenver(page);
  const before = await model(page);

  await openDialog(page);
  await typeInto(page, 'name', 'Elsewhere');
  await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
  expect(await model(page)).toEqual(before);

  await openDialog(page);
  await typeInto(page, 'northAngle', '99');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  expect(await model(page)).toEqual(before);

  // The only undo step is the Denver one: one Ctrl+Z reaches the start.
  await page.keyboard.press('Control+z');
  expect(await model(page)).toMatchObject({ northAngle: 0, site: EMPTY });
});

test('clearing a field and saving stores null for it (AC5)', async ({ page }) => {
  await applyDenver(page);
  await openDialog(page);
  await typeInto(page, 'latitude', '');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
  const m = await model(page);
  expect(m.site.latitude).toBeNull();
  expect(m.site.name).toBe('Denver');
});

test('the toolbar button opens the same dialog; keys are paused; u t shows metres (AC6)', async ({
  page,
}) => {
  await page.locator('[data-command="project.openSettings"]').click();
  await expect(dialog(page)).toBeVisible();
  await expect(field(page, 'northAngle')).toBeFocused();

  // Shortcuts are paused: with the focus off the fields, u t changes nothing.
  await page.getByRole('heading', { name: 'Project settings' }).click();
  await page.keyboard.press('u');
  await page.keyboard.press('t');
  expect(await units(page)).toBe('IP');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();

  await applyDenver(page);
  await page.keyboard.press('u');
  await page.keyboard.press('t');
  expect(await units(page)).toBe('SI');
  await openDialog(page);
  await expect(field(page, 'elevation')).toHaveValue('1610.258 m');
});
