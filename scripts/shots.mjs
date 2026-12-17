// Screenshots of the text-heavy screens, for before/after comparison.
// Usage: node scripts/shots.mjs <outDir> (serves ./preview)
import { chromium } from 'playwright';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const out = process.argv[2];
mkdirSync(out, { recursive: true });
const root = join(process.cwd(), 'preview');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ogg': 'audio/ogg' };
const server = createServer((req, res) => {
  let p = (req.url || '/').split('?')[0];
  if (p === '/') p = '/index.html';
  const f = normalize(join(root, p));
  if (!existsSync(f) || statSync(f).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': mime[extname(f)] || 'application/octet-stream' }).end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const b = await chromium.launch();
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await pg.goto(url + '?notut');
await pg.waitForTimeout(800);
const shot = async (n) => {
  await pg.waitForTimeout(350);
  await pg.screenshot({ path: `${out}/${n}.png` });
};
await shot('title');
for (const [t, tag] of [[9, 'briefing-a'], [26, 'briefing-b']]) {
  await pg.evaluate(([t]) => window.__tunnelRats.scene('briefing', 'rescue_pow', 3, t), [t]);
  await shot(tag);
}
for (const [t, tag] of [[2.4, 'descent-date'], [5.8, 'descent-entry']]) {
  await pg.evaluate(([t]) => window.__tunnelRats.scene('descent', 'rescue_pow', 3, t), [t]);
  await shot(tag);
}
await pg.evaluate(() => {
  window.__tunnelRats.mission('intel_docs', 11);
  const s = window.__tunnelRats.sim();
  for (const m of s.levels) m.enemies = [];
  const m = s.levels[1];
  const i = m.props.findIndex((p) => p.kind === 'desk' && p.use && !p.use.chain);
  const p = m.props[i];
  s.map = m;
  s.player.x = p.x;
  s.player.y = p.y + 0.95;
  s.player.angle = -Math.PI / 2;
  s.player.flashlightOn = true;
  s.player.battery = 200;
  window.__deskIdx = i;
});
await shot('hud-prompt');
await pg.keyboard.press('KeyH');
await shot('controls-card');
await pg.keyboard.press('KeyH');
await pg.keyboard.press('KeyP');
await shot('pause');
await pg.keyboard.press('KeyP');
await pg.keyboard.press('KeyE');
await pg.waitForTimeout(300);
await pg.evaluate(() => {
  const s = window.__tunnelRats.sim();
  const b = s.bench;
  const d = b.objs.find((o) => o.type === 'doc');
  if (d) { d.under = undefined; b.read = { id: d.id, back: false }; }
});
await shot('document');
await pg.keyboard.press('Escape');
await pg.keyboard.press('Escape');
await pg.evaluate(() => {
  const s = window.__tunnelRats.sim();
  s.player.health = 0;
  s.mode = 'dead';
  s.deadT = 3;
  s.deathCause = 'TRIPWIRE.';
});
await shot('game-over');
await b.close();
server.close();
