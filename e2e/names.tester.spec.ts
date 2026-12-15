import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runCommand } from './helpers/canvas';

// Tester (T31 AC3/AC4): independent byte-level save check, and names across a stacked, moved file.
const BOUND = { timeout: 10_000 };
type HookWindow = Window & {
  __solid: {
    state(): { project: { model: { rooms: unknown[] } } };
    surfaces(): { surfaces: { id: string }[] };
  };
};

test('AC4: rooms-50 saved with no edits equals the fixture; saving after an edit and undo too', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as HookWindow).__solid);
  const text = readFileSync(resolve('e2e/fixtures/rooms-50.solid.json'), 'utf8');
  await runCommand(page, 'file.open', { text, discard: true });
  await expect
    .poll(
      () =>
        page.evaluate(
          () => (window as unknown as HookWindow).__solid.state().project.model.rooms.length,
        ),
      BOUND,
    )
    .toBe(50);
  const save = async () => {
    const [d] = await Promise.all([page.waitForEvent('download'), runCommand(page, 'file.save')]);
    return readFileSync((await d.path())!, 'utf8');
  };
  const first = await save();
  expect(JSON.parse(first)).toEqual(JSON.parse(text));
  expect(first).not.toMatch(/Wall \d|Floor \d|Roof \d|Ceiling \d/); // no generated name reaches the file
  const ids0 = await page.evaluate(() =>
    (window as unknown as HookWindow).__solid.surfaces().surfaces.map((s) => s.id),
  );
  // an edit then undo leaves the saved bytes the same as the first save
  const id = (JSON.parse(text).rooms[0] as { id: string }).id;
  await runCommand(page, 'selection.selectSurface', { roomId: id, face: 'south', toggle: false });
  await runCommand(page, 'selection.selectRoom');
  expect((await runCommand(page, 'room.setHeight', { roomId: id, height: 5 })).ran).toBe(true);
  await runCommand(page, 'edit.undo');
  const second = await save();
  expect(second).toBe(first);
  const ids1 = await page.evaluate(() =>
    (window as unknown as HookWindow).__solid.surfaces().surfaces.map((s) => s.id),
  );
  expect(ids1).toEqual(ids0);
});
