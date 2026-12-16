/**
 * Doors in a real browser: walk up to hatches, a trapdoor and a ceiling hatch on both levels, read the prompt,
 * and open them with a real E key press. Also springs a trap room and works its way out.
 * Screenshots go to /opt/cursor/artifacts (not committed).
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'preview');
const outDir = process.env.OUT_DIR || '/opt/cursor/artifacts';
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
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url + '?notut', { waitUntil: 'networkidle' });
const ev = (fn, arg) => page.evaluate(fn, arg);
const shot = (name) => page.screenshot({ path: join(outDir, `${name}.png`) });

await ev(() => window.__tunnelRats.mission('radio_codebook', 11));
await ev(() => {
  const s = window.__tunnelRats.sim();
  for (const l of s.levels) {
    l.enemies = [];
    for (const t of l.traps) t.armed = false;
  }
  s.player.health = 1;
});
await page.waitForTimeout(300);

/** Stand a few cells back from a door on an open straight line, facing it. */
async function standBack(level, doorIndex) {
  return ev(
    ({ level, doorIndex }) => {
      const s = window.__tunnelRats.sim();
      s.map = s.levels[level];
      const d = s.map.doors[doorIndex];
      const m = s.map;
      const floor = (x, y) => m.cells[Math.floor(y) * m.width + Math.floor(x)] !== 'wall';
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        let ok = true;
        for (let k = 1; k <= 2; k += 0.5) if (!floor(d.x + 0.5 + dx * k, d.y + 0.5 + dy * k)) ok = false;
        if (!ok) continue;
        const dist = d.kind === 'hatch' ? 2.2 : 1.9;
        const blocked = m.props.some((p) => p.solidR > 0 && [0.5, 1, 1.5, 2, 2.5].some((k) => Math.hypot(p.x - (d.x + 0.5 + dx * k), p.y - (d.y + 0.5 + dy * k)) < p.solidR + 0.5));
        if (blocked) continue;
        if (!floor(d.x + 0.5 + dx * dist, d.y + 0.5 + dy * dist)) continue;
        window.__tunnelRats.pose(d.x + 0.5 + dx * dist, d.y + 0.5 + dy * dist, Math.atan2(-dy, -dx));
        s.player.pitch = 0;
        s.player.flashlightOn = true;
        s.player.stance = 2;
        return { x: d.x, y: d.y, kind: d.kind, dx, dy };
      }
      return null;
    },
    { level, doorIndex },
  );
}

/** Hold W until a prompt shows (or give up). */
async function walkUntilPrompt(want) {
  await page.keyboard.down('KeyW');
  let prompt = null;
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(60);
    prompt = await ev(() => window.__tunnelRats.prompt());
    if (prompt && (!want || want.test(prompt))) break;
  }
  await page.keyboard.up('KeyW');
  return prompt;
}

const state = () => ev(() => {
  const s = window.__tunnelRats.sim();
  return { level: s.map.level, doors: s.map.doors.map((d) => ({ id: d.id, kind: d.kind, wantOpen: d.wantOpen, open: d.open, locked: d.locked, slam: !!d.slam })) };
});

