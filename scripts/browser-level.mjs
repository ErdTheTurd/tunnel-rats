/** Level, pickup, inventory and melee screenshots at desktop and mobile sizes. */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const root = process.env.PREVIEW_DIR || join(process.cwd(), 'preview');
const outDir = '/opt/cursor/artifacts';
mkdirSync(outDir, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg' };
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
  await page.waitForTimeout(600);
  const shot = (n) => page.screenshot({ path: join(outDir, `level-${n}-${tag}.png`) });
  const run = (fn, arg) => page.evaluate(fn, arg);

  if (tag === 'desktop') {
    await run(() => window.__tunnelRats.mission('rescue_pow', 11));
    await run(() => {
      const s = window.__tunnelRats.sim();
      const old = document.getElementById('dbgmap');
      if (old) old.remove();
      const wrap = document.createElement('div');
      wrap.id = 'dbgmap';
      wrap.style.cssText = 'position:fixed;inset:0;background:#120b07;z-index:99;display:flex;gap:16px;align-items:center;justify-content:center';
      const col = { entry: '#8a6a3a', sleeping: '#6a4a8a', kitchen: '#a85a2a', aid: '#5aa86a', ammo: '#a8a02a', conference: '#4a7aa8', well: '#3a6aa8', shrine: '#a83a5a' };
      for (const lv of s.levels) {
        const c = document.createElement('canvas');
        const Z = 10;
        c.width = lv.width * Z;
        c.height = lv.height * Z;
        const g = c.getContext('2d');
        g.fillStyle = '#241711';
        g.fillRect(0, 0, c.width, c.height);
        for (let y = 0; y < lv.height; y++) for (let x = 0; x < lv.width; x++) {
          const k = lv.cells[y * lv.width + x];
          if (k === 'wall') continue;
          g.fillStyle = k === 'exit' ? '#f0e0a0' : '#7a5a3a';
          g.fillRect(x * Z, y * Z, Z, Z);
        }
        for (const r of lv.rooms) {
          g.fillStyle = (col[r.kind] || '#9a7a4a') + 'aa';
          g.fillRect(r.x0 * Z, r.y0 * Z, (r.x1 - r.x0 + 1) * Z, (r.y1 - r.y0 + 1) * Z);
          g.fillStyle = '#fff';
          g.font = '9px monospace';
          g.fillText(r.name.slice(0, 16), r.x0 * Z + 2, r.y0 * Z + 10);
        }
        for (const d of lv.doors) { g.fillStyle = '#2af'; g.fillRect(d.x * Z, d.y * Z, Z, Z); }
        for (const i of lv.items) { g.fillStyle = '#ff0'; g.fillRect(i.x * Z - 2, i.y * Z - 2, 4, 4); }
        for (const e of lv.enemies) { g.fillStyle = '#f33'; g.fillRect(e.x * Z - 3, e.y * Z - 3, 6, 6); }
        for (const t of lv.traps) { g.fillStyle = '#f80'; g.fillRect(t.x * Z - 2, t.y * Z - 2, 4, 4); }
        wrap.appendChild(c);
      }
      document.body.appendChild(wrap);
    });
    await shot('map-overview');
    await run(() => document.getElementById('dbgmap').remove());
  }

  await run(() => window.__tunnelRats.mission('rescue_pow', 11));
  await page.waitForTimeout(300);
  const rooms = await run(() => window.__tunnelRats.sim().map.rooms.map((r) => ({ id: r.id, kind: r.kind, level: r.level, x: (r.x0 + r.x1 + 1) / 2, y: (r.y0 + r.y1 + 1) / 2, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 })));
  for (const [kind, n, a] of [['kitchen', 'room-kitchen', 0], ['shrine', 'room-shrine', 0], ['well', 'room-well', 0], ['sleeping', 'room-sleeping', 0]]) {
    const r = rooms.find((q) => q.kind === kind);
    if (!r) { console.log('missing', kind); continue; }
    await run(([r0]) => {
      const s = window.__tunnelRats.sim();
      const m = s.map;
      const inside = (q) => q.x >= r0.x0 && q.x <= r0.x1 + 1 && q.y >= r0.y0 && q.y <= r0.y1 + 1;
      const props = m.props.filter(inside);
      const want = { kitchen: 'stove', shrine: 'shrine', well: 'well', sleeping: 'cot' }[r0.kind];
      const pr = props.find((q) => q.kind === want) || props[0];
      const fx = pr ? pr.x : r0.x;
      const fy = pr ? pr.y : r0.y;
      for (const d of [2.4, 1.9, 1.5]) for (const a of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
        const x = fx - Math.cos(a) * d, y = fy - Math.sin(a) * d;
        if (m.cells[Math.floor(y) * m.width + Math.floor(x)] !== 'floor') continue;
        window.__tunnelRats.pose(x, y, a);
        s.player.flashlightOn = true;
        s.roomId = `${m.level}:${r0.id}`;
        s.roomT = 2.4;
        return;
      }
    }, [r]);
    await page.waitForTimeout(500);
    await shot(n);
  }

  // item glint and prompt
  const item = await run(() => {
    const s = window.__tunnelRats.sim();
    const it = s.map.items.find((i) => !i.taken && i.kind === 'knife') || s.map.items.find((i) => !i.taken);
    return it ? { x: it.x, y: it.y, kind: it.kind } : null;
  });
  if (item) {
    for (const [ang, d] of [[0, 1.9], [Math.PI, 1.9], [Math.PI / 2, 1.9], [-Math.PI / 2, 1.9]]) {
      const ok = await run(([ix, iy, a, dd]) => {
        const s = window.__tunnelRats.sim();
        const x = ix - Math.cos(a) * dd, y = iy - Math.sin(a) * dd;
        const c = s.map.cells[Math.floor(y) * s.map.width + Math.floor(x)];
        if (c !== 'floor') return false;
        window.__tunnelRats.pose(x, y, a);
        s.player.flashlightOn = true;
        return true;
      }, [item.x, item.y, ang, d]);
      if (ok) break;
    }
    await page.waitForTimeout(400);
    await shot('item-glint');
    await run(([ix, iy]) => {
      const s = window.__tunnelRats.sim();
      const a = Math.atan2(iy - s.player.y, ix - s.player.x);
      window.__tunnelRats.pose(ix - Math.cos(a) * 0.75, iy - Math.sin(a) * 0.75, a);
    }, [item.x, item.y]);
    await page.waitForTimeout(400);
    await shot('item-prompt');
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(350);
    await shot('item-reach');
  }
  // inventory
  await run(() => {
    const p = window.__tunnelRats.sim().player;
    for (const [k, n] of [['ammo', 6], ['bandage', 2], ['matches', 3], ['battery', 1], ['knife', 1], ['cutters', 1], ['charge', 1], ['key', 1], ['intel', 1]]) p.inv[k] = n;
    p.knifeOut = true;
  });
  await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  await shot('inventory');
  await page.waitForTimeout(250);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(300);

  // melee
  await run(() => {
    const s = window.__tunnelRats.sim();
    s.invOpen = false;
    window.__tunnelRats.pose(s.player.x, s.player.y, s.player.angle);
    s.player.knifeOut = false;
    s.player.inv.knife = 0;
  });
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(330);
  await shot('punch');
  await page.waitForTimeout(900);
  const placed = await run(() => {
    const s = window.__tunnelRats.sim();
    if (!s.map.enemies.length) s.map.enemies.push(JSON.parse(JSON.stringify(s.levels[1].enemies[0])));
    const e = s.map.enemies[0];
    const p = s.player;
    e.x = p.x + Math.cos(p.angle) * 1.05;
    e.y = p.y + Math.sin(p.angle) * 1.05;
    e.facing = p.angle;
    e.state = 'patrol';
    e.seesPlayer = false;
    e.patrol = [{ x: e.x, y: e.y }];
    s.player.inv.knife = 1;
    s.player.knifeOut = true;
    return true;
  });
  if (placed) {
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(450);
    await shot('takedown');
  }
  await page.waitForTimeout(1200);

  for (const [n, t] of [['dusk', 2.8], ['tunnel', 5.9]]) {
    await run(([t]) => window.__tunnelRats.scene('descent', 'rescue_pow', 5, t), [t]);
    await page.waitForTimeout(150);
    await shot(`caption-${n}`);
  }
  if (errs.length) console.log('ERRORS', tag, errs);
  await ctx.close();
}
await browser.close();
server.close();
