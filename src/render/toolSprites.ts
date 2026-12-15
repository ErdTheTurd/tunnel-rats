import type { SignKind } from '../game/types';
import { type Bitmap, Canvas } from './sprites';

/** Hand-built pixel art for the shovel, brush, buried mounds, spider-hole lids, signs and the spike pit. */

function line(c: Canvas, x0: number, y0: number, x1: number, y1: number, ch: string, thick = 1): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps);
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    c.set(x, y, ch);
    if (thick > 1) {
      c.set(x + 1, y, ch);
      if (thick > 2) c.set(x, y + 1, ch);
    }
  }
}

function hash(x: number, y: number, s = 0): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function made(w: number, h: number, draw: (c: Canvas) => void): Bitmap {
  const c = new Canvas(w, h);
  draw(c);
  c.ink();
  return c.toBitmap();
}

// ---------------------------------------------------------------- pack icons

export function shovelIcon(c: Canvas): void {
  // long ash handle with a D grip at the top, a rounded steel blade at the foot
  line(c, 3, 2, 10, 9, 'b', 2);
  line(c, 3, 1, 10, 8, 'c');
  line(c, 4, 3, 11, 10, 'a');
  line(c, 1, 1, 4, 4, 'a', 2);
  line(c, 1, 3, 1, 1, 'd');
  c.poly([[9, 8], [13, 7], [15, 11], [12, 14], [9, 13], [8, 10]], 'n');
  c.poly([[10, 9], [13, 8], [14, 11], [12, 13], [10, 12]], 'm');
  line(c, 10, 9, 8, 11, 'N');
  line(c, 9, 12, 12, 14, 'N');
  line(c, 12, 14, 15, 11, 'M');
  c.set(11, 9, 'N');
  c.set(10, 8, 'd');
}

export function brushIcon(c: Canvas, uses = 0): void {
  // scrub brush: a turned wooden handle, a tin ferrule, and a block of coarse bristles that wears down
  line(c, 2, 14, 8, 8, 'b', 2);
  line(c, 2, 13, 7, 8, 'c');
  line(c, 3, 14, 8, 9, 'a');
  line(c, 8, 8, 10, 6, 'm', 2);
  line(c, 9, 8, 10, 7, 'N');
  const long = Math.max(1, 4 - uses);
  c.poly([[9, 6], [10 + long * 0.5, 6 - long], [15, 4 - long + 4], [13, 8]], 'q');
  for (let i = 0; i < 4; i++) line(c, 10 + i, 5 - Math.min(long, 3) + (i & 1), 11 + i, 7, i & 1 ? 'Q' : 'u');
  c.set(14, 7, 'Q');
}

// ---------------------------------------------------------------- floor and wall pieces

/** A low mound of fresh clay with the end of a board or a rag showing. */
function mound(c: Canvas): void {
  c.poly([[0, 12], [3, 8], [7, 5], [11, 4], [15, 5], [19, 8], [22, 12]], 'L');
  c.poly([[3, 12], [6, 8], [10, 6], [13, 7], [11, 12]], 'C');
  c.poly([[13, 12], [14, 7], [17, 7], [20, 12]], 'D');
  c.rect(0, 12, 22, 13, 'D');
  for (const [x, y] of [[6, 7], [12, 5], [16, 9], [9, 10], [4, 10]] as const) c.set(x, y, 'j');
  line(c, 14, 6, 17, 2, 'b', 2);
  c.set(17, 2, 'c');
  c.set(8, 4, 'L');
  c.set(10, 3, 'L');
}

/** A bamboo lid with leaves woven on, set into the wall over a hole. Closed, and knocked aside. */
function lid(c: Canvas): void {
  c.ellipse(9, 8, 8.5, 7.5, 'b');
  c.ellipse(9, 8, 6.8, 5.8, 'a');
  for (let x = 3; x <= 15; x += 2) line(c, x, 3, x, 13, x % 4 === 3 ? 'c' : 'b');
  line(c, 1, 8, 17, 8, 'd');
  for (const [x, y, ch] of [[4, 4, 'p'], [6, 6, 'P'], [10, 3, 'p'], [12, 6, 'V'], [8, 9, 'p'], [13, 10, 'P'], [5, 11, 'V'], [9, 12, 'p'], [3, 8, 'V'], [14, 8, 'p'], [8, 6, 'L'], [11, 9, 'C']] as const) {
    c.set(x, y, ch);
    c.set(x + 1, y, ch === 'P' ? 'p' : ch);
  }
}

function lidOff(c: Canvas): void {
  c.ellipse(9, 6, 8, 3, 'b');
  c.ellipse(9, 6, 6.2, 2, 'a');
  for (let x = 4; x <= 14; x += 2) line(c, x, 4, x, 8, 'c');
  for (const [x, y] of [[5, 5], [9, 4], [12, 6], [7, 7]] as const) c.set(x, y, 'p');
  c.rect(0, 9, 18, 9, 'D');
}

function brushHandle(c: Canvas): void {
  line(c, 1, 12, 9, 4, 'b', 2);
  line(c, 1, 11, 8, 4, 'c');
  line(c, 2, 12, 9, 5, 'a');
  c.set(9, 4, 'u');
  c.set(10, 3, 'u');
  c.set(8, 3, 'u');
}

