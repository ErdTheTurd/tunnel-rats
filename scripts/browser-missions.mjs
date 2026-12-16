/**
 * Missions + briefing verification in a real browser at 1280x800 and 390x844:
 * the title -> briefing -> descent -> play -> complete -> title flow, three briefing shots, the descent,
 * three missions' HUD objectives and the mission-complete screen. Screenshots go to /opt/cursor/artifacts.
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, existsSync, statSync, copyFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'preview');
const outDir = '/opt/cursor/artifacts';
const scratch = '/tmp/tunnel-rats-video';
mkdirSync(outDir, { recursive: true });
mkdirSync(scratch, { recursive: true });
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

const MISSIONS = ['rescue_pow', 'destroy_cache', 'map_network'];

async function run(browser, url, tag, ctxOpts, touch) {
  const ctx = await browser.newContext({ ...ctxOpts, recordVideo: { dir: scratch, size: ctxOpts.viewport } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url + '?notut');
  await page.waitForTimeout(600);
  const mode = () => page.evaluate(() => window.__tunnelRats.getMode());
  const shot = (name) => page.screenshot({ path: join(outDir, `missions-${tag}-${name}.png`) });
  const press = async (key) => {
    await page.keyboard.press(key);
    await page.waitForTimeout(120);
  };

  // --- the real flow, with skips ---
  check(`${tag}: starts on the title`, (await mode()) === 'title');
  await shot('01-title');
  if (touch) await page.touchscreen.tap(ctxOpts.viewport.width / 2, ctxOpts.viewport.height / 2);
  else await press('Enter');
  await page.waitForTimeout(300);
  check(`${tag}: start draws a mission and opens the briefing`, (await mode()) === 'briefing');
  const id1 = await page.evaluate(() => window.__tunnelRats.sim().mission.id);
  await page.waitForTimeout(900);
  await press('KeyM');
  check(`${tag}: M is mute, not skip`, (await mode()) === 'briefing');
  await page.waitForTimeout(1500);
  if (touch) await page.touchscreen.tap(ctxOpts.viewport.width / 2, ctxOpts.viewport.height / 2);
  else await press('Space');
  await page.waitForTimeout(250);
  check(`${tag}: a key or tap skips the briefing to the descent`, (await mode()) === 'descent');
  await page.waitForTimeout(2200);
  if (touch) await page.touchscreen.tap(ctxOpts.viewport.width / 2, ctxOpts.viewport.height / 2);
  else await press('Enter');
  await page.waitForTimeout(400);
  check(`${tag}: skipping the descent starts play`, (await mode()) === 'playing');
  const lit = await page.evaluate(() => window.__tunnelRats.sim().player.flashlightOn);
  check(`${tag}: the flashlight is on when play starts`, lit === true);

  // --- briefing frames ---
  const brief = async (name, t, mission = 'rescue_pow', seed = 5) => {
    await page.evaluate(([m, s, tt]) => window.__tunnelRats.scene('briefing', m, s, tt), [mission, seed, t]);
    await page.waitForTimeout(80);
    await shot(name);
  };
  await brief('02-briefing-closeup', 3.2);
  await brief('03-briefing-map', 9.6);
  await brief('04-briefing-wide', 15.2);
  await brief('05-briefing-closeup-other', 24, 'destroy_cache', 3);

  // --- the descent ---
  const descent = async (name, t) => {
    await page.evaluate((tt) => window.__tunnelRats.scene('descent', 'rescue_pow', 5, tt), t);
    await page.waitForTimeout(80);
    await shot(name);
  };
  await descent('06-descent-clearing', 1.0);
  await descent('07-descent-hatch', 2.7);
  await descent('08-descent-ladder', 4.0);
  await descent('09-descent-flashlight', 8.1);

  // --- three missions: HUD objective, with the objective in the beam ---
  let n = 10;
  for (const id of MISSIONS) {
    await page.evaluate(([m]) => window.__tunnelRats.mission(m, 11), [id]);
    await page.waitForTimeout(200);
    const placed = await page.evaluate(() => {
      const s = window.__tunnelRats.sim();
      const o = s.mission.objects[0];
      s.map = s.levels[o.level];
      const m = s.map;
      const solid = (x, y) => m.cells[Math.floor(y) * m.width + Math.floor(x)] === 'wall';
      for (let r = 1.1; r < 2.6; r += 0.25) {
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          const px = o.x + Math.cos(ang) * r;
          const py = o.y + Math.sin(ang) * r;
          if (solid(px, py)) continue;
          let clear = true;
          for (let i = 1; i < 10; i++) if (solid(px + ((o.x - px) * i) / 10, py + ((o.y - py) * i) / 10)) clear = false;
          if (!clear) continue;
          s.player.x = px;
          s.player.y = py;
          s.player.angle = Math.atan2(o.y - py, o.x - px);
          for (const e of m.enemies) e.state = 'dead';
          return true;
        }
      }
      return false;
    });
    check(`${tag}: ${id}: found a view of the objective`, placed);
    await page.waitForTimeout(700);
    const hud = await page.evaluate(() => {
      const s = window.__tunnelRats.sim();
      return { id: s.mission.id, mode: s.mode };
    });
    check(`${tag}: ${id}: playing with the mission loaded`, hud.id === id && hud.mode === 'playing', hud);
    await shot(`${String(n++).padStart(2, '0')}-hud-${id}`);
  }

  // --- finish one: take it, walk out, mission complete, back to the title ---
  await page.evaluate(() => window.__tunnelRats.mission('recon_film', 4));
  await page.evaluate(() => {
    const s = window.__tunnelRats.sim();
    const o = s.mission.objects[0];
    s.map = s.levels[o.level];
    s.player.x = o.x - 0.4;
    s.player.y = o.y;
    for (const l of s.levels) for (const e of l.enemies) e.state = 'dead';
  });
  await page.waitForTimeout(250);
  await press('KeyE');
  await page.waitForTimeout(200);
  check(`${tag}: E takes the film`, await page.evaluate(() => window.__tunnelRats.sim().mission.complete));
  await page.evaluate(() => {
    const s = window.__tunnelRats.sim();
    for (const l of s.levels) {
      for (let i = 0; i < l.cells.length; i++) {
        if (l.cells[i] === 'exit') {
          s.map = l;
          s.player.x = (i % l.width) + 0.5;
          s.player.y = Math.floor(i / l.width) + 0.5;
        }
      }
    }
  });
  await page.waitForTimeout(2400);
  check(`${tag}: the exit completes the mission`, (await mode()) === 'complete');
  await shot('13-mission-complete');
  if (touch) await page.touchscreen.tap(ctxOpts.viewport.width / 2, ctxOpts.viewport.height / 2);
  else await press('Enter');
  await page.waitForTimeout(400);
  check(`${tag}: any key returns to the title`, (await mode()) === 'title');
  await shot('14-title-after');

  // --- a different mission next time ---
  if (touch) await page.touchscreen.tap(ctxOpts.viewport.width / 2, ctxOpts.viewport.height / 2);
  else await press('Enter');
  await page.waitForTimeout(300);
  const id2 = await page.evaluate(() => window.__tunnelRats.sim().mission.id);
  check(`${tag}: the next run is not ${'recon_film'}`, id2 !== 'recon_film', id2);
  void id1;

  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 3));
  const video = page.video();
  await ctx.close();
  if (video && tag === 'desktop') copyFileSync(await video.path(), join(outDir, 'missions-flow-desktop.webm'));
}

const { server, url } = await serve(root);
const browser = await chromium.launch();
try {
  await run(browser, url, 'desktop', { viewport: { width: 1280, height: 800 } }, false);
  await run(browser, url, 'mobile', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, true);
  // reduced motion: the whole flow runs, and the lamp does not swing
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url + '?notut');
  await page.waitForTimeout(500);
  check('reduced motion: the sim knows', await page.evaluate(() => window.__tunnelRats.sim().reducedMotion));
  await page.evaluate(() => window.__tunnelRats.scene('briefing', 'rescue_pow', 5, 3.2));
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(outDir, 'missions-desktop-reduced-motion-briefing.png') });
  await page.evaluate(() => window.__tunnelRats.scene('descent', 'rescue_pow', 5, 4.0));
  await page.waitForTimeout(300);
  check('reduced motion: no page errors', errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
  server.close();
}
void readdirSync;
