/**
 * Stances, jump and the booby-trap roster in a real browser at 1280x800 and 390x844.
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


async function scenes(browser, url, tag, ctxOpts, tap) {
  const context = await browser.newContext(ctxOpts);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url + '?notut', { waitUntil: 'networkidle' });
  await tap(page);
  await page.waitForTimeout(400);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = (name) => page.screenshot({ path: join(outDir, `${name}-${tag}.png`) });
  const touch = !!ctxOpts.hasTouch;
  check(`${tag}: start opens the briefing`, (await ev(() => window.__tunnelRats.getMode())) === 'briefing');
  await ev(() => window.__tunnelRats.start());
  check(`${tag}: mission started`, (await ev(() => window.__tunnelRats.getMode())) === 'playing');

  await ev(() => {
    const s = window.__tunnelRats.sim();
    for (const e of s.levels.flatMap((l) => l.enemies)) e.state = 'dead';
  });

  // --- HUD with no banner ---
  await ev(() => window.__tunnelRats.pose(26.5, 6.5, Math.PI));
  await page.waitForTimeout(500);
  await shot('hud-no-banner');

  // --- stances in the sleeping chamber (level 0) ---
  const setLook = (x, y, a) => ev(([x, y, a]) => {
    const s = window.__tunnelRats.sim();
    s.player.flashlightOn = true;
    window.__tunnelRats.pose(x, y, a);
    s.player.pitch = 0;
  }, [x, y, a]);
  await setLook(19.5, 5.5, 0);
  await page.waitForTimeout(700);
  await shot('stance-crawl');
  if (touch) await page.touchscreen.tap(273, 644);
  else await page.keyboard.press('KeyX');
  await page.waitForTimeout(80);
  if (touch) await page.touchscreen.tap(273, 644);
  else await page.keyboard.press('KeyX');
  await page.waitForTimeout(80);
  await ev(() => { window.__tunnelRats.sim().player.stance = Math.min(1, window.__tunnelRats.sim().player.stance); });
  await page.waitForTimeout(700);
  await shot('stance-crouch');
  const crouched = await ev(() => window.__tunnelRats.sim().player.stance);
  check(`${tag}: UP raises the stance`, crouched >= 1, crouched);
  await ev(() => { const p = window.__tunnelRats.sim().player; p.stance = 2; });
  await page.waitForTimeout(900);
  await shot('stance-stand');
  const eye = await ev(() => window.__tunnelRats.sim().player.eye);
  check(`${tag}: standing lifts the eye`, eye > 0.45, eye);
  // jump
  if (touch) await page.touchscreen.tap(273, 597);
  else await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  const jh = await ev(() => window.__tunnelRats.sim().player.jumpH);
  await shot('jump-apex');
  check(`${tag}: jump leaves the floor`, jh > 0.03, jh);
  await page.waitForTimeout(900);
  // auto-drop in a low tunnel
  await ev(() => window.__tunnelRats.pose(11.5, 17.5, Math.PI / 2));
  await page.waitForTimeout(500);
  const dropped = await ev(() => window.__tunnelRats.sim().player.stance);
  check(`${tag}: low ceiling drops you to a crawl`, dropped === 0, dropped);

  // --- traps, one at a time ---
  const showTrap = async (kind, level, back, name, lift = false) => {
    await ev(([kind, level, back, lift]) => {
      const s = window.__tunnelRats.sim();
      s.map = s.levels.find((l) => l.traps.some((x) => x.kind === kind)) || s.levels[level];
      const t = s.map.traps.find((x) => x.kind === kind);
      const open = (x, y) => s.map.cells[Math.floor(y) * s.map.width + Math.floor(x)] !== 'wall';
      const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      let best = dirs[0];
      for (const d of dirs) {
        let n = 0;
        while (n < 4 && open(t.x + d[0] * (n + 1), t.y + d[1] * (n + 1))) n++;
        if (n >= 2) { best = d; break; }
      }
      s.player.health = 1;
      s.player.flashlightOn = true;
      s.player.stance = 0;
      s.player.eye = 0.25;
      window.__tunnelRats.pose(t.x + best[0] * back, t.y + best[1] * back, Math.atan2(-best[1], -best[0]));
      s.player.pitch = 0;
      void lift;
    }, [kind, level, back, lift]);
    await page.waitForTimeout(600);
    await shot(name);
  };
  await showTrap('viper', 0, 1.6, 'trap-viper');
  await showTrap('mace', 0, 1.5, 'trap-mace');
  await showTrap('deadfall', 0, 1.5, 'trap-deadfall');
  await showTrap('hornets', 0, 1.7, 'trap-hornets');
  await showTrap('arrow', 0, 1.5, 'trap-arrow');
  await showTrap('whip', 0, 1.5, 'trap-whip');
  await showTrap('canwire', 0, 1.4, 'trap-canwire');
  await showTrap('collapse', 0, 1.3, 'trap-collapse');
  await showTrap('nail', 0, 1.0, 'trap-nail');
  await showTrap('flood', 0, 1.4, 'trap-flood');

  // trigger a few for the aftermath look
  await ev(() => {
    const s = window.__tunnelRats.sim();
    const t = s.map.traps.find((x) => x.kind === 'flood');
    window.__tunnelRats.pose(t.x, t.y, 0);
  });
  await page.waitForTimeout(500);
  await shot('trap-flood-triggered');
  await showTrap('mace', 0, 1.0, 'trap-mace-ready');
  await ev(() => {
    const s = window.__tunnelRats.sim();
    const t = s.map.traps.find((x) => x.kind === 'mace');
    s.player.flashlightOn = false;
    import_trigger(s, t);
    function import_trigger(st, tr) { tr.armed = false; tr.triggered = true; tr.firedT = 0; tr.pending = 0.22; }
  });
  await page.waitForTimeout(120);
  await shot('trap-mace-swinging');
  check(`${tag}: no console errors`, errors.length === 0, errors);
  await context.close();
}

const { server, url } = await serve(root);
const browser = await chromium.launch({ headless: true });
try {
  await scenes(browser, url, 'desktop-1280x800', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }, (p) => p.mouse.click(640, 400));
  await scenes(
    browser,
    url,
    'mobile-390x844',
    { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
    (p) => p.touchscreen.tap(195, 560),
  );
} finally {
  await browser.close();
  server.close();
}
