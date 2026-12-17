/** Typography screenshots (title, HUD, briefing subtitle, descent captions) at desktop and mobile sizes. */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const root = process.env.PREVIEW_DIR || '/tmp/type-preview';
const outDir = '/opt/cursor/artifacts';
mkdirSync(outDir, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = normalize(join(root, p));
  if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': mime[extname(f)] || 'application/octet-stream' }).end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const sizes = [
  ['desktop', { viewport: { width: 1280, height: 800 } }],
  ['mobile', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }],
];
for (const [tag, opts] of sizes) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(url + '?notut');
  await page.waitForTimeout(700);
  const shot = (n) => page.screenshot({ path: join(outDir, `type-${n}-${tag}.png`) });
  await shot('title');
  const scene = async (kind, t, mission = 'rescue_pow') => {
    await page.evaluate(([k, m, tt]) => window.__tunnelRats.scene(k, m, 5, tt), [kind, mission, t]);
    await page.waitForTimeout(120);
  };
  await scene('briefing', 3.2);
  await shot('briefing-subtitle');
  await scene('briefing', 9.6);
  await shot('briefing-subtitle-map');
  for (const [n, t] of [['descent-dusk', 1.6], ['descent-dusk-done', 2.8], ['descent-tunnel', 5.0], ['descent-tunnel-full', 5.9]]) {
    await scene('descent', t);
    await shot(n);
  }
  await page.evaluate(() => window.__tunnelRats.mission('rescue_pow', 11));
  await page.waitForTimeout(800);
  await shot('hud');
  if (errs.length) console.log('ERRORS', tag, errs);
  await ctx.close();
}
await browser.close();
server.close();
