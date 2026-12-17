/**
 * Two-client co-op check through the whole real flow, against a production build (or the live site):
 * host a room, join by code, start the mission, wait out every timer, crawl with the keys, then
 * assert each player can SEE the other's sprite on screen and that positions follow both ways.
 *
 *   npm run verify:coop                       builds dist/ and serves it under /tunnel-rats/
 *   COOP_URL=https://erdtheturd.github.io/tunnel-rats/ node scripts/browser-coop.mjs   the deployed site
 *
 * Broadcast and presence only, on tunnelrats: channels. Screenshots go to /opt/cursor/artifacts.
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = '/opt/cursor/artifacts';
mkdirSync(outDir, { recursive: true });
const dist = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.map': 'application/json' };
let server = null;
let url = process.env.COOP_URL;
if (!url) {
  server = createServer((req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/tunnel-rats/, '') || '/';
    const file = normalize(join(dist, path === '/' ? '/index.html' : path));
    if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end('missing');
      return;
    }
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/tunnel-rats/`;
}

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
  console.log('FAIL co-op check timed out');
  process.exit(2);
}, 120000);

const state = (p) =>
  p.evaluate(() => {
    const s = window.__tunnelRats.sim();
    return {
      mode: s.mode,
      role: s.coop?.role ?? null,
      me: { x: s.player.x, y: s.player.y },
      peers: s.peers.map((q) => ({ id: q.id, name: q.name, x: q.x, y: q.y })),
      seed: s.mission?.seed,
      mission: s.mission?.id,
      level: s.map.level,
    };
  });
const near = (a, b, d = 0.35) => Math.hypot(a.x - b.x, a.y - b.y) < d;

try {
  const host = await open('host');
  const guest = await open('guest');
  await host.fill('.coop-name', 'MAD DOG');
  await host.click('text=HOST CO-OP');
  await host.waitForSelector('.coop-codebig', { timeout: 15000 });
  const code = (await host.textContent('.coop-codebig')).trim();
  check('host: room code shown', /^[A-Z2-9]{4}$/.test(code), code);
  await guest.fill('.coop-name', 'LUCKY');
  await guest.click('text=JOIN CO-OP');
  await guest.fill('.coop-code', code);
  await guest.click('.coop-go');
  for (const p of [host, guest]) await p.waitForFunction(() => document.querySelectorAll('.coop-player').length === 2, null, { timeout: 15000 });
  check('lobby: both see two players', true);

  await host.click('[data-switch=layout]');
  await host.click('[data-switch=enemies]');
  check('switches: the host sees both switches set', /NON-EUCLID/.test(await host.textContent('[data-switch=layout]')) && /OFF/.test(await host.textContent('[data-switch=enemies]')));
  check('switches: the guest cannot change them', (await guest.locator('[data-switch]').count()) === 0 || (await guest.locator('[data-switch]').first().isDisabled()));
  await host.click('text=START');
  // Each player answers the tutorial prompt on their own; nobody waits for anybody.
  for (const p of [host, guest]) await p.waitForFunction(() => window.__tunnelRats.getMode() === 'tutorial', null, { timeout: 15000 });
  check('tutorial: both are asked after the start', true);
  await host.waitForTimeout(700);
  await host.keyboard.press('KeyN');
  await host.waitForTimeout(500);
  const [hm, gm] = [await state(host), await state(guest)];
  check('tutorial: the host skipping goes to the briefing while the guest is still asked', hm.mode === 'briefing' && gm.mode === 'tutorial', [hm.mode, gm.mode]);
  await guest.keyboard.press('KeyY');
  await guest.waitForTimeout(600);
  check('tutorial: the guest watching plays the drill', (await guest.evaluate(() => window.__tunnelRats.sim().tut?.phase)) === 'pages');
  await guest.keyboard.press('Escape');
  await guest.waitForTimeout(500);
  check('tutorial: Esc skips the rest and goes to the briefing', (await state(guest)).mode === 'briefing');
  // Skip the briefing and descent with real key presses, like a player would.
  for (let i = 0; i < 60; i++) {
    await host.keyboard.press('Enter');
    await guest.keyboard.press('Enter');
    await host.waitForTimeout(350);
    const [a, b] = [await state(host), await state(guest)];
    if (a.mode === 'playing' && b.mode === 'playing') break;
  }
  const [h0, g0] = [await state(host), await state(guest)];
  check('start: both are in the tunnel with the same mission and seed', h0.mode === 'playing' && g0.mode === 'playing' && h0.seed === g0.seed && h0.mission === g0.mission && h0.role === 'host' && g0.role === 'guest', [h0, g0]);

  const opts = (p) => p.evaluate(() => {
    const s = window.__tunnelRats.sim();
    return { layout: s.options.layout, enemies: s.options.enemies, hunters: s.levels.reduce((a, m) => a + m.enemies.length, 0), portals: s.levels.reduce((a, m) => a + m.portals.length, 0) };
  });
  const [ho, go] = [await opts(host), await opts(guest)];
  check('switches: the host choices apply to the whole room', ho.layout === 'twisted' && go.layout === 'twisted' && ho.hunters === 0 && go.hunters === 0 && ho.portals > 0 && ho.portals === go.portals, [ho, go]);

  // Past the join timer and any lock update: the room must still be alive on both sides.
  await host.waitForTimeout(9000);
  const [h1, g1] = [await state(host), await state(guest)];
  check('stay: nobody was dropped from the room after the start', h1.role === 'host' && g1.role === 'guest' && h1.peers.length === 1 && g1.peers.length === 1, [h1.role, g1.role, h1.peers.length, g1.peers.length]);

  // Crawl with the keys: the guest forward, the host sideways. Both must follow each other.
  await guest.keyboard.down('w');
  await host.keyboard.down('d');
  await host.waitForTimeout(2500);
  await guest.keyboard.up('w');
  await host.keyboard.up('d');
  await host.waitForTimeout(1200);
  const [h2, g2] = [await state(host), await state(guest)];
  check('move: the guest actually moved', !near(g0.me, g2.me, 0.3), [g0.me, g2.me]);
  check('move: the host actually moved', !near(h0.me, h2.me, 0.3), [h0.me, h2.me]);
  check('follow: the host sees the guest where the guest is', h2.peers.length === 1 && near(h2.peers[0], g2.me), [h2.peers, g2.me]);
  check('follow: the guest sees the host where the host is', g2.peers.length === 1 && near(g2.peers[0], h2.me), [g2.peers, h2.me]);
  check('follow: names arrive sanitized', h2.peers[0]?.name === 'LUCKY' && g2.peers[0]?.name === 'MAD DOG', [h2.peers[0]?.name, g2.peers[0]?.name]);

  // Look at each other and check the sprite really reaches the screen.
  const face = (p) =>
    p.evaluate(() => {
      const s = window.__tunnelRats.sim();
      const q = s.peers[0];
      s.player.angle = Math.atan2(q.y - s.player.y, q.x - s.player.x);
      s.player.pitch = 0;
      s.player.flashlightOn = true;
    });
  await face(host);
  await face(guest);
  await host.waitForTimeout(900);
  const [hs, gs] = [await host.evaluate(() => window.__tunnelRats.peersOnScreen()), await guest.evaluate(() => window.__tunnelRats.peersOnScreen())];
  const dist = Math.hypot(h2.me.x - g2.me.x, h2.me.y - g2.me.y);
  check(`see: the host's screen shows the guest's sprite (apart ${dist.toFixed(1)})`, Object.values(hs).some((n) => n > 40), hs);
  check(`see: the guest's screen shows the host's sprite`, Object.values(gs).some((n) => n > 40), gs);
  await host.screenshot({ path: join(outDir, 'coop-live-host-sees-guest.png') });
  await guest.screenshot({ path: join(outDir, 'coop-live-guest-sees-host.png') });

  // Turn away: the teammate is off screen, and still marked.
  await host.evaluate(() => {
    const s = window.__tunnelRats.sim();
    s.player.angle += Math.PI;
  });
  await host.waitForTimeout(500);
  const away = await host.evaluate(() => Object.values(window.__tunnelRats.peersOnScreen()).reduce((a, b) => a + b, 0));
  check('mark: turned away, the sprite is off screen (the edge marker takes over)', away < 40, away);
  await host.screenshot({ path: join(outDir, 'coop-live-host-marker-behind.png') });

  host.sent = 0;
  await host.waitForTimeout(3000);
  check('rate: host websocket frames stay at or under 15 per second', host.sent / 3 <= 16, host.sent / 3);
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
  server?.close();
}
