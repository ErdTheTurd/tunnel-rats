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
  await page.goto(url, { waitUntil: 'networkidle' });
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
    e.x = 20.5;
    e.y = 5.5;
    e.facing = Math.PI;
    e.state = 'patrol';
    e.stateT = 99;
    s.player.x = 17.5;
    s.player.y = 5.5;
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
  await ev(() => window.__tunnelRats.pose(13.5, 8.6, -Math.PI / 2));
  await ev(() => {
    const s = window.__tunnelRats.sim();
    s.player.flashlightOn = true;
    s.player.pitch = 0;
  });
  await page.waitForTimeout(250);
  await shot('hatch-closed');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(420);
  await shot('hatch-opening');
  const open1 = await ev(() => window.__tunnelRats.sim().map.doors.find((d) => d.kind === 'hatch').open);
  check(`${tag}: hatch animates (partly open)`, open1 > 0.1 && open1 < 0.98, open1);
  await page.waitForTimeout(1200);
  await shot('hatch-open');

  // --- trapdoor ---
  await ev(() => window.__tunnelRats.pose(10.5, 20.5, -Math.PI / 2));
  await page.waitForTimeout(300);
  await ev(() => {
    window.__tunnelRats.sim().player.pitch = 0.0;
  });
  const revealed = await ev(() => window.__tunnelRats.sim().map.doors.find((d) => d.kind === 'floor').revealed);
  check(`${tag}: trapdoor revealed by approaching`, revealed === true, revealed);
  await ev(() => {
    const s = window.__tunnelRats.sim();
    s.player.angle = Math.PI / 2 * -1 + 0.0;
    s.player.y = 21.0;
  });
  await page.waitForTimeout(200);
  await ev(() => window.__tunnelRats.pose(10.5, 20.5, -Math.PI / 2));
  await page.waitForTimeout(100);
  await page.keyboard.press('KeyE');
  const look = () => ev(() => { window.__tunnelRats.sim().player.pitch = -0.3; });
  await page.waitForTimeout(450);
  await look();
  await shot('trapdoor-opening');
  await page.waitForTimeout(1500);
  await look();
  await shot('trapdoor-open');
  await ev(() => window.__tunnelRats.pose(10.5, 19.5, -Math.PI / 2));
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
    const t = s.map.traps[0];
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
    (p) => p.touchscreen.tap(195, 300),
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
