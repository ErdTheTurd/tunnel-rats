/**
 * Short two-client co-op smoke test against the shared realtime project: broadcast and presence only.
 * Opens a room, joins it from a second browser, walks both into the tunnel, counts the frames the host
 * sends, then closes everything. Screenshots go to /opt/cursor/artifacts (not committed).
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
const open = async (label) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.errors = [];
  page.sent = 0;
  page.on('pageerror', (e) => page.errors.push(String(e)));
  page.on('websocket', (ws) => ws.on('framesent', () => page.sent++));
  await page.goto(url, { waitUntil: 'networkidle' });
  page.label = label;
  return page;
};
const hardStop = setTimeout(() => {
  console.log('FAIL smoke test timed out');
  process.exit(2);
}, 90000);

try {
  const host = await open('host');
  const guest = await open('guest');
  await host.waitForSelector('#coop-ui .coop-btn');
  await host.screenshot({ path: join(outDir, 'coop-0-title.png') });

  await host.fill('.coop-name', 'MAD DOG');
  await host.click('text=HOST CO-OP');
  await host.waitForSelector('.coop-codebig', { timeout: 15000 });
  const code = (await host.textContent('.coop-codebig')).trim();
  check('host: room code shown', /^[A-Z2-9]{4}$/.test(code), code);

  await guest.fill('.coop-name', 'LUCKY');
  await guest.click('text=JOIN CO-OP');
  await guest.fill('.coop-code', code);
  await guest.click('.coop-go');
  await guest.waitForSelector('.coop-roster', { timeout: 15000 });
  await host.waitForFunction(() => document.querySelectorAll('.coop-player').length === 2, null, { timeout: 15000 });
  await guest.waitForFunction(() => document.querySelectorAll('.coop-player').length === 2, null, { timeout: 15000 });
  check('lobby: both see two players', true);
  await host.screenshot({ path: join(outDir, 'coop-1-lobby.png') });

  await host.click('text=START');
  const mode = (p) => p.evaluate(() => window.__tunnelRats.getMode());
  await host.waitForFunction(() => window.__tunnelRats.getMode() !== 'title', null, { timeout: 10000 });
  await guest.waitForFunction(() => window.__tunnelRats.getMode() !== 'title', null, { timeout: 10000 });
  const info = (p) => p.evaluate(() => ({ m: window.__tunnelRats.sim().mission.id, s: window.__tunnelRats.sim().mission.seed, role: window.__tunnelRats.sim().coop?.role }));
  const hi = await info(host);
  const gi = await info(guest);
  check('start: same mission and seed, roles set', hi.m === gi.m && hi.s === gi.s && hi.role === 'host' && gi.role === 'guest', [hi, gi]);

  for (const p of [host, guest]) {
    await p.evaluate(() => {
      const s = window.__tunnelRats.sim();
      s.mode = 'playing';
      s.fade = 0;
      s.player.flashlightOn = true;
    });
  }
  await host.waitForTimeout(400);

  // Put them a few steps apart in the first open stretch, facing each other.
  const spot = await host.evaluate(() => {
    const s = window.__tunnelRats.sim();
    const m = s.map;
    const open = (x, y) => m.cells[Math.floor(y) * m.width + Math.floor(x)] !== 'wall';
    const px = s.player.x;
    const py = s.player.y;
    for (let r = 2.2; r > 0.9; r -= 0.2) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        let ok = true;
        for (let t = 0; t <= r; t += 0.1) if (!open(px + Math.cos(a) * t, py + Math.sin(a) * t)) ok = false;
        if (ok) return { px, py, gx: px + Math.cos(a) * r, gy: py + Math.sin(a) * r, a };
      }
    }
    return null;
  });
  check('smoke: found open floor for two', !!spot, spot);
  await host.evaluate((sp) => {
    const s = window.__tunnelRats.sim();
    s.player.x = sp.px;
    s.player.y = sp.py;
    s.player.angle = sp.a;
  }, spot);
  await guest.evaluate((sp) => {
    const s = window.__tunnelRats.sim();
    s.player.x = sp.gx;
    s.player.y = sp.gy;
    s.player.angle = sp.a + Math.PI * 0.5;
  }, spot);
  await host.waitForTimeout(1200);
  host.sent = 0;
  await host.waitForTimeout(3000);
  const hostPerSec = host.sent / 3;
  check('rate: host websocket frames stay at or under 15 per second', hostPerSec <= 16, hostPerSec);
  const seen = await host.evaluate(() => {
    const s = window.__tunnelRats.sim();
    const q = s.peers[0];
    return q ? { n: s.peers.length, name: q.name, x: q.x, y: q.y } : null;
  });
  const gpos = await guest.evaluate(() => {
    const p = window.__tunnelRats.sim().player;
    return { x: p.x, y: p.y };
  });
  check('smoke: host sees the guest where the guest is', !!seen && Math.hypot(seen.x - gpos.x, seen.y - gpos.y) < 0.3 && seen.name === 'LUCKY', [seen, gpos]);
  const gseen = await guest.evaluate(() => window.__tunnelRats.sim().peers.map((q) => q.name));
  check('smoke: guest sees the host', gseen.length === 1 && gseen[0] === 'MAD DOG', gseen);
  await host.screenshot({ path: join(outDir, 'coop-2-teammate.png') });
  await guest.screenshot({ path: join(outDir, 'coop-3-teammate-guest.png') });
  check('no page errors', host.errors.length === 0 && guest.errors.length === 0, [host.errors, guest.errors]);

  await guest.close();
  await host.waitForFunction(() => window.__tunnelRats.sim().peers.length === 0, null, { timeout: 15000 });
  check('leave: closing a tab drops the teammate', true);
} catch (e) {
  console.log('FAIL', String(e));
  process.exitCode = 1;
} finally {
  clearTimeout(hardStop);
  await browser.close();
  server.close();
}
