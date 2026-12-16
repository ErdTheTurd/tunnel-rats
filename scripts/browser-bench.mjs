// Drives the built preview in a real browser: the top-down prop view with the mouse (and a finger), the well crank,
// a locked strongbox and its reward, mouse look after leaving the view. Screenshots land in the output directory.
// Usage: npm run build:preview && node scripts/browser-bench.mjs [outDir]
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
const wait = (pg, ms) => pg.waitForTimeout(ms);

async function boot(o) {
  const ctx = await b.newContext(process.env.VIDEO_DIR && o.viewport.width > 600 ? { ...o, recordVideo: { dir: process.env.VIDEO_DIR, size: o.viewport } } : o);
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => {
    console.log('PAGEERROR', e.message);
    fails++;
  });
  await pg.goto(url + '?notut');
  await wait(pg, 500);
  return pg;
}

/** Start a mission whose seed carries every wanted chain type. */
async function seeded(pg, types) {
  const seed = await pg.evaluate((types) => {
    const t = window.__tunnelRats;
    for (let s = 1; s < 200; s++) {
      t.mission('intel_docs', s);
      const have = t.sim().chains.map((c) => c.type);
      if (types.every((x) => have.includes(x))) return s;
    }
    return -1;
  }, types);
  await pg.evaluate(() => {
    const s = window.__tunnelRats.sim();
    for (const m of s.levels) m.enemies = [];
    s.player.health = 1;
    s.player.battery = 200;
  });
  await wait(pg, 300);
  return seed;
}

const stand = (pg, level, idx) =>
  pg.evaluate(
    ([level, idx]) => {
      const s = window.__tunnelRats.sim();
      const m = s.levels[level];
      const p = m.props[idx];
      m.traps = m.traps.filter((t) => t.prop !== idx);
      s.map = m;
      s.player.x = p.x;
      s.player.y = p.y + 0.95;
      s.player.angle = -Math.PI / 2;
      s.player.pitch = 0;
      s.player.flashlightOn = true;
      s.player.z = 0;
    },
    [level, idx],
  );

const benchObjs = (pg) => pg.evaluate(() => window.__tunnelRats.sim().bench?.objs.map((o) => ({ ...o })) ?? null);
const benchInfo = (pg) => pg.evaluate(() => {
  const s = window.__tunnelRats.sim();
  const b = s.bench;
  return b ? { kind: b.kind, w: b.w, h: b.h, depth: b.depth, hasKey: b.hasKey, heard: b.heard } : null;
});
const at = async (pg, x, y) => {
  const c = await pg.evaluate(([x, y]) => window.__tunnelRats.benchClient(x, y), [x, y]);
  return c;
};

async function mouseDrag(pg, pts) {
  const first = await at(pg, pts[0][0], pts[0][1]);
  await pg.mouse.move(first.x, first.y);
  await wait(pg, 40);
  await pg.mouse.down();
  await wait(pg, 40);
  for (const [x, y] of pts.slice(1)) {
    const c = await at(pg, x, y);
    await pg.mouse.move(c.x, c.y);
    await wait(pg, 18);
  }
  await wait(pg, 30);
  await pg.mouse.up();
  await wait(pg, 60);
}

const line = (x0, y0, x1, y1, step = 4) => {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
  return Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
};
const circle = (cx, cy, r, turns, dir = 1) => {
  const n = Math.ceil(turns * 36);
  return Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(dir * (i / 36) * Math.PI * 2) * r, cy + Math.sin(dir * (i / 36) * Math.PI * 2) * r]);
};
const ctr = (o) => [o.x + o.w / 2, o.y + o.h / 2];