function brushHead(c: Canvas): void {
  c.poly([[1, 9], [2, 3], [10, 2], [12, 9]], 'q');
  for (let i = 0; i < 5; i++) line(c, 2 + i * 2, 3, 2 + i * 2, 8 + (i & 1), i & 1 ? 'Q' : 'u');
  c.rect(1, 9, 12, 10, 'b');
  c.rect(1, 10, 12, 10, 'd');
  c.set(5, 11, 'u');
  c.set(8, 12, 'c');
}

export const TOOL_ART = {
  brushHandle: made(13, 14, brushHandle),
  brushHead: made(14, 14, brushHead),
  mound: made(23, 14, mound),
  lid: made(19, 17, lid),
  lidOff: made(19, 10, lidOff),
};

// ---------------------------------------------------------------- signs

const W = 22;
const H = 14;

/** A weathered plank with nail heads, with the marking painted on it. */
function plank(c: Canvas): void {
  c.rect(0, 1, W - 1, H - 2, 'b');
  c.rect(0, 1, W - 1, 1, 'c');
  c.rect(0, H - 2, W - 1, H - 2, 'd');
  c.rect(0, 1, 0, H - 2, 'c');
  c.rect(W - 1, 1, W - 1, H - 2, 'd');
  for (let x = 2; x < W - 2; x += 5) c.set(x, 3 + (x % 3), 'a');
  c.set(2, 3, 'i');
  c.set(W - 3, 3, 'i');
  c.set(2, H - 4, 'i');
  c.set(W - 3, H - 4, 'i');
}

/** An arrow 12 px across, pointing at one of eight headings from the viewer's forward (up). */
function arrow(c: Canvas, oct: number, ch: string, edge: string): void {
  const cx = 11;
  const cy = 7;
  const a = (oct * Math.PI) / 4;
  const ux = Math.sin(a);
  const uy = -Math.cos(a);
  const px = -uy;
  const py = ux;
  const len = oct % 2 ? 4.6 : 5.2;
  line(c, Math.round(cx - ux * len), Math.round(cy - uy * len), Math.round(cx + ux * (len - 1)), Math.round(cy + uy * (len - 1)), ch, 2);
  const tipX = cx + ux * (len + 0.6);
  const tipY = cy + uy * (len + 0.6);
  for (const s of [-1, 1]) {
    const bx = tipX - ux * 3.4 + px * s * 2.8;
    const by = tipY - uy * 3.4 + py * s * 2.8;
    line(c, Math.round(tipX), Math.round(tipY), Math.round(bx), Math.round(by), ch, 2);
  }
  c.set(Math.round(tipX), Math.round(tipY), edge);
}

function symbol(c: Canvas, kind: SignKind, oct: number): void {
  switch (kind) {
    case 'exit':
      arrow(c, oct, 'W', 'u');
      break;
    case 'objective': {
      arrow(c, oct, 'z', 'y');
      c.set(4, 4, 'y');
      break;
    }
    case 'trap':
      line(c, 6, 3, 15, 10, 'z', 2);
      line(c, 15, 3, 6, 10, 'z', 2);
      c.set(4, 6, 'y');
      c.set(17, 6, 'y');
      break;
    case 'water':
      for (const y of [4, 7, 10]) for (let x = 3; x < 19; x++) if (((x >> 1) + (y >> 1)) % 2 === 0) c.set(x, y + (x % 2), 'l');
      break;
    case 'store':
      c.rect(5, 4, 16, 10, 'W');
      c.rect(6, 5, 15, 9, 'b');
      c.rect(5, 7, 16, 7, 'W');
      c.rect(10, 6, 11, 8, 'y');
      break;
    case 'aid':
      c.rect(9, 3, 12, 10, 'z');
      c.rect(6, 5, 15, 8, 'z');
      c.rect(10, 4, 11, 9, 'W');
      c.rect(7, 6, 14, 7, 'W');
      break;
  }
}

const cleanCache = new Map<string, Bitmap>();
const dirtyCache = new Map<string, Bitmap>();

function clean(kind: SignKind, oct: number): Bitmap {
  const key = `${kind}|${kind === 'exit' || kind === 'objective' ? oct : 0}`;
  let b = cleanCache.get(key);
  if (!b) {
    b = made(W, H, (c) => {
      plank(c);
      symbol(c, kind, oct);
    });
    cleanCache.set(key, b);
  }
  return b;
}

