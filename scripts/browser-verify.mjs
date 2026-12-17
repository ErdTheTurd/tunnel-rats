/**
 * Desktop 1280x800 + mobile 390x844 smoke test with screenshots.
 * Screenshots go to /opt/cursor/artifacts (not committed).
 */
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'preview');
const outDir = '/opt/cursor/artifacts';
mkdirSync(outDir, { recursive: true });

const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.map': 'application/json',
};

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
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

const check = (name, ok, info) => {
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info));
  if (!ok) process.exitCode = 1;
};

const CURSOR = `
  const dot = document.createElement('div');
  dot.style.cssText = 'position:fixed;width:14px;height:14px;border:2px solid #fff;border-radius:50%;background:rgba(255,80,40,.6);pointer-events:none;z-index:99999;left:-50px;top:-50px;margin:-9px 0 0 -9px';
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(dot));
  window.__cur = (x, y) => { dot.style.left = x + 'px'; dot.style.top = y + 'px'; };
`;

async function desktop(browser, url, videoDir) {
  const viewport = { width: 1280, height: 800 };
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    ...(videoDir ? { recordVideo: { dir: videoDir, size: viewport } } : {}),
  });
  if (videoDir) await context.addInitScript(CURSOR);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const move = async (x, y, steps = 1) => {
    await page.mouse.move(x, y, { steps });
    await page.evaluate(([a, b]) => window.__cur?.(a, b), [x, y]);
  };

  await page.goto(url + '?notut', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const size = await page.evaluate(() => window.__tunnelRats.getRenderSize());
  check('desktop internal res is 320x200 at 4x', size.w === 320 && size.h === 200 && size.scale === 4, size);
  await move(640, 400, 6);
  await page.screenshot({ path: join(outDir, 'title-desktop-1280x800.png') });

  await page.mouse.click(640, 400);
  await page.waitForTimeout(500);
  check('click starts mission (into the briefing)', (await page.evaluate(() => window.__tunnelRats.getMode())) === 'briefing');
  await page.evaluate(() => window.__tunnelRats.start());
  const locked = await page.evaluate(() => window.__tunnelRats.isLocked());
  console.log('pointer lock held:', locked);

  // Mouse look: yaw + clamped pitch.
  const p0 = await page.evaluate(() => window.__tunnelRats.getPlayer());
  for (let i = 0; i < 10; i++) await move(640 + (i + 1) * 12, 400 - (i + 1) * 6, 1);
  await page.waitForTimeout(200);
  const p1 = await page.evaluate(() => window.__tunnelRats.getPlayer());
  check('mouse right turns view right', p1.angle - p0.angle > 0.1, { p0, p1 });
  check('mouse up looks up', p1.pitch > 0.02, p1);
  for (let i = 0; i < 40; i++) await move(640 + 130 + i, 340 - (i + 1) * 20, 1);
  await page.waitForTimeout(200);
  const p2 = await page.evaluate(() => window.__tunnelRats.getPlayer());
  check('pitch stays inside +/-0.38', Math.abs(p2.pitch) <= 0.38 + 1e-6, p2);
  await move(640, 400, 1);
  for (let i = 0; i < 12; i++) await move(640, 400 + (i + 1) * 20, 1);
  await page.waitForTimeout(150);
  // Level the view for the gameplay shot.
  for (let i = 0; i < 8; i++) await move(640, 400 - (i + 1) * 8, 1);

  // Keyboard turn still works.
  const a0 = (await page.evaluate(() => window.__tunnelRats.getPlayer())).angle;
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowLeft');
  const a1 = (await page.evaluate(() => window.__tunnelRats.getPlayer())).angle;
  check('arrow left turns left', a1 < a0 - 0.2, { a0, a1 });

  // Crawl down the shaft, flashlight on, hands visible.
  await page.evaluate(() => window.__tunnelRats.pose(4.5, 2.5, Math.PI / 2));
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1300);
  await page.screenshot({ path: join(outDir, 'gameplay-crawl-desktop-1280x800.png') });
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(outDir, 'gameplay-crawl-2-desktop-1280x800.png') });
  await page.keyboard.up('KeyW');
  const moved = await page.evaluate(() => window.__tunnelRats.getPlayer());
  check('W crawls forward slowly', moved.y > 2.2 && moved.y < 4.5, moved);

  await page.evaluate(() => window.__tunnelRats.poseNearTrap());
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(outDir, 'gameplay-tripwire-desktop-1280x800.png') });
  await page.evaluate(() => window.__tunnelRats.pose(18.5, 13.5, 0));
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(outDir, 'gameplay-chamber-desktop-1280x800.png') });
  await page.evaluate(() => window.__tunnelRats.pose(24.5, 13.5, Math.PI));
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(outDir, 'gameplay-nook-desktop-1280x800.png') });

  const vid = page.video();
  await context.close();
  const videoPath = vid ? await vid.path() : null;
  return { errors, videoPath };
}

