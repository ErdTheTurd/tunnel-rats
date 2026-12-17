/**
 * Gameplay-pass verification in a real browser at 1280x800 and 390x844:
 * enemy in the beam, hatch + trapdoor opening, the trap going off, game over + retry.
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

async function scenes(browser, url, tag, ctxOpts, tap, videoDir) {
  const context = await browser.newContext({
    ...ctxOpts,
    ...(videoDir ? { recordVideo: { dir: videoDir, size: ctxOpts.viewport } } : {}),
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url + '?notut', { waitUntil: 'networkidle' });
  await tap(page);
  await page.waitForTimeout(400);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = (name) => page.screenshot({ path: join(outDir, `${name}-${tag}.png`) });
  check(`${tag}: start opens the briefing`, (await ev(() => window.__tunnelRats.getMode())) === 'briefing');
  await ev(() => window.__tunnelRats.start());
  check(`${tag}: mission started`, (await ev(() => window.__tunnelRats.getMode())) === 'playing');

  // --- enemy caught in the flashlight beam ---
  await ev(() => {
    const s = window.__tunnelRats.sim();
    s.map = s.levels[0];
    const e = s.map.enemies[0];
    for (const o of s.levels.flatMap((l) => l.enemies)) if (o !== e) o.state = 'dead';
    const m = s.map;
    const fl = (x, y) => m.cells[y * m.width + x] === 'floor';
    let sp = null;
    for (let y = 2; y < m.height - 2 && !sp; y++) for (let x = 2; x < m.width - 6 && !sp; x++) if ([0, 1, 2, 3, 4].every((d) => fl(x + d, y) && fl(x + d, y - 1))) sp = [x, y];
    e.x = sp[0] + 4.5;
    e.y = sp[1] + 0.5;
    e.facing = Math.PI;
    e.state = 'patrol';
    e.stateT = 99;
    s.player.x = sp[0] + 1.5;
    s.player.y = sp[1] + 0.5;
    s.player.angle = 0;
    s.player.pitch = 0;
    s.player.flashlightOn = true;
  });
  await page.waitForTimeout(220);
  await shot('enemy-in-beam');
  const st = await ev(() => window.__tunnelRats.sim().map.enemies[0].state);
  check(`${tag}: enemy sees the lit player and reacts`, st === 'chase', st);
  // stand off, go dark: enemy loses interest
  await ev(() => {
    const s = window.__tunnelRats.sim();
    s.map.enemies[0].state = 'dead';
  });

  // --- hatch opening ---
  await ev(() => {
    const s = window.__tunnelRats.sim();
    s.map = s.levels[0];
    const d = s.map.doors.find((q) => q.kind === 'hatch' && !q.locked);
    window.__hatchId = d.id;
    const open = (x, y) => s.map.cells[Math.floor(y) * s.map.width + Math.floor(x)] !== 'wall';
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const x = d.x + 0.5 + dx * 0.9, y = d.y + 0.5 + dy * 0.9;
      if (!open(x, y)) continue;
      window.__tunnelRats.pose(x, y, Math.atan2(-dy, -dx));
      break;
    }
  });
  await ev(() => {
    const s = window.__tunnelRats.sim();
    s.player.flashlightOn = true;
    s.player.pitch = 0;
  });
  await page.waitForTimeout(250);
  await shot('hatch-closed');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(450);
  const hid = await ev(() => window.__tunnelRats.sim().map.doors.find((d) => d.id === window.__hatchId));
  if (hid.open === 0 && !hid.wantOpen) await page.keyboard.press('KeyE');
  await page.waitForTimeout(300);
  await shot('hatch-opening');
  const open1 = await ev(() => window.__tunnelRats.sim().map.doors.find((d) => d.id === window.__hatchId).open);
  check(`${tag}: hatch animates (partly open)`, open1 > 0.1 && open1 < 0.98, open1);
  await page.waitForTimeout(1200);
  await shot('hatch-open');

  // --- trapdoor ---
  await ev(() => {
    const s = window.__tunnelRats.sim();
    s.map = s.levels[0];
    const d = s.map.doors.find((q) => q.kind === 'floor' && !q.locked);
    window.__tunnelRats.__floor = [d.x + 0.5, d.y + 0.5];
    const open = (x, y) => s.map.cells[Math.floor(y) * s.map.width + Math.floor(x)] !== 'wall';
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const x = d.x + 0.5 + dx * 1.1, y = d.y + 0.5 + dy * 1.1;
      if (!open(x, y)) continue;
      window.__tunnelRats.pose(x, y, Math.atan2(-dy, -dx));
      window.__tunnelRats.__ang = Math.atan2(-dy, -dx);
      break;
    }
  });
  await page.waitForTimeout(300);
  await ev(() => {
    window.__tunnelRats.sim().player.pitch = 0.0;
  });
  const revealed = await ev(() => window.__tunnelRats.sim().map.doors.find((d) => d.kind === 'floor').revealed);
  check(`${tag}: trapdoor revealed by approaching`, revealed === true, revealed);
  await ev(() => {
    const s = window.__tunnelRats.sim();
  });
  await page.waitForTimeout(200);
  await page.waitForTimeout(100);
  await page.keyboard.press('KeyE');
  const look = () => ev(() => { window.__tunnelRats.sim().player.pitch = -0.3; });
  await page.waitForTimeout(450);
  await look();
  await shot('trapdoor-opening');
  await page.waitForTimeout(1500);
  await look();
  await shot('trapdoor-open');
  await ev(() => { const f = window.__tunnelRats.__floor; const a = window.__tunnelRats.__ang; window.__tunnelRats.pose(f[0] - Math.cos(a) * 0.15, f[1] - Math.sin(a) * 0.15, a); });
  await page.waitForTimeout(100);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(300);
  const lvl = await ev(() => window.__tunnelRats.sim().map.level);
  check(`${tag}: E at the open trapdoor drops to level 1`, lvl === 1, lvl);
  await page.waitForTimeout(1200);
  await shot('level-below');

  // --- trap goes off ---
  await ev(() => {
    const s = window.__tunnelRats.sim();
    s.map = s.levels[0];
    const t = s.map.traps.find((x) => x.kind === 'tripwire' && x.axis === 'x') || s.map.traps[0];
    s.player.x = t.x;
    s.player.y = t.y - 0.9;
    s.player.angle = Math.PI / 2;
    s.player.pitch = 0;
    s.player.flashlightOn = true;
    s.player.health = 1;
  });
  await page.waitForTimeout(150);
  await shot('trap-before');
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => window.__tunnelRats.sim().flash > 0.2 || window.__tunnelRats.getMode() === 'dead', null, { timeout: 4000 });
  await page.keyboard.up('KeyW');
  await shot('trap-going-off');
  await page.waitForTimeout(500);
  await shot('trap-dust-aftermath');
  const dead = await ev(() => window.__tunnelRats.getMode());
  check(`${tag}: walking through the wire kills`, dead === 'dead', dead);
  await page.waitForTimeout(2600);
  await shot('game-over');
  await tap(page);
  await page.waitForTimeout(400);
  const again = await ev(() => ({ mode: window.__tunnelRats.getMode(), hp: window.__tunnelRats.sim().player.health }));
  check(`${tag}: game over returns to the title`, again.mode === 'title', again);
  const reduced = await ev(() => window.__tunnelRats.sim().reducedMotion);
  check(`${tag}: reduced-motion flag read from the OS`, reduced === (ctxOpts.reducedMotion === 'reduce'), reduced);
  check(`${tag}: no console errors`, errors.length === 0, errors);
  const vid = page.video();
  await context.close();
  return vid ? await vid.path() : null;
}

const { server, url } = await serve(root);
const browser = await chromium.launch({ headless: true });
try {
  const v = await scenes(
    browser,
    url,
    'desktop-1280x800',
    { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
    (p) => p.mouse.click(640, 400),
    process.env.VIDEO_DIR || null,
  );
  if (v) console.log('video:', v);
  await scenes(
    browser,
    url,
    'mobile-390x844',
    { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
    (p) => p.touchscreen.tap(195, 560),
    null,
  );
  await scenes(
    browser,
    url,
    'reduced-motion-desktop',
    { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, reducedMotion: 'reduce' },
    (p) => p.mouse.click(640, 400),
    null,
  );
} finally {
  await browser.close();
  server.close();
}
