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

  const info = await page.getByTestId('viewport').evaluate((canvas: HTMLCanvasElement) => {
    // three.js created a webgl2 context on this canvas, so this returns that same context.
    const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null;
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
    const pixel = new Uint8Array(4);
    const x = Math.floor(gl.drawingBufferWidth / 2);
    const y = Math.floor(gl.drawingBufferHeight / 2);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return { renderer, pixel: Array.from(pixel) };
  });

  expect(info, 'a WebGL2 context exists on the viewport canvas').not.toBeNull();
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
