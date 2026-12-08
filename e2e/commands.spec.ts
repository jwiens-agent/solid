import { expect, test } from '@playwright/test';

// The hook is installed by src/testing/hook.ts; the e2e project does not see the app's types.
interface Hook {
  commands(): { id: string; keyContext: string; defaultKeys: string[] }[];
  run(id: string): unknown;
  log(): { id: string; source: string; ran: boolean }[];
}
type HookWindow = Window & { __solid: Hook };

test('window.__solid lists edit.undo and edit.redo', async ({ page }) => {
  await page.goto('/');
  const commands = await page.evaluate(() => (window as unknown as HookWindow).__solid.commands());
  const ids = commands.map((c) => c.id);
  expect(ids).toContain('edit.undo');
  expect(ids).toContain('edit.redo');
  const undo = commands.find((c) => c.id === 'edit.undo');
  expect(undo?.keyContext).toBe('global');
  expect(undo?.defaultKeys).toEqual(['Ctrl+Z']);
});

test('running edit.undo with nothing to undo reports disabled', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(() =>
    (window as unknown as HookWindow).__solid.run('edit.undo'),
  );
  expect(result).toEqual({ ran: false, reason: 'disabled' });
  const log = await page.evaluate(() => (window as unknown as HookWindow).__solid.log());
  expect(log.at(-1)).toMatchObject({ id: 'edit.undo', source: 'test', ran: false });
});
