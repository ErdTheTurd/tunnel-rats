import { chromium } from 'playwright';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
const root = join(process.cwd(), 'preview');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ogg': 'audio/ogg' };
const server = createServer((req, res) => { let p = (req.url || '/').split('?')[0]; if (p === '/') p = '/index.html'; const f = normalize(join(root, p)); if (!existsSync(f) || statSync(f).isDirectory()) return res.writeHead(404).end(); res.writeHead(200, { 'Content-Type': mime[extname(f)] || 'application/octet-stream' }).end(readFileSync(f)); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const b = await chromium.launch();
for (const [tag, o] of [['d', { viewport: { width: 1280, height: 800 } }], ['m', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
  const pg = await (await b.newContext(o)).newPage();
  pg.on('pageerror', (e) => console.log('ERR', e.message));
  await pg.goto(url); await pg.waitForTimeout(500);
  await pg.evaluate(() => window.__tunnelRats.mission('rescue_pow', 11));
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: `/tmp/q-hint-${tag}.png` });
  await pg.keyboard.press('KeyH'); await pg.waitForTimeout(300);
  console.log(await pg.evaluate(() => [window.__tunnelRats.sim().card, window.__tunnelRats.sim().paused]));
  await pg.screenshot({ path: `/tmp/q-card-${tag}.png` });
  await pg.keyboard.press('KeyH'); await pg.keyboard.press('KeyP'); await pg.waitForTimeout(300);
  await pg.screenshot({ path: `/tmp/q-pause-${tag}.png` });
}
await b.close(); server.close();
