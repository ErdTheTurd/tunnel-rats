/**
 * Hands in every stance (plus fire and reach) and trap readability in the beam, in a real browser
 * at 1280x800 and 390x844. Screenshots go to /opt/cursor/artifacts (not committed).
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
  await ev(() => window.__tunnelRats.start());
  check(`${tag}: mission started`, (await ev(() => window.__tunnelRats.getMode())) === 'playing');
  await ev(() => {
    const s = window.__tunnelRats.sim();
    for (const e of s.levels.flatMap((l) => l.enemies)) e.state = 'dead';
  });

  // --- hands ---
  const look = (x, y, a) => ev(([x, y, a]) => {
    const s = window.__tunnelRats.sim();
    s.player.flashlightOn = true;
    window.__tunnelRats.pose(x, y, a);
    s.player.pitch = 0;
  }, [x, y, a]);
  await look(19.5, 5.5, 0);
  // Hold a sim value steady for a screenshot; the sim would otherwise decay it between frames.
  const hold = (expr) => ev((e) => {
    window.__hold = setInterval(() => { new Function('s', e)(window.__tunnelRats.sim()); }, 4);
  }, expr);
  const release = () => ev(() => clearInterval(window.__hold));

  await ev(() => { const p = window.__tunnelRats.sim().player; p.stance = 0; });
  await page.waitForTimeout(700);
  await shot('hands-crawl-idle');
  for (let i = 0; i < 5; i++) {
    await hold(`s.player.crawling = true; s.player.crawlPhase = ${(i + 0.5) / 5} * Math.PI * 2;`);
    await page.waitForTimeout(500);
    await shot(`hands-crawl-cycle-${i + 1}`);
    await release();
  }
  await ev(() => { window.__tunnelRats.sim().player.stance = 1; });
  await page.waitForTimeout(800);
  await shot('hands-crouch');
  await ev(() => { window.__tunnelRats.sim().player.stance = 2; });
  await page.waitForTimeout(900);
  await shot('hands-stand');
  await hold('s.player.pistolCd = 0.8;');
  await page.waitForTimeout(250);
  await shot('hands-fire-kick');
  await release();
  await hold('s.player.pistolCd = 0.6;');
  await page.waitForTimeout(250);
  await shot('hands-fire-settle');
  await release();
  await hold('s.player.reachT = 0.24;');
  await page.waitForTimeout(250);
  await shot('hands-reach');
  await release();
  await ev(() => { const p = window.__tunnelRats.sim().player; p.stance = 0; });
  await page.waitForTimeout(500);
  await hold('s.player.pistolCd = 0.8;');
  await page.waitForTimeout(250);
  await shot('hands-crawl-fire');
  await release();
  await hold('s.player.reachT = 0.24;');
  await page.waitForTimeout(250);
  await shot('hands-crawl-reach');
  await release();
  await ev(() => { window.__tunnelRats.sim().player.flashlightOn = false; });
  await page.waitForTimeout(500);
  await shot('hands-light-off');
  await ev(() => { window.__tunnelRats.sim().player.flashlightOn = true; });

  // E presses the reach frame through the real input path
  await ev(() => { window.__tunnelRats.sim().player.reachT = 0; });
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(60);
  const reachT = await ev(() => window.__tunnelRats.sim().player.reachT);
  check(`${tag}: pressing E starts the reach`, reachT > 0, reachT);

  // --- traps in the beam ---
  const showTrap = async (kind, back, name, opts = {}) => {
    const found = await ev(([kind, back, opts]) => {
      const s = window.__tunnelRats.sim();
      s.map = s.levels[0];
      const t = s.map.traps.find((x) => x.kind === kind);
      if (!t) return false;
      const open = (x, y) => s.map.cells[Math.floor(y) * s.map.width + Math.floor(x)] !== 'wall';
      const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      let best = dirs[0];
      for (const d of dirs) {
        let n = 0;
        while (n < 4 && open(t.x + d[0] * (n + 1), t.y + d[1] * (n + 1))) n++;
        if (n >= 2) { best = d; break; }
      }
      s.player.health = 1;
      s.player.flashlightOn = !opts.dark;
      s.player.stance = 0;
      s.player.eye = 0.25;
      window.__tunnelRats.pose(t.x + best[0] * back, t.y + best[1] * back, Math.atan2(-best[1], -best[0]));
      s.player.pitch = 0;
      return true;
    }, [kind, back, opts]);
    check(`${tag}: ${kind} exists`, found);
    await page.waitForTimeout(600);
    await shot(name);
  };
  await showTrap('mace', 1.5, 'readable-mace');
  await showTrap('mace', 1.6, 'readable-mace-dark', { dark: true });
  await showTrap('tripwire', 1.8, 'readable-tripwire');
  await showTrap('arrow', 1.5, 'readable-arrow');
  await showTrap('deadfall', 1.5, 'readable-deadfall');
  await showTrap('canwire', 1.4, 'readable-canwire');
  await showTrap('whip', 1.5, 'readable-whip');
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
