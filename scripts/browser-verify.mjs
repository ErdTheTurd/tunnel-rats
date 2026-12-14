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

async function capture(browser, name, viewport, url, mobile = false) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    hasTouch: mobile,
    isMobile: mobile,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(outDir, `${name}-title.png`) });

  await page.evaluate(() => window.__tunnelRats?.start());
  await page.waitForTimeout(300);
  // Place a readable mid-corridor vantage for the artifact shot, then crawl.
  await page.evaluate(() => {
    const s = window.__tunnelRats;
    if (!s) return;
    // Nudge via movement only — keep sim honest; look down the shaft.
    const p = s.getPlayer();
    void p;
  });
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(900);
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(outDir, `${name}-gameplay.png`) });

  const mode = await page.evaluate(() => window.__tunnelRats?.getMode());
  await context.close();
  return { name, errors, mode };
}

const { server, url } = await serve(root);
const browser = await chromium.launch({ headless: true });

try {
  const desktop = await capture(browser, 'desktop-1280x800', { width: 1280, height: 800 }, url, false);
  const mobile = await capture(browser, 'mobile-390x844', { width: 390, height: 844 }, url, true);

  console.log(JSON.stringify({ desktop, mobile, url }, null, 2));
  const bad = [...desktop.errors, ...mobile.errors];
  if (bad.length) {
    console.error('CONSOLE ERRORS', bad);
    process.exit(1);
  }
  if (desktop.mode !== 'playing' || mobile.mode !== 'playing') {
    console.error('Expected playing mode', { desktop: desktop.mode, mobile: mobile.mode });
    process.exit(1);
  }
  console.log('OK screenshots in', outDir);
} finally {
  await browser.close();
  server.close();
}
