// Drives the built preview in a real browser: controls card, search prompt, searched props, close-up paper.
// Usage: npm run build:preview && node scripts/browser-furniture.mjs [outDir]
import { chromium } from 'playwright';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const out = process.argv[2] || '/opt/cursor/artifacts';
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
let fails = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!ok) fails++;
};

const place = (pg, level, x, y, angle) =>
  pg.evaluate(
    ([level, x, y, angle]) => {
      const s = window.__tunnelRats.sim();
      s.map = s.levels[level];
      s.player.x = x;
      s.player.y = y;
      s.player.angle = angle;
      s.player.pitch = 0;
      s.player.flashlightOn = true;
      s.player.battery = 120;
    },
    [level, x, y, angle],
  );
const sim = (pg, fn) => pg.evaluate(fn);

for (const [tag, o] of [
  ['desktop', { viewport: { width: 1280, height: 800 } }],
  ['mobile', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
]) {
  const pg = await (await b.newContext(o)).newPage();
  pg.on('pageerror', (e) => {
    console.log('PAGEERROR', e.message);
    fails++;
  });
  await pg.goto(url);
  await pg.waitForTimeout(500);
  await pg.evaluate(() => window.__tunnelRats.mission('intel_docs', 11));
  await pg.waitForTimeout(300);

  // controls card
  await pg.keyboard.press('KeyH');
  await pg.waitForTimeout(250);
  check(`${tag}: H opens the card`, await sim(pg, () => window.__tunnelRats.sim().card));
  await pg.screenshot({ path: `${out}/controls-card-${tag}.png` });
  await pg.keyboard.press('KeyH');
  await pg.waitForTimeout(150);

  // kitchen pot: prompt, search, tipped pot
  await place(pg, 0, 30.5, 3.7, -Math.PI / 2);
  await sim(pg, () => (window.__tunnelRats.sim().player.health = 0.6));
  await pg.waitForTimeout(250);
  await pg.screenshot({ path: `${out}/prompt-pot-${tag}.png` });
  await pg.keyboard.press('KeyE');
  await pg.waitForTimeout(350);
  await pg.screenshot({ path: `${out}/searching-pot-${tag}.png` });
  await pg.waitForTimeout(1200);
  const h = await sim(pg, () => window.__tunnelRats.sim().player.health);
  check(`${tag}: eating from the pot heals`, h > 0.7, `health ${h.toFixed(2)}`);
  await pg.screenshot({ path: `${out}/pot-tipped-${tag}.png` });

  // officer desk: prompt, search, close-up
  await place(pg, 1, 28.5, 5.7, -Math.PI / 2);
  await sim(pg, () => {
    const s = window.__tunnelRats.sim();
    s.map.traps = s.map.traps.filter((t) => t.prop === undefined);
    for (const pr of s.map.props) if (pr.use) pr.use.used = false;
  });
  await pg.waitForTimeout(250);
  await pg.screenshot({ path: `${out}/prompt-desk-${tag}.png` });
  await pg.keyboard.press('KeyE');
  await pg.waitForTimeout(1500);
  check(`${tag}: desk search opens the paper`, await sim(pg, () => !!window.__tunnelRats.sim().reading));
  await pg.screenshot({ path: `${out}/desk-closeup-${tag}.png` });
  await pg.keyboard.press('KeyE');
  await pg.waitForTimeout(250);
  await pg.screenshot({ path: `${out}/desk-searched-${tag}.png` });
  check(`${tag}: E puts the paper back`, await sim(pg, () => !window.__tunnelRats.sim().reading));

  // map table close-up
  await place(pg, 1, 26.5, 16.7, -Math.PI / 2);
  await pg.waitForTimeout(250);
  await pg.keyboard.press('KeyE');
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: `${out}/map-closeup-${tag}.png` });
  await pg.keyboard.press('KeyE');

  // booby-trapped crate: thread visible, then clipped
  await sim(pg, () => {
    const s = window.__tunnelRats.sim();
    s.map = s.levels[1];
    const i = s.map.props.findIndex((p) => p.kind === 'crate');
    const pr = s.map.props[i];
    pr.use.used = false;
    s.map.traps = s.map.traps.filter((t) => t.prop === undefined);
    s.map.traps.push({ id: 'tp', x: pr.x, y: pr.y, facing: 0, armed: true, noticed: false, kind: 'grenade', axis: 'x', x0: pr.x, y0: pr.y, x1: pr.x, y1: pr.y, prop: i });
    s.player.x = pr.x;
    s.player.y = pr.y + 1.0;
    s.player.angle = -Math.PI / 2;
    s.player.flashlightOn = true;
    s.player.inv.cutters = 1;
  });
  await pg.waitForTimeout(400);
  const noticed = await sim(pg, () => window.__tunnelRats.sim().map.traps.some((t) => t.prop !== undefined && t.noticed));
  check(`${tag}: torch shows the thread`, noticed);
  await pg.screenshot({ path: `${out}/trapped-crate-${tag}.png` });
  await pg.keyboard.press('KeyE');
  await pg.waitForTimeout(250);
  check(`${tag}: E clips the wire`, await sim(pg, () => !window.__tunnelRats.sim().map.traps.some((t) => t.prop !== undefined && t.armed)));
  await pg.keyboard.press('KeyE');
  await pg.waitForTimeout(1400);
  await pg.screenshot({ path: `${out}/crate-searched-${tag}.png` });
  await pg.close();
}
await b.close();
server.close();
if (fails) {
  console.log(`${fails} check(s) failed`);
  process.exit(1);
}
console.log('furniture browser checks passed');
