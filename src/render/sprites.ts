import { hexRgb, PAL } from './palette';

export type RGB = [number, number, number];

export interface Bitmap {
  w: number;
  h: number;
  /** Row-major; null = transparent. */
  px: (RGB | null)[];
}

const KEY: Record<string, RGB> = {
  o: hexRgb('#0d0705'),
  s: hexRgb(PAL.canvas1),
  S: hexRgb(PAL.canvas0),
  t: hexRgb(PAL.canvas2),
  k: hexRgb(PAL.skin1),
  K: hexRgb(PAL.skin0),
  h: hexRgb(PAL.skin2),
  H: hexRgb(PAL.skin3),
  m: hexRgb(PAL.steel1),
  M: hexRgb(PAL.steel0),
  n: hexRgb(PAL.steel2),
  N: hexRgb(PAL.steel3),
  l: hexRgb(PAL.lens),
  r: hexRgb(PAL.lensRim),
  a: hexRgb(PAL.wood0),
  b: hexRgb(PAL.wood1),
  c: hexRgb(PAL.wood2),
  d: hexRgb(PAL.wood3),
  e: hexRgb(PAL.root0),
  f: hexRgb(PAL.root1),
  g: hexRgb(PAL.root2),
  w: hexRgb(PAL.wire),
  p: hexRgb('#2b3a1c'),
  P: hexRgb('#5c7a2e'),
  q: hexRgb('#b79a52'),
  Q: hexRgb('#6c5a2a'),
  y: hexRgb('#d8a850'),
  u: hexRgb('#d9cfa8'),
  z: hexRgb('#8a2a1c'),
  j: hexRgb('#8f8a70'),
  i: hexRgb('#2a2620'),
  L: hexRgb('#9a5c35'),
  C: hexRgb('#74421f'),
  D: hexRgb('#43241a'),
  V: hexRgb('#5f7a35'),
  W: hexRgb('#aeb884'),
};

export function bitmapFromRows(rows: string[]): Bitmap {
  const h = rows.length;
  const w = rows[0]!.length;
  const px: (RGB | null)[] = [];
  for (const row of rows) {
    if (row.length !== w) throw new Error(`sprite row width ${row.length} != ${w}: "${row}"`);
    for (const ch of row) px.push(KEY[ch] ?? null);
  }
  return { w, h, px };
}

/** Tiny shape rasteriser so the hand sprites can be drawn as shapes, then inked with an outline. */
export class Canvas {
  readonly g: string[][];
  constructor(readonly w: number, readonly h: number) {
    this.g = Array.from({ length: h }, () => Array<string>(w).fill('.'));
  }
  set(x: number, y: number, c: string): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.g[y]![x] = c;
  }
  get(x: number, y: number): string {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.g[y]![x]! : '.';
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: string): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: string): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, c);
      }
    }
  }
  poly(pts: [number, number][], c: string): void {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i]!;
        const [bx, by] = pts[(i + 1) % pts.length]!;
        if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        for (let x = Math.round(xs[i]!); x <= Math.round(xs[i + 1]!) - 1; x++) this.set(x, y, c);
      }
    }
  }
  /** Ink a 1px outline around everything drawn. */
  ink(): void {
    const filled = this.g.map((r) => r.map((c) => c !== '.'));
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (filled[y]![x]) continue;
        const n = (dx: number, dy: number) => filled[y + dy]?.[x + dx] === true;
        if (n(1, 0) || n(-1, 0) || n(0, 1) || n(0, -1)) this.g[y]![x] = 'o';
      }
    }
  }
  toBitmap(): Bitmap {
    return bitmapFromRows(this.g.map((r) => r.join('')));
  }
}

export const CANTEEN = bitmapFromRows([
  '....ooooo...',
  '....onNno...',
  '...ooMMMoo..',
  '..ottsssSSo.',
  '.ottsssssSSo',
  '.otsssssssSo',
  '.otsssSssSSo',
  '.otsssssssSo',
  '.otssssssSSo',
  '.osssssssSSo',
  '.osssssSSSSo',
  '..osSSSSSSo.',
  '...oooooooo.',
]);