// ---------------------------------------------------------------- desktop
{
  const pg = await boot({ viewport: { width: 1280, height: 800 } });
  const seed = await seeded(pg, ['well_key', 'combo']);
  check('desktop: found a seed with a well key and a combination', seed > 0, `seed ${seed}`);
  const world = await pg.evaluate(() => {
    const s = window.__tunnelRats.sim();
    const find = (kind, pick) => {
      for (const m of s.levels) {
        const i = m.props.findIndex((p) => p.kind === kind && p.use && pick(p));
        if (i >= 0) return [m.level, i];
      }
      return null;
    };
    const wk = s.chains.find((c) => c.type === 'well_key');
    const cb = s.chains.find((c) => c.type === 'combo');
    return {
      desk: find('desk', (p) => !p.use.chain),
      wk,
      cb,
    };
  });

  // --- a plain desk
  await stand(pg, ...world.desk);
  await wait(pg, 250);
  await pg.screenshot({ path: `${out}/bench-0-world-desk-prompt.png` });
  const angle0 = (await pg.evaluate(() => window.__tunnelRats.getPlayer())).angle;
  await pg.keyboard.press('KeyE');
  await wait(pg, 300);
  check('desktop: E on the desk opens the top-down view', !!(await benchInfo(pg)));
  check('desktop: pointer lock is released while it is open', !(await pg.evaluate(() => window.__tunnelRats.isLocked())));
  await pg.screenshot({ path: `${out}/bench-1-desk-closed.png` });

  let objs = await benchObjs(pg);
  const drawer = objs.filter((o) => o.type === 'drawer')[0];
  const [dx, dy] = ctr(drawer);
  const pile = objs.find((o) => o.type === 'papers');
  await mouseDrag(pg, line(dx, dy, dx, dy + 30, 3));
  await pg.mouse.move(...Object.values(await at(pg, dx + 40, dy - 50)));
  await wait(pg, 250);
  objs = await benchObjs(pg);
  check('desktop: dragging a drawer slides it open', objs.find((o) => o.id === drawer.id).t > 0.95);
  await pg.screenshot({ path: `${out}/bench-2-desk-drawer-open.png` });

  const [px, py] = ctr(pile);
  await mouseDrag(pg, line(px, py, px < 120 ? px + 110 : px - 100, py + 28, 4));
  await wait(pg, 200);
  await pg.screenshot({ path: `${out}/bench-3-desk-papers-shoved.png` });
  objs = await benchObjs(pg);
  const loot = objs.filter((o) => o.type === 'item' && !o.taken && (o.inside !== undefined || o.under?.includes(pile.id)));
  const info = await benchInfo(pg);
  const before = await pg.evaluate(() => JSON.stringify(window.__tunnelRats.sim().player.inv));
  for (const it of loot) {
    const [ix, iy] = ctr(it);
    await mouseDrag(pg, line(ix, iy, 80, info.h - 8, 5));
  }
  const afterInv = await pg.evaluate(() => JSON.stringify(window.__tunnelRats.sim().player.inv));
  check('desktop: dragging loot to the pack strip takes it', loot.length === 0 || before !== afterInv, `${before} -> ${afterInv}`);
  await pg.screenshot({ path: `${out}/bench-4-desk-pack-strip.png` });

  // --- leaving: Escape, then mouse look must feel right
  await pg.keyboard.press('Escape');
  await wait(pg, 250);
  check('desktop: Escape leaves the view', !(await benchInfo(pg)));
  const angle1 = (await pg.evaluate(() => window.__tunnelRats.getPlayer())).angle;
  check('desktop: leaving does not swing the view', Math.abs(angle1 - angle0) < 1e-3, `${angle0.toFixed(3)} -> ${angle1.toFixed(3)}`);
  const pausedAfter = await pg.evaluate(() => window.__tunnelRats.sim().paused);
  check('desktop: leaving does not pause the game', pausedAfter === false);
  await pg.mouse.click(640, 400);
  await wait(pg, 200);
  const locked = await pg.evaluate(() => window.__tunnelRats.isLocked());
  const a2 = (await pg.evaluate(() => window.__tunnelRats.getPlayer())).angle;
  for (let i = 0; i < 12; i++) {
    await pg.mouse.move(640 + i * 6, 400);
    await wait(pg, 16);
  }
  await wait(pg, 100);
  const a3 = (await pg.evaluate(() => window.__tunnelRats.getPlayer())).angle;
  check('desktop: the next click re-engages look and the mouse turns the view', Math.abs(a3 - a2) > 0.01 && Math.abs(a3 - a2) < 1.2, `locked ${locked}, ${a2.toFixed(3)} -> ${a3.toFixed(3)}`);

  // --- the well: crank a bucket down for a brass key
  const wellKey = world.wk;
  await stand(pg, ...wellKey.source);
  await wait(pg, 150);
  await pg.keyboard.press('KeyE');
  await wait(pg, 300);
  check('desktop: E at the well opens the crank view', (await benchInfo(pg))?.kind === 'well');
  await pg.screenshot({ path: `${out}/bench-5-well-closed.png` });
  objs = await benchObjs(pg);
  const crank = objs.find((o) => o.type === 'crank');
  const [kx, ky] = ctr(crank);
  const lower = circle(kx, ky, 11, 1.7);
  await mouseDrag(pg, lower);
  let depth = (await benchInfo(pg)).depth;
  await pg.mouse.move(...Object.values(await at(pg, kx + 11, ky)));
  await pg.mouse.down();
  await wait(pg, 30);
  for (const [x, y] of circle(kx, ky, 11, 0.2).slice(1)) {
    const c = await at(pg, x, y);
    await pg.mouse.move(c.x, c.y);
    await wait(pg, 16);
  }
  await wait(pg, 150);
  await pg.screenshot({ path: `${out}/bench-6-well-crank-mid.png` });
  await pg.mouse.up();
  check('desktop: dragging in circles on the crank lowers the bucket', depth > 0.2, `depth ${depth.toFixed(2)}`);
  await mouseDrag(pg, circle(kx, ky, 11, 3.2));
  await wait(pg, 150);
  depth = (await benchInfo(pg)).depth;
  check('desktop: the bucket reaches the water', depth > 0.97 && (await benchInfo(pg)).hasKey === true, `depth ${depth.toFixed(2)}`);
  await pg.screenshot({ path: `${out}/bench-7-well-bottom.png` });
  await mouseDrag(pg, circle(kx, ky, 11, 3.8, -1));
  await wait(pg, 200);
  objs = await benchObjs(pg);
  const key = objs.find((o) => o.item === 'brasskey');
  check('desktop: winding it back brings a key up in the bucket', !!key);
  await pg.screenshot({ path: `${out}/bench-8-well-key-at-rim.png` });
  const wh = (await benchInfo(pg)).h;
  const [bx, by] = ctr(key);
  await mouseDrag(pg, line(bx, by, 60, wh - 8, 5));
  check('desktop: the key rides to the pack', await pg.evaluate(() => (window.__tunnelRats.sim().player.inv.brasskey ?? 0) === 1));
  await pg.keyboard.press('Escape');
  await wait(pg, 200);

  // --- the lock it opens
  await stand(pg, ...wellKey.target);
  await wait(pg, 150);
  await pg.keyboard.press('KeyE');
  await wait(pg, 300);
  objs = await benchObjs(pg);
  const lock = objs.find((o) => o.type === 'lock');
  check('desktop: the target shows a lock', !!lock && lock.locked === true);
  const host = objs[lock.heldBy];
  await pg.evaluate(() => (window.__tunnelRats.sim().player.inv.brasskey = 0));
  const [hx, hy] = ctr(host);
  await mouseDrag(pg, line(hx - 20, hy, hx - 20, hy + 20, 3));
  await pg.screenshot({ path: `${out}/bench-9-locked-target.png` });
  await pg.evaluate(() => (window.__tunnelRats.sim().player.inv.brasskey = 1));
  const [lx, ly] = ctr(lock);
  const lc = await at(pg, lx, ly);
  await pg.mouse.move(lc.x, lc.y);
  await wait(pg, 40);
  await pg.mouse.down();
  await wait(pg, 40);
  await pg.mouse.up();
  await wait(pg, 250);
  check('desktop: the key from the pack opens it', await pg.evaluate(() => window.__tunnelRats.sim().chains.find((c) => c.type === 'well_key').opened));
  objs = await benchObjs(pg);
  const tHost = objs[lock.heldBy];
  const [thx, thy] = ctr(tHost);
  await mouseDrag(pg, line(thx - 18, thy, thx - 18 + tHost.tx, thy + tHost.ty, 4));
  await wait(pg, 300);
  await pg.screenshot({ path: `${out}/bench-10-unlocked-reward.png` });
  objs = await benchObjs(pg);
  const rew = objs.filter((o) => o.type === 'item' && !o.taken && o.item !== 'brasskey');
  const hb = (await benchInfo(pg)).h;
  for (const it of rew) {
    if (!it.inside && !it.under) continue;
    const [ix, iy] = ctr(it);
    await mouseDrag(pg, line(ix, iy, 90, hb - 8, 5));
  }
  const gotReward = await pg.evaluate(() => {
    const s = window.__tunnelRats.sim();
    return s.chains.find((c) => c.type === 'well_key').reward.some((k) => (s.player.inv[k] ?? 0) > 0);
  });
  check('desktop: the reward comes out into the pack', gotReward);
  await pg.keyboard.press('Escape');
  await wait(pg, 200);

  // --- combination strongbox
  const cb = world.cb;
  await stand(pg, ...cb.target);
  await wait(pg, 150);
  await pg.keyboard.press('KeyE');
  await wait(pg, 300);
  check('desktop: the strongbox opens its view', (await benchInfo(pg))?.kind === 'strongbox');
  await pg.mouse.move(...Object.values(await at(pg, 150, 60)));
  await wait(pg, 200);
  await pg.screenshot({ path: `${out}/bench-11-strongbox-locked.png` });
  objs = await benchObjs(pg);
  const wheels = objs.filter((o) => o.type === 'wheel');
  for (let i = 0; i < wheels.length; i++) {
    const [wx, wy] = ctr(wheels[i]);
    await mouseDrag(pg, line(wx, wy, wx, wy - 11 * cb.code[i] - 3, 1));
    if (i === 1) await pg.screenshot({ path: `${out}/bench-12-strongbox-dialling.png` });
  }
  await wait(pg, 500);
  check('desktop: the right wheels unlock it', await pg.evaluate(() => window.__tunnelRats.sim().chains.find((c) => c.type === 'combo').opened));
  await pg.mouse.move(...Object.values(await at(pg, 40, 100)));
  await wait(pg, 200);
  await pg.screenshot({ path: `${out}/bench-13-strongbox-open-reward.png` });
  objs = await benchObjs(pg);
  const hb2 = (await benchInfo(pg)).h;
  for (const it of objs.filter((o) => o.type === 'item' && !o.taken)) {
    const [ix, iy] = ctr(it);
    await mouseDrag(pg, line(ix, iy, 100, hb2 - 8, 5));
  }
  check('desktop: the strongbox pays out', await pg.evaluate(() => {
    const s = window.__tunnelRats.sim();
    return s.chains.find((c) => c.type === 'combo').reward.some((k) => (s.player.inv[k] ?? 0) > 0);
  }));
  await pg.screenshot({ path: `${out}/bench-14-strongbox-emptied.png` });
  await pg.keyboard.press('Escape');
  await wait(pg, 200);

  // --- right click backs out; an enemy approaching tints the edges
  await stand(pg, ...world.desk);
  await pg.keyboard.press('KeyE');
  await wait(pg, 200);
  await pg.evaluate(() => {
    const s = window.__tunnelRats.sim();
    const m = s.map;
    const open = [];
    for (let y = 1; y < m.height - 1; y++) for (let x = 1; x < m.width - 1; x++) if (m.cells[y * m.width + x] !== 'wall' && Math.hypot(x + 0.5 - s.player.x, y + 0.5 - s.player.y) > 3.5 && Math.hypot(x + 0.5 - s.player.x, y + 0.5 - s.player.y) < 5) open.push([x, y]);
    s.levels.forEach((l) => (l.enemies = []));
    window.__enemyCount = open.length;
  });
  await pg.mouse.move(640, 300);
  await wait(pg, 200);
  await pg.screenshot({ path: `${out}/bench-15-desk-dark-torch.png` });
  await pg.mouse.click(640, 300, { button: 'right' });
  await wait(pg, 250);
  check('desktop: right click backs out of the view', !(await benchInfo(pg)));
  await pg.context().close();
}