let shotTaken = false;
for (const level of [0, 1]) {
  const doors = await ev((level) => window.__tunnelRats.sim().levels[level].doors.map((d) => ({ id: d.id, kind: d.kind, locked: d.locked, slam: !!d.slam })), level);
  const hatches = doors.filter((d) => d.kind === 'hatch' && !d.slam).slice(0, 4);
  check(`level ${level}: found hatches to try`, hatches.length >= 2, doors);
  for (const h of hatches) {
    const tag = `level ${level} hatch #${h.id}${h.locked ? ' (barred)' : ''}`;
    const at = await standBack(level, h.id);
    check(`${tag}: a straight approach exists`, !!at, at);
    if (!at) continue;
    await ev((barred) => {
      window.__tunnelRats.sim().player.hasBar = false;
    }, h.locked);
    await page.waitForTimeout(150);
    const before = await ev(() => window.__tunnelRats.prompt());
    check(`${tag}: no prompt from a distance`, before === null, before);
    const prompt = await walkUntilPrompt(/DOOR|LOCKED|PRY/);
    check(`${tag}: prompt appears when facing it`, /OPEN DOOR|LOCKED|PRY/.test(prompt ?? ''), prompt);
    if (h.locked) {
      check(`${tag}: says what it needs`, /NEED PRYING BAR/.test(prompt ?? ''), prompt);
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(250);
      const msg = await ev(() => window.__tunnelRats.sim().message);
      check(`${tag}: E explains the lock`, /PRYING BAR/.test(msg ?? ''), msg);
      await ev(() => {
        window.__tunnelRats.sim().player.hasBar = true;
      });
      await page.waitForTimeout(150);
      const p2 = await ev(() => window.__tunnelRats.prompt());
      check(`${tag}: with a bar it offers to pry`, p2 === 'PRY DOOR OPEN', p2);
    }
    if (!shotTaken && !h.locked) await shot('door-prompt');
    await page.keyboard.press('KeyE');
    if (!shotTaken && !h.locked) {
      await page.waitForTimeout(260);
      await shot('door-opening');
      shotTaken = true;
    }
    await page.waitForTimeout(1400);
    const st = await state();
    const d = st.doors.find((x) => x.id === h.id);
    check(`${tag}: E opened it`, d.wantOpen && d.open > 0.95, d);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(2600);
    await page.keyboard.up('KeyW');
    const past = await ev(({ h, at }) => {
      const s = window.__tunnelRats.sim();
      const door = s.map.doors.find((q) => q.id === h.id);
      return -((s.player.x - door.x - 0.5) * at.dx + (s.player.y - door.y - 0.5) * at.dy);
    }, { h, at });
    check(`${tag}: walked through to the far side`, past > 0.3, past);
  }
}

// a trapdoor down and the ceiling hatch back up
{
  const at = await standBack(0, await ev(() => window.__tunnelRats.sim().levels[0].doors.findIndex((d) => d.kind === 'floor' && d.x === 4)));
  check('trapdoor: approachable', !!at, at);
  const p = await walkUntilPrompt(/TRAPDOOR/);
  check('trapdoor: prompt reads OPEN TRAPDOOR', p === 'OPEN TRAPDOOR', p);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(1500);
  await page.keyboard.down('KeyW');
  const climb = await (async () => {
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(50);
      const q = await ev(() => window.__tunnelRats.prompt());
      if (q === 'CLIMB DOWN') return q;
    }
    return null;
  })();
  await page.keyboard.up('KeyW');
  check('trapdoor: prompt reads CLIMB DOWN once open', climb === 'CLIMB DOWN', climb);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(500);
  const lvl = (await state()).level;
  check('trapdoor: E takes you down a level', lvl === 1, lvl);
  const hatchUp = await ev(() => {
    const s = window.__tunnelRats.sim();
    return s.map.doors.find((d) => d.kind === 'ceiling' && d.revealed && Math.hypot(s.player.x - d.x - 0.5, s.player.y - d.y - 0.5) < 0.9) ? true : false;
  });
  await page.waitForTimeout(300);
  const up = await ev(() => window.__tunnelRats.prompt());
  check('ceiling hatch below: prompt reads CLIMB UP', hatchUp && up === 'CLIMB UP', up);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(500);
  check('ceiling hatch: E climbs back up', (await state()).level === 0);
}