async function lockScenarios(browser, url) {
  // 1) Normal: one click starts and locks; hover (no button) turns the view; Esc then click relocks.
  let context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  let page = await context.newPage();
  await page.goto(url + '?notut', { waitUntil: 'networkidle' });
  await page.mouse.click(640, 400);
  await page.waitForTimeout(400);
  check('one click starts and locks', (await page.evaluate(() => window.__tunnelRats.isLocked())) === true);
  await page.evaluate(() => window.__tunnelRats.start());
  let a0 = (await page.evaluate(() => window.__tunnelRats.getPlayer())).angle;
  for (let i = 1; i <= 10; i++) await page.mouse.move(640 + i * 10, 400);
  await page.waitForTimeout(200);
  let a1 = (await page.evaluate(() => window.__tunnelRats.getPlayer())).angle;
  check('locked: moving mouse with no button turns view', a1 - a0 > 0.1, { a0, a1 });
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(1300);
  check('lock lost after release', (await page.evaluate(() => window.__tunnelRats.isLocked())) === false);
  await page.screenshot({ path: join(outDir, 'lock-lost-click-to-look.png') });
  await page.mouse.click(640, 400);
  await page.waitForTimeout(400);
  check('next click relocks', (await page.evaluate(() => window.__tunnelRats.isLocked())) === true);
  await context.close();

  // 2) Pointer lock unavailable (as in a sandboxed iframe): plain hover turns the view.
  context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(() => {
    HTMLCanvasElement.prototype.requestPointerLock = function () {
      setTimeout(() => document.dispatchEvent(new Event('pointerlockerror')), 0);
    };
  });
  page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url + '?notut', { waitUntil: 'networkidle' });
  await page.mouse.click(640, 400);
  await page.waitForTimeout(400);
  check('fallback: click still starts (into the briefing)', (await page.evaluate(() => window.__tunnelRats.getMode())) === 'briefing');
  await page.evaluate(() => window.__tunnelRats.start());
  a0 = (await page.evaluate(() => window.__tunnelRats.getPlayer())).angle;
  for (let i = 1; i <= 10; i++) await page.mouse.move(640 + i * 10, 400);
  await page.waitForTimeout(200);
  a1 = (await page.evaluate(() => window.__tunnelRats.getPlayer())).angle;
  check('fallback: hover with no button turns view', a1 - a0 > 0.1 && (await page.evaluate(() => window.__tunnelRats.isLocked())) === false, { a0, a1 });
  check('fallback: no page errors', errors.length === 0, errors);
  await context.close();
}

async function mobile(browser, url) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url + '?notut', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const size = await page.evaluate(() => window.__tunnelRats.getRenderSize());
  // 390x3 = 1170 device px; the buffer must cover the screen with whole-pixel scaling.
  check('mobile buffer covers screen at integer scale', size.w * size.scale >= 1170 && size.h * size.scale >= 2532 && size.w * size.scale - 1170 < size.scale, size);
  await page.screenshot({ path: join(outDir, 'title-mobile-390x844.png') });

  const cdp = await context.newCDPSession(page);
  const touch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await touch('touchStart', 195, 560);
  await touch('touchEnd');
  await page.waitForTimeout(500);
  check('tap starts mission (into the briefing)', (await page.evaluate(() => window.__tunnelRats.getMode())) === 'briefing');
  await page.evaluate(() => window.__tunnelRats.start());

  const p0 = await page.evaluate(() => window.__tunnelRats.getPlayer());
  await touch('touchStart', 150, 300);
  for (let i = 1; i <= 10; i++) await touch('touchMove', 150 + i * 10, 300 - i * 6);
  await touch('touchEnd');
  await page.waitForTimeout(200);
  const p1 = await page.evaluate(() => window.__tunnelRats.getPlayer());
  check('touch drag turns view', p1.angle - p0.angle > 0.2, { p0, p1 });
  check('touch drag up looks up', p1.pitch > 0.05, p1);

  await page.evaluate(() => window.__tunnelRats.pose(4.5, 2.5, Math.PI / 2));
  await page.waitForTimeout(300);
  // Hold the left stick forward.
  await touch('touchStart', 80, 640);
  await touch('touchMove', 80, 600);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(outDir, 'gameplay-mobile-390x844.png') });
  await touch('touchEnd');
  await page.evaluate(() => window.__tunnelRats.poseNearTrap());
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(outDir, 'gameplay-tripwire-mobile-390x844.png') });
  await context.close();
  return { errors };
}

const videoDir = process.env.VIDEO_DIR || null;
const { server, url } = await serve(root);
const browser = await chromium.launch({ headless: true });

try {
  const d = await desktop(browser, url, videoDir);
  await lockScenarios(browser, url);
  const m = await mobile(browser, url);
  const bad = [...d.errors, ...m.errors];
  check('no console errors', bad.length === 0, bad);
  if (d.videoPath) console.log('video:', d.videoPath);
  console.log('screenshots in', outDir);
} finally {
  await browser.close();
  server.close();
}