// ---------------------------------------------------------------- phone
{
  const pg = await boot({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const seed = await seeded(pg, ['well_key']);
  check('mobile: seeded', seed > 0);
  const desk = await pg.evaluate(() => {
    const s = window.__tunnelRats.sim();
    for (const m of s.levels) {
      const i = m.props.findIndex((p) => p.kind === 'desk' && p.use && !p.use.chain);
      if (i >= 0) return [m.level, i];
    }
    return null;
  });
  await stand(pg, ...desk);
  await wait(pg, 300);
  await pg.tap('#btn-clip');
  await wait(pg, 350);
  check('mobile: tapping USE opens the view', !!(await benchInfo(pg)));
  check('mobile: the touch controls are hidden while it is open', await pg.evaluate(() => document.getElementById('touch-controls').classList.contains('hidden')));
  await pg.screenshot({ path: `${out}/bench-mobile-1-desk.png` });
  const cdp = await pg.context().newCDPSession(pg);
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const objs = await benchObjs(pg);
  const drawer = objs.filter((o) => o.type === 'drawer')[0];
  const [dx, dy] = ctr(drawer);
  const pts = line(dx, dy, dx, dy + 30, 3);
  const c0 = await at(pg, pts[0][0], pts[0][1]);
  await touch('touchStart', c0.x, c0.y);
  await wait(pg, 50);
  for (const [x, y] of pts.slice(1)) {
    const c = await at(pg, x, y);
    await touch('touchMove', c.x, c.y);
    await wait(pg, 18);
  }
  await touch('touchEnd', 0, 0);
  await wait(pg, 300);
  const objs2 = await benchObjs(pg);
  check('mobile: dragging a drawer with a finger slides it open', objs2.find((o) => o.id === drawer.id).t > 0.9, `t ${objs2.find((o) => o.id === drawer.id).t.toFixed(2)}`);
  await pg.screenshot({ path: `${out}/bench-mobile-2-drawer-open.png` });
  const cl = await pg.evaluate(() => window.__tunnelRats.benchClient(0, 0));
  const cr = await at(pg, (await benchInfo(pg)).w - 9, 8);
  await pg.touchscreen.tap(cr.x, cr.y);
  await wait(pg, 300);
  void cl;
  check('mobile: the X button closes the view', !(await benchInfo(pg)));
  await pg.close();
}

await b.close();
server.close();
console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