// trap rooms: walk onto the plate, hear and see the slam, then get out the way that room allows
async function trapRoom(siteIndex, kind, shots) {
  await ev(
    ({ siteIndex, kind }) => {
      window.__tunnelRats.mission('radio_codebook', 11);
      const s = window.__tunnelRats.sim();
      for (const l of s.levels) {
        l.enemies = [];
        l.trapRooms = [];
        for (const t of l.traps) t.armed = false;
      }
      window.__tunnelRats.rig(siteIndex, kind);
      const m = s.levels[window.__tunnelRats.rigged().level];
      const tr = m.trapRooms[0];
      const d = m.doors[tr.door];
      s.map = m;
      const len = Math.hypot(tr.plate.x - d.x, tr.plate.y - d.y);
      const ux = (tr.plate.x - d.x) / len;
      const uy = (tr.plate.y - d.y) / len;
      window.__tunnelRats.pose(d.x + 0.5 - ux * 0.9, d.y + 0.5 - uy * 0.9, Math.atan2(uy, ux));
      s.player.pitch = 0;
      s.player.flashlightOn = true;
      s.player.health = 1;
      s.player.stance = 2;
    },
    { siteIndex, kind },
  );
  await page.waitForTimeout(300);
  const tag = `trap room ${kind}`;
  check(`${tag}: door stands open before the plate`, (await ev(() => window.__tunnelRats.sim().map.doors.at(-1).open)) === 1);
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 250; i++) {
    await page.waitForTimeout(40);
    if ((await ev(() => window.__tunnelRats.sim().map.trapRooms[0].state)) === 'sprung') break;
  }
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(250);
  const sprung = await ev(() => {
    const s = window.__tunnelRats.sim();
    const tr = s.map.trapRooms[0];
    return { state: tr.state, open: s.map.doors[tr.door].open, msg: s.message };
  });
  check(`${tag}: plate springs the trap and the door comes down`, sprung.state === 'sprung' && sprung.open < 0.05 && /TRAP/.test(sprung.msg ?? ''), sprung);
  // turn to face the jammed door
  await ev(() => {
    const s = window.__tunnelRats.sim();
    const tr = s.map.trapRooms[0];
    const d = s.map.doors[tr.door];
    const len = Math.hypot(tr.plate.x - d.x, tr.plate.y - d.y);
    const ux = (tr.plate.x - d.x) / len;
    const uy = (tr.plate.y - d.y) / len;
    s.player.x = d.x + 0.5 + ux * 1.3;
    s.player.y = d.y + 0.5 + uy * 1.3;
    s.player.angle = Math.atan2(-uy, -ux);
  });
  await page.waitForTimeout(400);
  if (shots) await shot(shots[0]);
  const prompt = await ev(() => window.__tunnelRats.prompt());
  console.log(`INFO ${tag}: prompt "${prompt}"`);
  if (kind === 'grate_gap') {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(300);
    check(`${tag}: E on the grate says it is solid`, /SOLID IRON/.test((await ev(() => window.__tunnelRats.sim().message)) ?? ''));
    await ev(() => {
      const s = window.__tunnelRats.sim();
      const tr = s.map.trapRooms[0];
      s.player.x = tr.plate.x + 0.5;
      s.player.y = tr.plate.y + 0.5;
    });
    for (let i = 0; i < 160; i++) {
      await ev(() => {
        const s = window.__tunnelRats.sim();
        const tr = s.map.trapRooms[0];
        const g = tr.gap[0];
        s.player.angle = Math.atan2(g.y + 0.5 - s.player.y, g.x + 0.5 - s.player.x);
      });
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(40);
      await page.keyboard.up('KeyW');
      if (await ev(() => window.__tunnelRats.sim().map.trapRooms[0].gapOpen)) break;
    }
    check(`${tag}: the light finds the crawl gap`, await ev(() => window.__tunnelRats.sim().map.trapRooms[0].gapOpen));
    if (shots) await shot(shots[1]);
  } else {
    for (let n = 0; n < 40; n++) {
      if ((await ev(() => window.__tunnelRats.sim().map.trapRooms[0].state)) === 'free') break;
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(kind === 'slam_dig' ? 520 : 180);
      if (shots && n === 4) await shot(shots[1]);
    }
    const out = await ev(() => {
      const s = window.__tunnelRats.sim();
      return { state: s.map.trapRooms[0].state, health: s.player.health, mode: s.mode };
    });
    check(`${tag}: E works it free in time`, out.state === 'free' && out.mode === 'playing', out);
    await page.waitForTimeout(1200);
  }
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(100);
  await page.keyboard.up('KeyS');
  const way = await ev(() => {
    const s = window.__tunnelRats.sim();
    const tr = s.map.trapRooms[0];
    const d = s.map.doors[tr.door];
    return { door: d.open, gap: tr.gapOpen, mode: s.mode };
  });
  check(`${tag}: a way out is open`, way.mode === 'playing' && (way.door > 0.95 || way.gap), way);
}

await trapRoom(0, 'slam_dig', ['trap-slam-jammed', 'trap-slam-digging']);
await trapRoom(1, 'gas_pry', ['trap-gas-grate', 'trap-gas-prying']);
await trapRoom(1, 'grate_gap', ['trap-grate-dropped', 'trap-grate-gap-found']);

check('no page errors', errors.length === 0, errors);
await browser.close();
server.close();
