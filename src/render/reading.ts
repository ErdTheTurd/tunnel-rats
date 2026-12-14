import { mulberry32 } from '../game/rng';
import type { SimState } from '../game/types';
import { drawDisplay } from './display';
import { drawText, textWidth, wrapText } from './font';

type G = CanvasRenderingContext2D;

const INK = '#2b241c';
const PENCIL = '#5a4e3c';
const RED = '#8a2a1c';

function sheet(w: number, h: number, seed: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d')!;
  const rng = mulberry32(seed);
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const edge = Math.min(x, y, w - 1 - x, h - 1 - y);
      const burn = edge < 5 ? (5 - edge) * 6 : 0;
      const grain = (rng() - 0.5) * 12 + (((x * 5 + y * 9) % 7) - 3) * 0.8;
      const i = (y * w + x) * 4;
      img.data[i] = 206 + grain - burn * 1.1;
      img.data[i + 1] = 190 + grain - burn * 1.3;
      img.data[i + 2] = 150 + grain - burn * 1.8;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // torn corners
  for (let i = 0; i < 6; i++) {
    g.clearRect(w - 1 - i, 0, i + 1, 1 + ((i * 3) % 2));
    g.clearRect(0, h - 1 - i, 1 + ((i * 5) % 3), i + 1);
  }
  // fold creases
  g.fillStyle = 'rgba(70,52,30,0.3)';
  g.fillRect(Math.round(w / 2), 2, 1, h - 4);
  g.fillRect(2, Math.round(h * 0.55), w - 4, 1);
  g.fillStyle = 'rgba(240,226,184,0.35)';
  g.fillRect(Math.round(w / 2) + 1, 2, 1, h - 4);
  g.fillRect(2, Math.round(h * 0.55) + 1, w - 4, 1);
  // a ring of tea or coffee, and some drips
  g.fillStyle = 'rgba(92,58,28,0.38)';
  for (let a = 0; a < Math.PI * 1.7; a += 0.05) g.fillRect(Math.round(w - 26 + Math.cos(a) * 10), Math.round(h - 22 + Math.sin(a) * 10), 1, 1);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(60,44,24,${0.05 + rng() * 0.06})`;
    g.fillRect(Math.floor(rng() * w), Math.floor(rng() * h), 2, 1);
  }
  return cv;
}

const cache = new Map<string, HTMLCanvasElement>();
function cached(w: number, h: number, seed: number): HTMLCanvasElement {
  const k = `${w}x${h}:${seed}`;
  let c = cache.get(k);
  if (!c) {
    c = sheet(w, h, seed);
    cache.set(k, c);
  }
  return c;
}

/** The level's open floor as a pencil sketch: corridors and chambers, no items, no enemies. */
function sketchMap(g: G, state: SimState, x0: number, y0: number, bw: number, bh: number): void {
  const { map } = state;
  const sc = Math.max(1, Math.min(Math.floor(bw / map.width), Math.floor(bh / map.height)));
  const mw = map.width * sc;
  const mh = map.height * sc;
  const ox = x0 + Math.floor((bw - mw) / 2);
  const oy = y0 + Math.floor((bh - mh) / 2);
  g.fillStyle = 'rgba(90,78,60,0.28)';
  g.fillRect(ox - 2, oy - 2, mw + 4, mh + 4);
  g.fillStyle = 'rgba(206,190,150,0.9)';
  g.fillRect(ox - 1, oy - 1, mw + 2, mh + 2);
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const c = map.cells[y * map.width + x];
      if (c === 'wall') continue;
      g.fillStyle = (x * 7 + y * 3) % 5 === 0 ? '#6c5e48' : PENCIL;
      g.fillRect(ox + x * sc, oy + y * sc, sc, sc);
    }
  }
  const mark = (rx: number, ry: number, r: number, color: string, cross = false): void => {
    g.fillStyle = color;
    if (cross) {
      for (let i = -r; i <= r; i++) {
        g.fillRect(ox + Math.round(rx * sc) + i, oy + Math.round(ry * sc) + i, 1, 1);
        g.fillRect(ox + Math.round(rx * sc) + i, oy + Math.round(ry * sc) - i, 1, 1);
      }
      return;
    }
    for (let a = 0; a < Math.PI * 2 * 0.9; a += 0.1) {
      g.fillRect(ox + Math.round(rx * sc + Math.cos(a) * r), oy + Math.round(ry * sc + Math.sin(a) * (r * 0.8)), 1, 1);
    }
  };
  const store = map.rooms.find((r) => r.kind === 'storeroom');
  if (store) mark((store.x0 + store.x1 + 1) / 2, (store.y0 + store.y1 + 1) / 2, 6 + sc, RED);
  const well = map.rooms.find((r) => r.kind === 'well');
  if (well) mark((well.x0 + well.x1 + 1) / 2, (well.y0 + well.y1 + 1) / 2, 3, INK, true);
}

export function drawReading(g: G, w: number, h: number, state: SimState, touch: boolean): void {
  const r = state.reading;
  if (!r) return;
  g.fillStyle = 'rgba(4,2,1,0.78)';
  g.fillRect(0, 0, w, h);
  const pw = Math.min(w - 16, r.map ? 252 : 236);
  const maxChars = Math.floor((pw - 20) / 6);
  const nLines = r.lines.reduce((n, l) => n + (l === '' ? 1 : wrapText(l, maxChars).length), 0);
  const ph = Math.min(h - 28, r.map ? 160 : 58 + nLines * 10);
  const px = Math.floor((w - pw) / 2);
  const py = Math.floor((h - ph) / 2) - 3;
  g.fillStyle = 'rgba(0,0,0,0.5)';
  g.fillRect(px + 3, py + 3, pw, ph);
  g.drawImage(cached(pw, ph, r.map ? 0x3a9 : 0x71d + r.title.length), px, py);

  drawDisplay(g, r.title, px + 10, py + 8, { scale: 1, color: RED, shadow: null, align: 'left' });
  g.fillStyle = 'rgba(138,42,28,0.55)';
  g.fillRect(px + 10, py + 22, Math.min(pw - 20, 6 * r.title.length + 20), 1);
  let y = py + 28;
  if (r.map) {
    const bh = Math.max(24, ph - 28 - 3 * 10 - 18);
    sketchMap(g, state, px + 10, y, pw - 20, bh);
    y += bh + 5;
  }
  for (const raw of r.lines) {
    for (const line of raw === '' ? [''] : wrapText(raw, maxChars)) {
      if (y > py + ph - 20) break;
      drawText(g, line, px + 10, y, INK, 1);
      y += 10;
    }
  }
  const hint = touch ? 'TAP TO PUT IT BACK' : 'E: PUT IT BACK';
  drawText(g, hint, px + pw - textWidth(hint, 1) - 10, py + ph - 12, PENCIL, 1);
}

export function drawSearchBar(g: G, w: number, h: number, state: SimState): void {
  const s = state.search;
  if (!s) return;
  const k = 1 - Math.max(0, s.t) / s.total;
  const bw = 54;
  const x = Math.floor((w - bw) / 2);
  const y = Math.floor(h * 0.6);
  const label = 'SEARCHING';
  drawText(g, label, Math.floor((w - textWidth(label, 1)) / 2), y - 11, '#d8c9a0', 1, '#120a05');
  g.fillStyle = '#120a05';
  g.fillRect(x - 2, y - 2, bw + 4, 7);
  g.fillStyle = '#4a3622';
  g.fillRect(x, y, bw, 3);
  g.fillStyle = '#d8a850';
  g.fillRect(x, y, Math.round(bw * k), 3);
  g.fillStyle = '#7a4a1c';
  g.fillRect(x, y + 2, Math.round(bw * k), 1);
}
