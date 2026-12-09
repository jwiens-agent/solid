/* eslint-disable no-undef -- standalone Node + browser-evaluated script */
// Round 5 Chromium replay: real clicks/keys against packages/keymap/dist/index.js.
// Run: node docs/tasks/t_af0452c7/tester/round5-replay.mjs  (needs `npm run build -w @solid/keymap`)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const lib = readFileSync(new URL('../../../../packages/keymap/dist/index.js', import.meta.url), 'utf8');
void lib;
const browser = await chromium.launch();
let bad = 0;
for (const which of ['window', 'document']) {
  const page = await browser.newPage();
  const base = new URL('../../../../packages/keymap/dist/', import.meta.url);
  await page.route('http://t.local/**', async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"><div id=oh></div></body>' });
    try { return r.fulfill({ contentType: 'text/javascript', body: readFileSync(new URL('.' + u.pathname, base), 'utf8') }); } catch { return r.fulfill({ status: 404, body: '' }); }
  });
  await page.goto('http://t.local/');
  await page.evaluate(async (which) => {
    const { BindingTable, attachKeymap, createMatcher, parseSequence } = await import('http://t.local/index.js');
    const or = document.getElementById('oh').attachShadow({ mode: 'open' });
    or.innerHTML = '<button id=ob style="display:block;width:100px;height:30px">ob</button><div id=ih></div>';
    const ir = or.getElementById('ih').attachShadow({ mode: 'open' });
    ir.innerHTML = '<button id=ib style="display:block;width:100px;height:30px">ib</button><input id=ii style="display:block;width:100px;height:30px">';
    const table = new BindingTable([{ command: 'view.sr', keys: parseSequence('s r') }]);
    const m = createMatcher(() => table.all());
    window.__log = { run: 0, ends: [] };
    window.__m = m;
    attachKeymap(which === 'window' ? window : document, m, {
      onRun: () => window.__log.run++, onPending: () => {}, onEnd: (e) => window.__log.ends.push(e.reason),
    });
  }, which);
  const click = async (sel) => { const b = await page.locator(sel).boundingBox(); await page.mouse.click(b.x + 5, b.y + 5); };
  await click('#ob'); await page.keyboard.press('s');
  const pending = await page.evaluate(() => window.__m.pending() !== null);
  await click('#ib'); await click('#ii');
  const mid = await page.evaluate(() => JSON.stringify(window.__log));
  await click('#ob'); await page.keyboard.press('r');
  const fin = await page.evaluate(() => window.__log);
  const ok = pending && mid === '{"run":0,"ends":["cancelled"]}' && fin.run === 0 && fin.ends.filter((r) => r === 'cancelled').length === 1;
  console.log(which, ok ? 'PASS' : 'FAIL', { pending, mid, fin });
  if (!ok) bad++;
  await page.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