function buildCrate(): Bitmap {
  const W = 30;
  const rows: string[] = [];
  const top = (y: number) => {
    const inset = 4 - y;
    return '.'.repeat(inset) + 'a' + (y === 0 ? 'd'.repeat(W - inset * 2 - 2) : 'c'.repeat(W - inset * 2 - 2)) + 'a' + '.'.repeat(inset);
  };
  rows.push(top(1).padEnd(W, '.').slice(0, W));
  rows.push(top(2));
  rows.push(top(3));
  rows.push('a' + 'd'.repeat(W - 2) + 'a');
  for (let y = 0; y < 17; y++) {
    let r = '';
    for (let x = 0; x < W; x++) {
      let c = 'b';
      if (x === 0 || x === W - 1) c = 'a';
      else if (x === 1 || x === W - 2) c = y % 5 === 0 ? 'a' : 'c';
      else if (y % 6 === 5) c = 'a'; // plank gap
      else if (y % 6 === 0) c = 'c'; // plank lit edge
      else if ((x * 5 + y * 3) % 17 === 0) c = 'a'; // grain
      if (x >= 4 && x <= 25 && y >= 6 && y <= 8 && (x % 3 !== 0)) c = 'd'; // stencil smear
      if ((x === 3 || x === W - 4) && (y === 1 || y === 14)) c = 'n';
      r += c;
    }
    rows.push(r);
  }
  rows.push('a'.repeat(W));
  return bitmapFromRows(rows);
}
export const CRATE = buildCrate();

function buildRoots(): Bitmap {
  const w = 14;
  const h = 36;
  const grid: string[][] = Array.from({ length: h }, () => Array<string>(w).fill('.'));
  const strands = [
    { x: 3, drift: 0.2, len: 30, thick: 2 },
    { x: 8, drift: 1.7, len: 36, thick: 3 },
    { x: 11, drift: 3.1, len: 24, thick: 1 },
  ];
  for (const s of strands) {
    let x = s.x;
    for (let y = 0; y < s.len; y++) {
      const wob = Math.sin(y * 0.33 + s.drift);
      if (wob > 0.7) x += 1;
      else if (wob < -0.7) x -= 1;
      const t = y < s.len * 0.5 ? s.thick : Math.max(1, s.thick - 1);
      for (let k = 0; k < t; k++) {
        const px = Math.max(0, Math.min(w - 1, x + k));
        grid[y]![px] = k === 0 ? 'f' : y % 4 === 0 ? 'g' : 'f';
      }
      if (x - 1 >= 0 && grid[y]![x - 1] === '.') grid[y]![x - 1] = 'e';
      const px2 = Math.min(w - 1, x + t);
      if (grid[y]![px2] === '.') grid[y]![px2] = 'e';
    }
  }
  return bitmapFromRows(grid.map((r) => r.join('')));
}
export const ROOTS = buildRoots();

function buildAmmo(): Bitmap {
  const c = new Canvas(18, 11);
  c.poly([[1, 4], [16, 3], [17, 9], [2, 10]], 'S');
  c.rect(3, 4, 14, 5, 't');
  c.rect(2, 8, 15, 9, 'a');
  // brass rounds peeking out of the rag
  for (let x = 4; x < 15; x += 3) {
    c.rect(x, 1, x + 1, 4, 'r');
    c.set(x, 0, 'N');
    c.set(x + 1, 1, 'l');
  }
  c.rect(7, 4, 8, 10, 'b');
  c.ink();
  return c.toBitmap();
}

function buildBar(): Bitmap {
  const c = new Canvas(30, 9);
  c.poly([[1, 6], [26, 2], [28, 4], [3, 8]], 'm');
  c.rect(4, 5, 24, 5, 'N');
  c.rect(5, 6, 24, 6, 'n');
  c.poly([[24, 1], [29, 0], [29, 3], [26, 4]], 'm');
  c.rect(1, 6, 3, 8, 'M');
  c.set(10, 6, 'a');
  c.set(16, 5, 'a');
  c.ink();
  return c.toBitmap();
}

function buildMedkit(): Bitmap {
  const c = new Canvas(16, 12);
  c.rect(1, 2, 14, 10, 'S');
  c.rect(1, 2, 14, 3, 't');
  c.rect(1, 10, 14, 10, 'M');
  c.rect(6, 4, 9, 9, 'H');
  c.rect(4, 6, 11, 7, 'H');
  c.rect(7, 5, 8, 8, 'e');
  c.rect(5, 6, 10, 7, 'e');
  c.rect(1, 2, 1, 10, 'a');
  c.ink();
  return c.toBitmap();
}

function buildMat(): Bitmap {
  const c = new Canvas(46, 12);
  c.poly([[3, 3], [43, 2], [45, 9], [1, 10]], 'b');
  for (let x = 4; x < 44; x += 3) c.rect(x, 3 + (x % 2), x, 9, 'a');
  for (let y = 4; y < 10; y += 2) for (let x = 3; x < 44; x++) if ((x + y) % 7 === 0) c.set(x, y, 'c');
  c.rect(2, 9, 44, 10, 'a');
  c.ink();
  return c.toBitmap();
}

export const AMMO = buildAmmo();
export const BAR = buildBar();
export const MEDKIT = buildMedkit();
export const MAT = buildMat();
