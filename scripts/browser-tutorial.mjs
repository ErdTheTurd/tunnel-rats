/**
 * The general's tutorial and the field manual in a real browser: the prompt after Play, Skip to the
 * briefing, the drill for each switch combination, and the open book. Screenshots go to /opt/cursor/artifacts.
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
const errors = [];
const fresh = async (viewport = { width: 1280, height: 800 }, touch = false) => {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  return page;
};
const mode = (p) => p.evaluate(() => window.__tunnelRats.getMode());
const tutState = (p) => p.evaluate(() => {
  const t = window.__tunnelRats.sim().tut;
  return t ? { phase: t.phase, page: t.page, ids: t.pages.map((q) => q.id), text: t.pages.map((q) => q.text).join(' ') } : null;
});
const setOptions = (p, layout, enemies) => p.evaluate(([l, e]) => {
  const s = window.__tunnelRats.sim();
  s.options.layout = l;
  s.options.enemies = e;
}, [layout, enemies]);
const toPage = async (p, id) => {
  await p.evaluate((want) => {
    const t = window.__tunnelRats.sim().tut;
    t.page = t.pages.findIndex((q) => q.id === want);
    t.pageT = 0;
  }, id);
  await p.waitForTimeout(3400);
};
const shot = (p, name) => p.screenshot({ path: join(outDir, `${name}.png`) });

// ---- prompt after Play, Skip goes to the briefing
{
  const page = await fresh();
  check('title first', (await mode(page)) === 'title');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1600);
  check('prompt: Play shows Watch tutorial? before the briefing', (await mode(page)) === 'tutorial' && (await tutState(page))?.phase === 'ask');
  await shot(page, 'tut-1-watch-tutorial-prompt');
  await page.keyboard.press('KeyN');
  await page.waitForTimeout(2600);
  check('skip: No goes straight to the briefing', (await mode(page)) === 'briefing');
  await shot(page, 'tut-5-handoff-to-briefing');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  for (let i = 0; i < 40 && (await mode(page)) !== 'playing'; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
  }
  check('skip: the run carries on into the tunnels as normal', (await mode(page)) === 'playing');
  await page.evaluate(() => { window.__tunnelRats.sim().mode = 'title'; });
  await page.waitForTimeout(200);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  check('answer is remembered for the visit', (await mode(page)) === 'briefing');
  await page.close();
}

// ---- Yes, enemies on / off / non-Euclid
const texts = {};
for (const [tag, layout, enemies, steps] of [
  ['enemies-on', 'normal', true, ['fight']],
  ['enemies-off', 'normal', false, ['none']],
  ['non-euclid', 'twisted', true, ['loop']],
]) {
  const page = await fresh();
  await setOptions(page, layout, enemies);
  await page.click('canvas');
  await page.waitForTimeout(1500);
  check(`${tag}: a click on Play asks first`, (await mode(page)) === 'tutorial');
  await page.keyboard.press('KeyY');
  await page.waitForTimeout(700);
  const st = await tutState(page);
  check(`${tag}: Yes plays the drill`, st?.phase === 'pages');
  texts[tag] = st.ids.join(',');
  for (const id of steps) {
    await toPage(page, id);
    await shot(page, tag === 'enemies-on' ? 'tut-2-general-enemies-on' : tag === 'enemies-off' ? 'tut-3-general-enemies-off' : 'tut-4-non-euclid-step');
  }
  if (tag === 'enemies-on') {
    await toPage(page, 'book');
    await shot(page, 'tut-6-general-field-manual-step');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    check('Esc skips the whole drill to the briefing', (await mode(page)) === 'briefing');
  }
  if (tag === 'non-euclid') {
    check('non-Euclid: the warning is spoken', /DO NOT ADD UP/i.test((await tutState(page)).text));
    for (let i = 0; i < 40 && (await mode(page)) === 'tutorial'; i++) {
      await page.keyboard.press('KeyD');
      await page.waitForTimeout(80);
    }
    check('the last page hands off to the briefing', (await mode(page)) === 'briefing');
  }
  await page.close();
}
check('the three drills differ', new Set(Object.values(texts)).size === 3, texts);

// ---- phone: tap the buttons
{
  const page = await fresh({ width: 390, height: 844 }, true);
  await page.tap('canvas');
  await page.waitForTimeout(1500);
  check('phone: the prompt shows after a tap', (await mode(page)) === 'tutorial');
  await shot(page, 'tut-7-phone-prompt');
  const w = 390;
  await page.touchscreen.tap(w * 0.28, 844 * 0.837);
  await page.waitForTimeout(500);
  const m1 = await tutState(page);
  await page.waitForTimeout(100);
  await shot(page, 'tut-8-phone-drill');
  check('phone: a tap on a button answers (drill or briefing, not stuck on the prompt)', (await mode(page)) !== 'tutorial' || m1?.phase === 'pages', m1);
  await page.close();
}

// ---- the field manual
{
  const page = await fresh();
  await page.evaluate(() => {
    const t = window.__tunnelRats;
    t.mission('rescue_pow', 3);
    const s = t.sim();
    s.player.flashlightOn = true;
  });
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyB');
  await page.waitForTimeout(300);
  check('book: B with none opens nothing and says so', !(await page.evaluate(() => window.__tunnelRats.sim().bookOpen)));
  await page.evaluate(() => window.__tunnelRats.grant('manual', 1));
  await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  await shot(page, 'book-0-in-the-pack');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyB');
  await page.waitForTimeout(400);
  check('book: B opens it', await page.evaluate(() => window.__tunnelRats.sim().bookOpen));
  await shot(page, 'book-1-field-manual-open');
  await page.keyboard.press('KeyD');
  await page.waitForTimeout(300);
  await shot(page, 'book-2-field-manual-page-two');
  check('book: A D turn the page', (await page.evaluate(() => window.__tunnelRats.sim().bookPage)) === 1);
  await page.keyboard.press('KeyB');
  await page.waitForTimeout(200);
  check('book: B closes it', !(await page.evaluate(() => window.__tunnelRats.sim().bookOpen)));
  await page.keyboard.press('KeyH');
  await page.waitForTimeout(400);
  await shot(page, 'book-3-controls-panel');
  await page.evaluate(() => { window.__tunnelRats.sim().card = false; });
  // the long chains: parts in the pack, the flashlight and shovel selected on the craft page, then the book
  await page.evaluate(() => {
    const t = window.__tunnelRats;
    const s = t.sim();
    for (const [k, n] of [['scrap', 5], ['wire', 3], ['glass', 1], ['battery', 1], ['casing', 1], ['blade', 1], ['haft', 1], ['rope', 2], ['stick', 3], ['cloth', 2]]) t.grant(k, n);
  });
  const idx = await page.evaluate(() => ({ lamp: window.__tunnelRats.recipeIndex('flashlight'), shovel: window.__tunnelRats.recipeIndex('shovel') }));
  check('craft: the long recipes are in the table', idx.lamp > 0 && idx.shovel > 0, idx);
  await page.evaluate((i) => {
    const s = window.__tunnelRats.sim();
    s.invOpen = true;
    s.packTab = 1;
    s.craftSel = i;
    s.message = null;
    s.messageT = 0;
  }, idx.lamp);
  await page.waitForTimeout(400);
  await shot(page, 'craft-1-flashlight-recipe');
  await page.evaluate((i) => { window.__tunnelRats.sim().craftSel = i; }, idx.shovel);
  await page.waitForTimeout(300);
  await shot(page, 'craft-2-shovel-recipe');
  await page.evaluate((i) => {
    const s = window.__tunnelRats.sim();
    s.invOpen = false;
    s.bookOpen = true;
    s.bookPage = Math.floor(i / 8);
  }, idx.lamp);
  await page.waitForTimeout(400);
  await shot(page, 'craft-3-book-long-chains');
  await page.close();
}
check('no page errors', errors.length === 0, errors);
await browser.close();
server.close();
