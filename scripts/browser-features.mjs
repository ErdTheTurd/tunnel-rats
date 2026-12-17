/**
 * Feature-pass screenshots in a real browser at 1280x800: the start switches, a secret room dug open, water on
 * a wall, a ladder toward daylight, found and crafted maps with marks, the crafting page and a brighter beam.
 * Saved to /opt/cursor/artifacts.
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
const server = createServer((req, res) => {
  let path = decodeURIComponent((req.url || '/').split('?')[0]);
  if (path === '/') path = '/index.html';
  const file = normalize(join(root, path));
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404);
    res.end('missing');
    return;
  }
  res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const check = (name, ok, info) => {
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info));
  if (!ok) process.exitCode = 1;
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url + '?notut', { waitUntil: 'networkidle' });
const shot = (name) => page.screenshot({ path: join(outDir, `${name}.png`) });
const wait = (ms) => page.waitForTimeout(ms);
const press = async (k, ms = 60) => {
  await page.keyboard.down(k);
  await wait(ms);
  await page.keyboard.up(k);
  await wait(60);
};

// 1. start screen with both switches
await page.waitForSelector('[data-switch=layout]');
await page.click('[data-switch=layout]');
await page.click('[data-switch=enemies]');
check('start: both switches show the changed choice', /NON-EUCLID/.test(await page.textContent('[data-switch=layout]')) && /OFF/.test(await page.textContent('[data-switch=enemies]')));
await shot('feat-1-start-screen-switches');
await page.click('[data-switch=layout]');
await page.click('[data-switch=enemies]');

const begin = async (mission, seed, options = {}) => {
  await page.evaluate(
    ([m, s, o]) => {
      const t = window.__tunnelRats;
      const sim = t.sim();
      sim.options.layout = o.layout ?? 'normal';
      sim.options.enemies = o.enemies ?? false;
      t.mission(m, s);
      sim.player.stance = 1;
      sim.player.flashlightOn = true;
    },
    [mission, seed, options],
  );
  await wait(300);
};
const place = (x, y, angle, pitch = 0) =>
  page.evaluate(
    ([a, b, c, d]) => {
      const t = window.__tunnelRats;
      t.pose(a, b, c);
      t.sim().player.pitch = d;
    },
    [x, y, angle, pitch],
  );
const sim = (fn, arg) => page.evaluate(fn, arg);

// 2. secret room by digging
let sec = null;
for (const seed of [4, 2, 3, 5, 6, 8]) {
  await begin('rescue_pow', seed);
  sec = await sim(() => {
    const m = window.__tunnelRats.sim().map;
    const w = m.width;
    for (let i = 0; i < m.cells.length; i++) {
      if (!m.secrets[i] || m.cells[i] !== 'wall') continue;
      const x = i % w;
      const y = (i / w) | 0;
      for (const [dx, dy, a] of [[1, 0, Math.PI], [-1, 0, 0], [0, 1, -Math.PI / 2], [0, -1, Math.PI / 2]]) {
        const p = (y + dy) * w + x + dx;
        const b = (y - dy) * w + x - dx;
        const b2 = (y - 2 * dy) * w + x - 2 * dx;
        if (m.cells[p] === 'floor' && m.cells[b] === 'floor' && m.cells[b2] === 'floor' && m.doorGrid[p] < 0) return { x, y, px: x + dx + 0.5, py: y + dy + 0.5, a, tex: m.wallTex[i], i };
      }
    }
    return null;
  });
  if (sec) break;
}
check('secret: found a hollow wall with a space behind it', !!sec);
await place(sec.px, sec.py, sec.a);
await sim(() => {
  const s = window.__tunnelRats.sim();
  s.player.inv.shovel = 1;
  s.player.shovelOut = false;
});
await wait(500);
await press('e');
await wait(300);
await shot('feat-2a-tap-hollow-wall');
await page.keyboard.down('e');
await wait(4000);
await shot('feat-2b-digging-through');
await wait(5500);
await page.keyboard.up('e');
const dug = await sim((i) => window.__tunnelRats.sim().map.cells[i], sec.i);
check('secret: the wall is dug through', dug === 'floor', dug);
await page.keyboard.down('w');
await wait(1500);
await page.keyboard.up('w');
await wait(500);
await shot('feat-2c-secret-room-revealed');

// 3. water on a hard wall
let hard = null;
for (const seed of [2, 3, 4, 5, 6]) {
  await begin('rescue_pow', seed);
  hard = await sim(() => {
    const m = window.__tunnelRats.sim().map;
    const w = m.width;
    let any = null;
    for (let i = 0; i < m.cells.length; i++) {
      if (m.cells[i] !== 'wall' || !m.hard[i] || m.wallTex[i] !== 14) continue;
      const x = i % w;
      const y = (i / w) | 0;
      for (const [dx, dy, a] of [[1, 0, Math.PI], [-1, 0, 0], [0, 1, -Math.PI / 2], [0, -1, Math.PI / 2]]) {
        const p = (y + dy) * w + x + dx;
        const p2 = (y + 2 * dy) * w + x + 2 * dx;
        const back = m.cells[p2] === 'floor' && m.doorGrid[p2] < 0 ? 2 : 1;
        if (m.cells[p] === 'floor' && m.doorGrid[p] < 0) {
          const r = { i, px: x + dx + 0.5, py: y + dy + 0.5, a, bx: x + back * dx + 0.5, by: y + back * dy + 0.5 };
          if (back === 2) return r;
          any = any || r;
        }
      }
    }
    return any;
  });
  if (hard) break;
}
check('water: found a hard clay wall', !!hard);
await place(hard.px, hard.py, hard.a);
await sim(() => {
  const s = window.__tunnelRats.sim();
  s.player.inv.shovel = 1;
  s.player.inv.canteen = 1;
  s.player.water = 3;
});
await wait(400);
await page.keyboard.down('e');
await wait(900);
await page.keyboard.up('e');
await shot('feat-3a-hard-clay-dry');
await press('t');
await wait(450);
await shot('feat-3b-pouring-water-on-wall');
await wait(1400);
await place(hard.bx, hard.by, hard.a);
await wait(500);
await shot('feat-3c-wet-wall-glistening');
check('water: the wall is wet', (await sim((i) => window.__tunnelRats.sim().map.wet[i], hard.i)) & 1);

// 4. ladder toward daylight
await begin('rescue_pow', 2);
const shaft = await sim(() => {
  const m = window.__tunnelRats.sim().levels[0];
  return m.shafts[0] ? { x: m.shafts[0].x, y: m.shafts[0].y } : null;
});
check('ladder: a shaft to the surface exists', !!shaft);
const view = await sim((sh) => {
  const m = window.__tunnelRats.sim().levels[0];
  for (const [dx, dy, a] of [[2, 0, Math.PI], [-2, 0, 0], [0, 2, -Math.PI / 2], [0, -2, Math.PI / 2]]) {
    const x = sh.x + dx;
    const y = sh.y + dy;
    if (m.cells[y * m.width + x] === 'floor' && m.cells[(sh.y + dy / 2) * m.width + sh.x + dx / 2] === 'floor') return { x: x + 0.5, y: y + 0.5, a };
  }
  return { x: sh.x + 0.5, y: sh.y + 0.5, a: 0 };
}, shaft);
await place(view.x, view.y, view.a, 0.1);
await wait(500);
await shot('feat-4a-shaft-ahead-daylight');
await sim((sh) => {
  const s = window.__tunnelRats.sim();
  s.levels[0].shafts.find((q) => q.x === sh.x && q.y === sh.y).ladder = true;
}, shaft);
await wait(400);
await shot('feat-4b-ladder-in-shaft');
await place(shaft.x + 0.5, shaft.y + 0.5, view.a, 0.34);
await wait(300);
await shot('feat-4c-under-the-shaft');
await press('e');
await wait(1300);
await shot('feat-4d-climbing');
await wait(1000);
await shot('feat-4e-daylight-at-the-top');
await wait(2500);

// 5-6. maps, crafting menu
await begin('rescue_pow', 3);
await sim(() => {
  const t = window.__tunnelRats;
  t.grant('charcoal', 1);
  t.grant('map', 1);
});
const hops = await sim(() => {
  const s = window.__tunnelRats.sim();
  const m = s.map;
  const q = [Math.floor(s.player.y) * m.width + Math.floor(s.player.x)];
  const seen = new Set(q);
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    for (const n of [c + 1, c - 1, c + m.width, c - m.width]) if (!seen.has(n) && m.cells[n] === 'floor') { seen.add(n); q.push(n); }
  }
  const far = (c) => m.traps.every((t) => Math.hypot(t.x - ((c % m.width) + 0.5), t.y - (Math.floor(c / m.width) + 0.5)) > 2.5) && !m.trapRooms.some((r) => Math.hypot(r.plate.x - (c % m.width), r.plate.y - Math.floor(c / m.width)) < 6);
  return q.filter((c, k) => k % 5 === 0 && far(c)).slice(0, 80).map((c) => [(c % m.width) + 0.5, Math.floor(c / m.width) + 0.5]);
});
const marksAt = [hops[2], hops[9], hops[17], hops[24]].filter(Boolean);
const mark = async (kindIdx, at) => {
  await sim(([k, p]) => {
    const t = window.__tunnelRats;
    t.pose(p[0], p[1], 0);
    t.sim().markSel = k;
  }, [kindIdx, at]);
  await wait(150);
  await press('e');
  await wait(150);
};
await press('n');
check('map: N holds the sheet', await sim(() => window.__tunnelRats.sim().mapOpen));
for (const [k, at] of [[0, marksAt[0]], [1, marksAt[1]], [3, marksAt[2]], [4, marksAt[3]]]) if (at) await mark(k, at);
await wait(200);
await shot('feat-5a-found-map-held-with-marks');
await press('n');
await place(hops[0][0], hops[0][1], 0);
await sim(() => {
  const t = window.__tunnelRats;
  t.grant('parchment', 4);
  for (const [k, n] of [['bamboo', 3], ['vine', 2], ['cloth', 2], ['stick', 1], ['fuel', 1], ['bristles', 1], ['wire', 1]]) t.grant(k, n);
});
await press('Tab');
await press('q');
await wait(300);
await shot('feat-6-crafting-menu-new-recipes');
const mapIdx = await sim(async () => {
  const s = window.__tunnelRats.sim();
  return s.craftSel;
});
void mapIdx;
// move the pick to MAP by key presses and make it
for (let i = 0; i < 40; i++) {
  const sel = await sim(() => window.__tunnelRats.sim().craftSel);
  const txt = await sim(() => document.title);
  void txt;
  if (sel === 6) break;
  await press('ArrowDown');
}
await shot('feat-6b-crafting-map-recipe');
await press('e');
await wait(300);
await press('Tab');
const sheets = await sim(() => window.__tunnelRats.sim().player.sheets.length);
check('craft: four parchment make a second map', sheets === 2, sheets);
for (const at of hops) {
  await sim((p) => window.__tunnelRats.pose(p[0], p[1], 0), at);
  await wait(70);
}
await press('n');
check('map: held again', await sim(() => window.__tunnelRats.sim().mapOpen));
await press('q');
await sim(() => (window.__tunnelRats.sim().markSel = 0));
const here = await sim(() => {
  const p = window.__tunnelRats.sim().player;
  return [p.x, p.y];
});
void here;
for (const [k, at] of [[2, hops[6]], [5, hops[12]], [3, hops[20]], [7, hops[28]], [6, hops[34]]]) if (at) await mark(k, at);
await wait(200);
await shot('feat-5b-crafted-map-held-with-marks');
await press('n');

// 7. brighter beam after a bulb
await begin('rescue_pow', 2);
await sim(() => {
  const s = window.__tunnelRats.sim();
  s.player.lightLevel = 0;
});
await wait(500);
await shot('feat-7a-light-before');
await sim(() => {
  const t = window.__tunnelRats;
  t.grant('bulb', 1);
  t.grant('bulb', 1);
  t.grant('lamp', 1);
});
await wait(600);
await shot('feat-7b-light-after-bulbs');
check('light: the level went up', (await sim(() => window.__tunnelRats.sim().player.lightLevel)) >= 3);

check('no page errors', errors.length === 0, errors);
await browser.close();
server.close();