/** The board as it hangs: more clay hides it the dirtier it is, and the marking comes through as it is brushed. */
export function signBitmap(kind: SignKind, dirt: number, oct: number): Bitmap {
  const base = clean(kind, oct);
  if (dirt <= 0) return base;
  const step = Math.max(1, Math.ceil(dirt * 6));
  const key = `${kind}|${kind === 'exit' || kind === 'objective' ? oct : 0}|${step}`;
  let b = dirtyCache.get(key);
  if (b) return b;
  const cover = step / 6;
  const clay: [number, number, number][] = [[120, 78, 44], [96, 60, 34], [140, 94, 56], [74, 46, 26]];
  const px = base.px.slice();
  for (let y = 0; y < base.h; y++) {
    for (let x = 0; x < base.w; x++) {
      const i = y * base.w + x;
      const on = px[i];
      if (!on) continue;
      // a smooth-ish noise so the dirt clumps instead of speckling
      const n = (hash(x >> 1, y >> 1, 3) + hash(x, y, 9) * 0.5) / 1.5;
      const edge = x === 0 || y <= 1 || x === base.w - 1 || y >= base.h - 2;
      const t = Math.min(1, cover * (edge ? 0.85 : 1.1));
      if (n < t) px[i] = clay[Math.floor(hash(x, y, 5) * clay.length)]!;
    }
  }
  b = { w: base.w, h: base.h, px };
  dirtyCache.set(key, b);
  return b;
}

export const SIGN_WIDTH = 0.2;

// ---------------------------------------------------------------- the pit

/** A view up out of a punji pit: bamboo stakes in the dark, leaves and a ring of light above. Drawn by the renderer. */
export function drawPit(g: CanvasRenderingContext2D, w: number, h: number, t: number, reduced: boolean): void {
  // t in 0..1 through the fall's second half; the stakes stay still, the light settles
  g.fillStyle = '#080403';
  g.fillRect(0, 0, w, h);
  const cx = w / 2;
  const topY = h * 0.1;
  // clay walls of the shaft, drawn as banded rows narrowing to the mouth
  for (let y = 0; y < h; y++) {
    const k = y / h;
    const half = w * (0.18 + k * 0.5);
    for (let x = 0; x < w; x += 2) {
      const d = Math.abs(x - cx);
      if (d < half) continue;
      const n = hash(x >> 1, y >> 1, 11);
      const shade = 0.22 + k * 0.5 + n * 0.18;
      g.fillStyle = `rgb(${Math.floor(120 * shade)},${Math.floor(74 * shade)},${Math.floor(42 * shade)})`;
      g.fillRect(x, y, 2, 1);
    }
  }
  // the lit mouth: leaves around it
  const mouth = Math.max(10, w * 0.17);
  for (let y = 0; y < topY + mouth * 0.9; y++) {
    for (let x = cx - mouth - 6; x < cx + mouth + 6; x += 1) {
      const dx = (x - cx) / mouth;
      const dy = (y - topY) / (mouth * 0.7);
      const r = dx * dx + dy * dy;
      if (r < 1) {
        const k = 0.75 + hash(x, y, 2) * 0.2;
        g.fillStyle = `rgb(${Math.floor(170 * k)},${Math.floor(158 * k)},${Math.floor(112 * k)})`;
        g.fillRect(x, y, 1, 1);
      } else if (r < 1.5 && hash(x >> 1, y >> 1, 4) > 0.5) {
        g.fillStyle = hash(x, y, 7) > 0.5 ? '#3b4a1f' : '#58702a';
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  // stakes: a forest of fire-hardened bamboo points
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    const baseY = h - 4 - r * (h * 0.09);
    const scale = 1 - r * 0.22;
    const count = 7 + r * 2;
    for (let i = 0; i < count; i++) {
      const x = Math.round(((i + 0.5 + (hash(i, r, 21) - 0.5) * 0.5) / count) * w);
      const hh = Math.round((h * 0.34 + hash(i, r, 33) * h * 0.1) * scale);
      const half = Math.max(3, Math.round(6 * scale));
      for (let y = 0; y < hh; y++) {
        const taper = Math.max(0, 1 - Math.max(0, y - hh * 0.5) / (hh * 0.5));
        const hw = Math.max(0, Math.round(half * (y > hh * 0.5 ? taper : 1)));
        const yy = Math.round(baseY - y);
        for (let dx = -hw; dx <= hw; dx++) {
          const edge = Math.abs(dx) === hw;
          const lit = dx < -hw * 0.3;
          let col = lit ? '#a8955a' : edge ? '#2e200c' : '#6b5528';
          if (y > hh * 0.86) col = lit ? '#d8c892' : '#9a8548';
          if (y % 11 === 0 && !edge) col = '#3e2d12';
          g.fillStyle = col;
          g.fillRect(x + dx, yy, 1, 1);
        }
      }
      if (r === 0 && i % 3 === 1 && !reduced) {
        g.fillStyle = '#7a1f16';
        g.fillRect(x - 1, Math.round(baseY - hh * 0.8), 2, 3);
      }
    }
  }
  // the light dims as the player gets to their feet
  g.fillStyle = `rgba(8,4,3,${(0.5 * Math.max(0, t - 0.6) / 0.4).toFixed(2)})`;
  g.fillRect(0, 0, w, h);
}

const BRUSH_CACHE = new Map<number, Bitmap>();
/** The brush icon with its bristles worn down by `uses` signs. */
export function brushBitmap(uses: number): Bitmap {
  let b = BRUSH_CACHE.get(uses);
  if (!b) {
    const c = new Canvas(16, 16);
    brushIcon(c, uses);
    c.ink();
    b = c.toBitmap();
    BRUSH_CACHE.set(uses, b);
  }
  return b;
}
