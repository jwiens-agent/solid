import { expect, test } from '@playwright/test';

// Must match BACKGROUND_COLOR in src/canvas/Viewport.tsx (0x2b303b).
const BACKGROUND = [0x2b, 0x30, 0x3b];

test('loads, shows the layout and a cleared WebGL canvas', async ({ page, browser }, testInfo) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  for (const id of ['toolbar', 'viewport', 'inspector', 'status-bar', 'combo-panel']) {
    await expect(page.getByTestId(id)).toBeVisible();
  }

  // The first frame can still be undrawn under software WebGL (Firefox on xvfb), so read the
  // block again until it shows the cleared background. A wrong colour still fails at the timeout.
  const readInfo = () =>
    page.getByTestId('viewport').evaluate((canvas: HTMLCanvasElement) => {
      // three.js created a webgl2 context on this canvas, so this returns that same context.
      const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null;
      if (!gl) return null;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = String(
        ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      );
      // The grid may cross the centre, so read a small block and take its most common colour.
      const size = 9;
      const block = new Uint8Array(size * size * 4);
      const x = Math.floor(gl.drawingBufferWidth / 2) - 4;
      const y = Math.floor(gl.drawingBufferHeight / 2) - 4;
      gl.readPixels(x, y, size, size, gl.RGBA, gl.UNSIGNED_BYTE, block);
      const counts = new Map<string, number>();
      for (let i = 0; i < block.length; i += 4) {
        const key = `${block[i]},${block[i + 1]},${block[i + 2]},${block[i + 3]}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      const [best = '0,0,0,0'] = [...counts.entries()].sort((p, q) => q[1] - p[1])[0] ?? [];
      return { renderer, pixel: best.split(',').map(Number) };
    });
  const close = (px: number[]) =>
    px.length === 4 && px[3] === 255 && BACKGROUND.every((c, i) => Math.abs((px[i] ?? 0) - c) <= 2);
  let info = await readInfo();
  expect(info, 'a WebGL2 context exists on the viewport canvas').not.toBeNull();
  await expect
    .poll(
      async () => {
        info = await readInfo();
        return close(info?.pixel ?? []) ? 'ok' : `got ${(info?.pixel ?? []).join(',')}`;
      },
      {
        message: 'the canvas shows the cleared background',
        timeout: 10_000,
        intervals: [100, 200, 400],
      },
    )
    .toBe('ok');

  console.log(
    `[${testInfo.project.name}] browser ${browser.version()}, WebGL renderer: ${info?.renderer}`,
  );

  const [r = 0, g = 0, b = 0, a = 0] = info?.pixel ?? [];
  [r, g, b].forEach((channel, i) => {
    expect(Math.abs(channel - (BACKGROUND[i] ?? 0))).toBeLessThanOrEqual(2);
  });
  expect(a).toBe(255);

  expect(errors).toEqual([]);
});
