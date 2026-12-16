import { STENCIL_H, drawStencil, measureStencil } from './display';
import { CHAR_W, drawText, drawTextCentered, textWidth } from './font';
import { hexRgb, PAL } from './palette';

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function px(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string): void {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}

function rnd(a: number, b: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ 0x2c1b3c6d;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * The title as lettering on an ammunition crate: olive paint over planks, rope-hole rails, nail heads,
 * and the name stencilled in two or one lines with the bridges left in. Everything is fixed pixels.
 */
function crateLogo(g: CanvasRenderingContext2D, w: number, h: number): void {
  const full = measureStencil('TUNNEL RATS', 1);
  let sc = 2;
  while (sc > 1 && full * sc > (w - 4) * 0.84) sc--;
  const stacked = full * sc > (w - 4) * 0.84;
  if (stacked) sc = Math.min(3, Math.max(1, Math.floor((w - 16) / measureStencil('TUNNEL', 1))));
  const lines = stacked ? ['TUNNEL', 'RATS'] : ['TUNNEL RATS'];
  const lineH = (STENCIL_H + 4) * sc;
  const padX = 2;
  const x0 = padX;
  const bw = w - padX * 2;
  const y0 = Math.max(4, Math.round(h * 0.03));
  const bh = lines.length * lineH + 14 + 10;

  // planks
  const plank = 11;
  for (let y = 0; y < bh; y++) {
    const row = Math.floor(y / plank);
    const seam = y % plank === 0;
    for (let x = 0; x < bw; x += 1) {
      const n = rnd(x >> 2, y + row * 31);
      let c = row % 2 ? '#3a3e22' : '#40452a';
      if (n < 0.16) c = row % 2 ? '#32361d' : '#383c23';
      else if (n > 0.93) c = '#4b5131';
      if (seam) c = '#1d2010';
      px(g, x0 + x, y0 + y, 1, 1, c);
    }
  }
  // grain streaks
  for (let i = 0; i < Math.floor(bw / 5); i++) {
    const gy = Math.floor(rnd(i, 7) * bh);
    const gx = Math.floor(rnd(i, 9) * bw);
    const gl = 6 + Math.floor(rnd(i, 11) * 14);
    px(g, x0 + gx, y0 + gy, Math.min(gl, bw - gx), 1, '#2a2d18');
  }
  // frame battens and nails
  px(g, x0, y0, bw, 2, '#16190c');
  px(g, x0, y0 + bh - 2, bw, 2, '#16190c');
  px(g, x0, y0, 2, bh, '#16190c');
  px(g, x0 + bw - 2, y0, 2, bh, '#16190c');
  px(g, x0 + 2, y0 + 2, bw - 4, 1, '#50562f');
  for (const [nx, ny] of [[5, 5], [bw - 7, 5], [5, bh - 7], [bw - 7, bh - 7]] as const) {
    px(g, x0 + nx, y0 + ny, 2, 2, '#8d8a72');
    px(g, x0 + nx, y0 + ny, 1, 1, '#c3bfa2');
  }
  // drop shadow under the crate: one hard strip
  px(g, x0 + 2, y0 + bh, bw, 2, 'rgba(0,0,0,0.55)');

  const paint = '#d9d2a8';
  lines.forEach((ln, i) => {
    const lw = measureStencil(ln, sc);
    drawStencil(g, ln, x0 + Math.round((bw - lw) / 2), y0 + 7 + i * lineH, paint, sc, 3 + i);
  });
  const small = 'US ARMY   LOT 67-14';
  const sw = textWidth(small, 1);
  drawText(g, small, x0 + Math.round((bw - sw) / 2), y0 + bh - 14, '#a8a27e', 1);
}

/** Bamboo stalk: 2px wide, jointed, with a few leaf blades. */
function bamboo(g: CanvasRenderingContext2D, x: number, top: number, bottom: number, tall: boolean): void {
  const body = '#1f2916';
  const lit = '#2e3b1f';
  const node = '#0f140a';
  px(g, x, top, 3, bottom - top, body);
  px(g, x, top, 1, bottom - top, lit);
  for (let y = top + 9; y < bottom; y += 14) px(g, x - 1, y, 5, 1, node);
  if (tall) {
    for (let k = 0; k < 4; k++) {
      const y = top + 6 + k * 16;
      for (let i = 0; i < 9; i++) {
        px(g, x + 3 + i, y + (i >> 1), 1, 1, body);
        px(g, x - 1 - i, y + 4 + (i >> 1), 1, 1, body);
      }
    }
  }
}

export function drawTitleScene(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  now: number,
  reduced: boolean,
  touch: boolean,
  wallTex: Uint8ClampedArray,
): void {
  const sh = PAL.textShadow;
  // Controls panel
  const rows = touch
    ? [['STICK', 'CRAWL'], ['DRAG', 'LOOK'], ['LIGHT', 'LIGHT'], ['USE', 'USE / SEARCH'], ['HIT', 'KNIFE'], ['PACK', 'PACK'], ['UP DN', 'STANCE'], ['JUMP', 'JUMP']]
    : [
        ['WASD', 'CRAWL'],
        ['MOUSE', 'LOOK'],
        ['ARROWS', 'TURN'],
        ['ESC', 'FREE MOUSE'],
        ['F', 'LIGHT'],
        ['E', 'USE / SEARCH'],
        ['V', 'KNIFE'],
        ['G', 'SHOVE'],
        ['TAB', 'PACK'],
        ['Q', 'CRAFT TAB'],
        ['T', 'POUR'],
        ['N', 'MAP'],
        ['C X', 'STANCE'],
        ['SPACE', 'JUMP'],
        ['SHIFT', 'CREEP'],
        ['R', 'FIRE'],
        ['M', 'MUTE'],
        ['- =', 'VOLUME'],
        ['H', 'CONTROLS'],
      ];
  const twoCol = !touch;
  const nRows = twoCol ? Math.ceil(rows.length / 2) : rows.length;
  const keyW = 7 * CHAR_W;
  const colW = keyW + 12 * CHAR_W + 4;
  const panelW = (twoCol ? colW * 2 : colW) + 14;
  const panelH = nRows * 10 + 10;
  const panelX = Math.round((w - panelW) / 2);
  const panelY = h - panelH - 6;
  const horizon = Math.max(92, Math.round(h * 0.44));

  // Night sky: three hand-banded greens, dithered at the seams.
  const sky = ['#0b0e08', '#10150b', '#171e0f'].map(hexRgb);
  for (let y = 0; y < horizon; y++) {
    const t = y / horizon;
    for (let x = 0; x < w; x++) {
      const v = t * 2.6;
      const i = Math.min(2, Math.floor(v));
      const frac = v - i;
      const th = (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
      const c = frac > th && i < 2 ? sky[i + 1]! : sky[i]!;
      g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      g.fillRect(x, y, 1, 1);
    }
  }

  // Jungle canopy: two layers of lumpy bush silhouettes
  const blob = (bx: number, by: number, r: number, c: string) => {
    for (let y = -r; y <= 0; y++) {
      const half = Math.floor(Math.sqrt(r * r - y * y));
      px(g, bx - half, by + y, half * 2 + 1, 1, c);
    }
  };
  for (let x = -4; x < w + 8; x += 11) blob(x, horizon, 9 + ((x * 7) % 8), '#0c1008');
  for (let x = 2; x < w + 8; x += 7) blob(x, horizon, 4 + ((x * 5) % 6), '#090c06');

  // Ground: laterite from the wall texture, darkened, with a dithered top lip.
  for (let y = horizon; y < h; y++) {
    const depth = (y - horizon) / (h - horizon);
    const dim = 0.3 + depth * 0.45;
    for (let x = 0; x < w; x++) {
      const tx = (x + (y - horizon) * 0) & 63;
      const ty = ((y - horizon) >> 0) & 63;
      const i = (ty * 64 + tx) * 4;
      g.fillStyle = `rgb(${(wallTex[i]! * dim) | 0},${(wallTex[i + 1]! * dim) | 0},${(wallTex[i + 2]! * dim) | 0})`;
      g.fillRect(x, y, 1, 1);
    }
  }
  px(g, 0, horizon, w, 1, '#3a1d11');

  // Hatch scene
  const cx = Math.round(w / 2);
  const hatchY = Math.round(horizon + (panelY - 22 - horizon) * 0.5);
  const rx = 30;
  const ry = 8;

  // warm light climbing out of the hole: dithered cone
  const t = reduced ? 0 : Math.sin(now * 0.0021) * 0.04;
  for (let y = hatchY - 48; y < hatchY; y++) {
    const up = (hatchY - y) / 48;
    const halfW = rx * (0.8 + up * 1.6);
    for (let x = Math.floor(cx - halfW); x <= cx + halfW; x++) {
      const dx = Math.abs(x - cx) / halfW;
      const a = (1 - up) * (1 - dx * dx) * (0.62 + t);
      const th = (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
      if (a > th) px(g, x, y, 1, 1, a > 0.34 ? '#6a4a1c' : '#3a2810');
    }
  }
  // grass tufts, dirt rim, pit
  for (let y = -ry - 3; y <= ry + 3; y++) {
    for (let x = -rx - 4; x <= rx + 4; x++) {
      const d = (x / (rx + 4)) ** 2 + (y / (ry + 3)) ** 2;
      if (d < 1) px(g, cx + x, hatchY + y, 1, 1, d > 0.8 ? '#6a351e' : '#4b2616');
    }
  }
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      const d = (x / rx) ** 2 + (y / ry) ** 2;
      if (d >= 1) continue;
      let c = '#050302';
      if (d > 0.82) c = '#1d0f0a';
      px(g, cx + x, hatchY + y, 1, 1, c);
    }
  }
  // ladder rungs vanishing into the dark
  for (let i = 0; i < 4; i++) {
    px(g, cx - 4 + i, hatchY - 3 + i * 2, 9 - i * 2, 1, i < 2 ? '#6f4a28' : '#3a2512');
  }
  // lid leaning against the hole
  for (let i = 0; i < 18; i++) {
    px(g, cx + rx - 4 + (i >> 1), hatchY - 6 - i, 11, 1, i % 6 === 5 ? '#2b1b10' : i % 2 ? '#4a2f1a' : '#563720');
  }
  px(g, cx + rx - 4, hatchY - 24, 11, 1, '#92683a');
  // bamboo clusters either side
  bamboo(g, Math.round(w * 0.1), 4, horizon + 12, true);
  bamboo(g, Math.round(w * 0.14), 22, horizon + 8, false);
  bamboo(g, Math.round(w * 0.9), 0, horizon + 14, true);
  bamboo(g, Math.round(w * 0.85), 30, horizon + 6, false);

  // Title: stencilled crate lid
  crateLogo(g, w, h);

  g.fillStyle = PAL.panel;
  g.fillRect(panelX, panelY, panelW, panelH);
  px(g, panelX, panelY, panelW, 1, PAL.panelEdge);
  px(g, panelX, panelY + panelH - 1, panelW, 1, PAL.panelEdge);
  px(g, panelX, panelY, 1, panelH, PAL.panelEdge);
  px(g, panelX + panelW - 1, panelY, 1, panelH, PAL.panelEdge);
  rows.forEach((row, i) => {
    const col = twoCol ? (i >= nRows ? 1 : 0) : 0;
    const r = twoCol ? i % nRows : i;
    const x = panelX + 7 + col * colW;
    const y = panelY + 6 + r * 10;
    drawText(g, row[0]!, x, y, PAL.amber, 1, sh);
    drawText(g, row[1]!, x + keyW, y, PAL.textDim, 1, sh);
  });

  // Start prompt
  const blink = reduced ? true : Math.floor(now / 520) % 2 === 0;
  const prompt = touch ? 'TAP TO START' : 'PRESS ENTER';
  if (blink) drawTextCentered(g, prompt, w / 2, panelY - 16, PAL.text, 1, sh);
}
