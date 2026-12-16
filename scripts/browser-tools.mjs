/**
 * Shovel, brush, sign, pit and new-enemy verification in a real browser at 1280x800.
 * Screenshots go to /opt/cursor/artifacts (not committed).
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'preview');
const outDir = '/opt/cursor/artifacts';
mkdirSync(outDir, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.map': 'application/json' };

function serve(dir) {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      let path = decodeURIComponent((req.url || '/').split('?')[0]);
      if (path === '/') path = '/index.html';
      const file = normalize(join(dir, path));
      if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end('missing');
        return;
      }
      res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

const check = (name, ok, info) => {
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info));
  if (!ok) process.exitCode = 1;
};

const { server, url } = await serve(root);
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url + '?notut', { waitUntil: 'networkidle' });
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = (name) => page.screenshot({ path: join(outDir, `${name}.png`) });

await ev(() => window.__tunnelRats.mission('rescue_pow', 3));
await page.waitForTimeout(300);

// stand a short way back from a point, looking at it, on open floor
const standBack = (tx, ty, dist, skip = 0) =>
  ev(
    ([tx, ty, dist, skip]) => {
      const s = window.__tunnelRats.sim();
      const m = s.map;
      const open = (x, y) => m.cells[Math.floor(y) * m.width + Math.floor(x)] !== 'wall';
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const px = tx - Math.cos(a) * dist;
        const py = ty - Math.sin(a) * dist;
        let ok = true;
        for (let t = skip; t <= 1; t += 0.1) if (!open(tx + (px - tx) * t, ty + (py - ty) * t)) ok = false;
        if (ok) {
          window.__tunnelRats.pose(px, py, a);
          s.player.flashlightOn = true;
          s.player.stance = 0;
          return true;
        }
      }
      return false;
    },
    [tx, ty, dist, skip],
  );

// ---- sign: dirty, then brushed, then the brush breaks
const sign = await ev(() => {
  const s = window.__tunnelRats.sim();
  s.player.inv.brush = 1;
  s.player.brushUses = 0;
  const lvl = s.map.signs.length ? s.map : s.levels.find((l) => l.signs.length);
  s.map = lvl;
  const sg = lvl.signs.find((q) => q.kind === 'exit') ?? lvl.signs[0];
  for (const q of lvl.signs) q.dirt = 1;
  return { x: sg.x, y: sg.y, id: sg.id };
});
check('level has signs', !!sign);
check('stood at the sign', await standBack(sign.x, sign.y, 0.85));
await page.waitForTimeout(500);
await shot('sign-1-dirty');
const prompt1 = await ev(() => {
  const s = window.__tunnelRats.sim();
  return s.player.work;
});
await page.keyboard.down('KeyE');
await page.waitForTimeout(900);
await shot('sign-2-brushing');
await page.waitForTimeout(1200);
await page.keyboard.up('KeyE');
await page.waitForTimeout(200);
const dirtAfter = await ev((id) => window.__tunnelRats.sim().map.signs.find((q) => q.id === id).dirt, sign.id);
check('holding E cleans the sign', dirtAfter === 0, dirtAfter);
await page.waitForTimeout(300);
await shot('sign-3-clean');

// the next two signs, then it snaps
for (let n = 0; n < 2; n++) {
  const next = await ev(() => {
    const s = window.__tunnelRats.sim();
    const sg = s.map.signs.find((q) => q.dirt > 0);
    return sg ? { x: sg.x, y: sg.y, id: sg.id } : null;
  });
  if (!next) break;
  await standBack(next.x, next.y, 0.85);
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(n === 1 ? 1300 : 2200);
  if (n === 1) await shot('brush-4-last-sign');
  await page.waitForTimeout(n === 1 ? 600 : 0);
  if (n === 1) await shot('brush-5-breaks');
  await page.keyboard.up('KeyE');
  await page.waitForTimeout(150);
}
await page.waitForTimeout(400);
const brushLeft = await ev(() => window.__tunnelRats.sim().player.inv.brush ?? 0);
check('brush gone after three signs', brushLeft === 0, brushLeft);

// ---- pit: leaf tell then the fall
const pit = await ev(() => {
  const s = window.__tunnelRats.sim();
  for (const m of s.levels) {
    const t = m.traps.find((q) => q.kind === 'punji' && q.armed);
    if (t) {
      s.map = m;
      return { x: t.x, y: t.y };
    }
  }
  return null;
});
check('a pit exists', !!pit);
await ev(([x, y]) => {
  const s = window.__tunnelRats.sim();
  s.player.pitch = -0.55;
  window.__tunnelRats.pose(x, y, 0);
}, [pit.x, pit.y]);
await standBack(pit.x, pit.y, 0.95);
await ev(() => {
  window.__tunnelRats.sim().player.pitch = -0.42;
});
await page.waitForTimeout(500);
await shot('pit-1-leaf-tell');
await ev(([x, y]) => {
  const s = window.__tunnelRats.sim();
  s.player.x = x;
  s.player.y = y;
}, [pit.x, pit.y]);
await page.waitForTimeout(900);
await shot('pit-2-falling');
await page.waitForTimeout(500);
await shot('pit-3-spikes');
await page.waitForTimeout(1800);
await shot('pit-4-open-hole');

// ---- shovel on a loose-clay wall
await ev(() => {
  const s = window.__tunnelRats.sim();
  s.player.health = 1;
  s.player.pitch = 0;
  s.player.inv.shovel = 1;
  s.player.shovelOut = true;
  s.player.knifeOut = false;
});
const dig = await ev(() => {
  const s = window.__tunnelRats.sim();
  for (const m of s.levels) {
    const d = m.digs.find((q) => q.kind === 'wall' && !q.done);
    if (d) {
      s.map = m;
      return { x: d.x + 0.5, y: d.y + 0.5, id: d.id };
    }
  }
  return null;
});
check('a loose-clay wall exists', !!dig);
check('stood at the clay', await standBack(dig.x, dig.y, 1.0, 0.6));
await page.waitForTimeout(500);
await shot('shovel-1-loose-clay');
await page.keyboard.down('KeyE');
await page.waitForTimeout(1800);
await shot('shovel-2-digging');
await page.waitForTimeout(3500);
await page.keyboard.up('KeyE');
await page.waitForTimeout(300);
const done = await ev((id) => window.__tunnelRats.sim().map.digs.find((q) => q.id === id).done, dig.id);
check('the wall is dug through', done);
await shot('shovel-3-through');

// ---- new enemies
for (const role of ['sleeper', 'ambusher']) {
  const e = await ev((role) => {
    const s = window.__tunnelRats.sim();
    for (const m of s.levels) {
      const q = m.enemies.find((z) => z.role === role);
      if (q) {
        s.map = m;
        return { x: q.x, y: q.y };
      }
    }
    return null;
  }, role);
  check(`a ${role} exists`, !!e);
  if (!e) continue;
  await standBack(e.x, e.y, role === 'sleeper' ? 1.5 : 1.7);
  await page.waitForTimeout(500);
  await shot(`enemy-${role}`);
}

check('no page errors', errors.length === 0, errors.slice(0, 4));
await browser.close();
server.close();
