import { hexRgb, PAL } from './palette';

export const TEX_W = 64;
const N = TEX_W;

type RGB = [number, number, number];

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tileable value noise with `period` lattice cells across the texture. */
function noiseField(seed: number, period: number): Float32Array {
  const r = rng(seed);
  const lat = new Float32Array(period * period);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const out = new Float32Array(N * N);
  const step = N / period;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const gx = x / step;
      const gy = y / step;
      const x0 = Math.floor(gx) % period;
      const y0 = Math.floor(gy) % period;
      const x1 = (x0 + 1) % period;
      const y1 = (y0 + 1) % period;
      let fx = gx - Math.floor(gx);
      let fy = gy - Math.floor(gy);
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      const a = lat[y0 * period + x0]!;
      const b = lat[y0 * period + x1]!;
      const c = lat[y1 * period + x0]!;
      const d = lat[y1 * period + x1]!;
      out[y * N + x] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    }
  }
  return out;
}

const wrap = (v: number) => ((v % N) + N) % N;

class Tex {
  readonly data = new Uint8ClampedArray(N * N * 4);
  set(x: number, y: number, c: RGB): void {
    const i = (wrap(y) * N + wrap(x)) * 4;
    this.data[i] = c[0];
    this.data[i + 1] = c[1];
    this.data[i + 2] = c[2];
    this.data[i + 3] = 255;
  }
  get(x: number, y: number): RGB {
    const i = (wrap(y) * N + wrap(x)) * 4;
    return [this.data[i]!, this.data[i + 1]!, this.data[i + 2]!];
  }
}

const RAMP_CLAY: RGB[] = [PAL.lat1, PAL.lat2, PAL.lat3, PAL.lat4, PAL.lat5, PAL.lat6].map(hexRgb) as RGB[];

function ramp(r: RGB[], t: number, x: number, y: number): RGB {
  const n = r.length - 1;
  const f = Math.max(0, Math.min(0.999, t)) * n;
  const i0 = f | 0;
  const frac = f - i0;
  const th = (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
  return frac > th ? r[i0 + 1]! : r[i0]!;
}

/**
 * Clods of packed laterite: two octaves of blobby noise, embossed from the
 * upper left so lumps catch light, banded into a 6-step brick-red ramp.
 */
function clayBase(t: Tex, seed: number, bias = 0): void {
  const big = noiseField(seed, 4);
  const mid = noiseField(seed + 11, 8);
  const small = noiseField(seed + 23, 16);
  const h = new Float32Array(N * N);
  for (let i = 0; i < h.length; i++) h[i] = big[i]! * 0.45 + mid[i]! * 0.4 + small[i]! * 0.15;
  const at = (x: number, y: number) => h[wrap(y) * N + wrap(x)]!;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const emboss = (at(x - 1, y - 1) - at(x + 1, y + 1)) * 2.0;
      // Faint bedding: gently tilted strata every ~13px
      const strata = Math.sin((y + x * 0.12) * ((Math.PI * 2) / 16)) > 0.86 ? -0.1 : 0;
      const v = 0.12 + (at(x, y) - 0.5) * 1.5 + emboss * 0.55 + strata + bias;
      t.set(x, y, ramp(RAMP_CLAY, 0.18 + v * 0.62, x, y));
    }
  }
}

function pebbles(t: Tex, seed: number, count: number): void {
  const r = rng(seed);
  const lit = hexRgb(PAL.lat4);
  const mid = hexRgb(PAL.lat2);
  const dark = hexRgb(PAL.lat0);
  for (let i = 0; i < count; i++) {
    const x = (r() * N) | 0;
    const y = (r() * N) | 0;
    const w = 2 + ((r() * 2) | 0);
    t.set(x, y + 2, dark);
    t.set(x + 1, y + 2, dark);
    t.set(x + w, y + 1, dark);
    for (let dx = 0; dx < w; dx++) {
      t.set(x + dx, y, lit);
      t.set(x + dx, y + 1, mid);
    }
  }
}

/** Short curved pick gouges in sets of three, each with a lit upper lip. */
function toolMarks(t: Tex, seed: number, sets: number): void {
  const r = rng(seed);
  const dark = hexRgb(PAL.lat0);
  const shadow = hexRgb(PAL.lat1);
  const lip = hexRgb(PAL.lat6);
  for (let s = 0; s < sets; s++) {
    const ox = (r() * N) | 0;
    const oy = (r() * N) | 0;
    const len = 7 + ((r() * 5) | 0);
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < len; i++) {
        const x = ox + i + k * 4;
        const y = oy + ((i * 0.55) | 0) - k * 2 + (i > len - 3 ? 1 : 0);
        t.set(x, y, dark);
        t.set(x, y + 1, shadow);
        if (i % 2 === 0) t.set(x, y - 1, lip);
      }
    }
  }
}

function damp(t: Tex, cx: number, cy: number, rw: number, rh: number, moss: boolean): void {
  const wet0 = hexRgb(PAL.wet0);
  const wet1 = hexRgb(PAL.wet1);
  const m0 = hexRgb(PAL.moss0);
  const m1 = hexRgb(PAL.moss1);
  for (let y = cy - rh - 2; y <= cy + rh + 2; y++) {
    for (let x = cx - rw - 2; x <= cx + rw + 2; x++) {
      const dx = (x - cx) / rw;
      const dy = (y - cy) / rh;
      const d = dx * dx + dy * dy;
      if (d > 1.15) continue;
      const edge = d > 0.78;
      const th = (BAYER4[wrap(y) & 3]![wrap(x) & 3]! + 0.5) / 16;
      if (edge) {
        if (th > 0.55) t.set(x, y, moss && dy > 0 ? m0 : wet1);
      } else {
        t.set(x, y, dy > 0.2 ? wet0 : wet1);
        if (moss && dy > 0.35 && th > 0.7) t.set(x, y, m1);
      }
    }
  }
  // streak running down from the patch
  for (let y = cy + rh; y < cy + rh + 14; y++) {
    if ((y & 1) === 0 || y < cy + rh + 8) t.set(cx + ((y - cy) >> 3), y, wet0);
  }
}

function rootLine(t: Tex, x0: number, y0: number, len: number, drift: number, thick: boolean): void {
  const core = hexRgb(PAL.root2);
  const body = hexRgb(PAL.root1);
  const edge = hexRgb(PAL.root0);
  let x = x0;
  for (let i = 0; i < len; i++) {
    const y = y0 + i;
    x += Math.sin(i * 0.37 + drift) > 0.55 ? 1 : Math.sin(i * 0.37 + drift) < -0.55 ? -1 : 0;
    t.set(x - 1, y, edge);
    t.set(x + 1, y, edge);
    t.set(x, y, i % 3 === 0 ? core : body);
    if (thick) {
      t.set(x + 1, y, body);
      t.set(x + 2, y, edge);
    }
  }
}

function roots(t: Tex): void {
  rootLine(t, 12, 0, 64, 0.4, true);
  rootLine(t, 46, 0, 64, 2.1, false);
  rootLine(t, 29, 4, 40, 4.2, false);
  // fine side tendrils
  const body = hexRgb(PAL.root1);
  const edge = hexRgb(PAL.root0);
  for (let i = 0; i < 10; i++) {
    t.set(14 + i, 20 + (i >> 1), body);
    t.set(14 + i, 21 + (i >> 1), edge);
    t.set(40 - i, 34 + (i >> 1), body);
    t.set(40 - i, 35 + (i >> 1), edge);
  }
}

/** A squared timber post with a cap beam, grain lines, knots and nail heads. */
function timber(t: Tex): void {
  const c0 = hexRgb(PAL.wood0);
  const c1 = hexRgb(PAL.wood1);
  const c2 = hexRgb(PAL.wood2);
  const c3 = hexRgb(PAL.wood3);
  const postL = 22;
  const postR = 41;
  for (let y = 0; y < N; y++) {
    for (let x = postL; x <= postR; x++) {
      let c = c1;
      if (x === postL || x === postR) c = c0;
      else if (x === postL + 1) c = c3;
      else if (x === postR - 1) c = c0;
      else if ((x + (y >> 4)) % 5 === 0) c = c2;
      else if ((x * 3 + (y >> 3)) % 7 === 0) c = c0;
      t.set(x, y, c);
    }
  }
  for (let x = 0; x < N; x++) {
    for (let y = 0; y < 9; y++) {
      let c = c1;
      if (y === 0 || y === 8) c = c0;
      else if (y === 1) c = c3;
      else if (y === 2 || y === 5) c = c2;
      if (x === 0 || x === N - 1) c = c0;
      t.set(x, y, c);
    }
  }
  // knots + nails
  for (const [kx, ky] of [[29, 26], [35, 47]] as const) {
    t.set(kx, ky, c0);
    t.set(kx + 1, ky, c0);
    t.set(kx - 1, ky + 1, c0);
    t.set(kx, ky + 1, c3);
    t.set(kx + 1, ky + 1, c0);
    t.set(kx, ky + 2, c0);
  }
  t.set(27, 4, c3);
  t.set(36, 4, c3);
  t.set(27, 5, c0);
  t.set(36, 5, c0);
  // clay crumbs spilling down against the post
  const lat3 = hexRgb(PAL.lat3);
  for (let y = 9; y < 64; y += 7) {
    t.set(postL - 1, y, lat3);
    t.set(postR + 1, y + 3, lat3);
  }
}

/** An iron grate that dropped out of the roof: square bars, a cross strap, rust, and a dark gap behind. */
function grate(t: Tex): void {
  const s0 = hexRgb(PAL.steel0);
  const s1 = hexRgb(PAL.steel1);
  const s2 = hexRgb(PAL.steel2);
  const s3 = hexRgb(PAL.steel3);
  const rust = hexRgb(PAL.rust);
  const gap = hexRgb('#0c0906');
  const gap2 = hexRgb('#1a130d');
  const r = rng(97);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const bx = x % 10;
      const bar = bx >= 3 && bx <= 6;
      const frame = y < 5 || y >= N - 4 || x < 4 || x >= N - 4;
      const strap = (y >= 20 && y < 25) || (y >= 42 && y < 47);
      let c = (x * 3 + y) % 11 === 0 ? gap2 : gap;
      if (bar) c = bx === 3 ? s0 : bx === 4 ? s3 : bx === 5 ? s2 : s0;
      if (strap) c = y % 5 === 0 ? s0 : y % 5 === 1 ? s3 : y % 5 === 4 ? s0 : s1;
      if (frame) c = x % 6 === 0 || y === 0 ? s0 : y < 2 || x < 5 ? s3 : s1;
      if ((bar || strap || frame) && r() > 0.93) c = rust;
      t.set(x, y, c);
    }
  }
  for (const gx of [12, 31, 50]) {
    for (const gy of [22, 44]) {
      t.set(gx, gy, s3);
      t.set(gx + 1, gy, s0);
    }
  }
}

/** Wood or bamboo hatch set in a rough timber frame; `locked` adds an iron hasp, bar and padlock. */
function hatch(t: Tex, kind: 'wood' | 'bamboo', locked: boolean): void {
  const f0 = hexRgb(PAL.wood0);
  const f1 = hexRgb(PAL.wood1);
  const f2 = hexRgb(PAL.wood2);
  const f3 = hexRgb(PAL.wood3);
  const lat1 = hexRgb(PAL.lat1);
  const lat2 = hexRgb(PAL.lat2);
  const r = rng(kind === 'wood' ? 91 : 93);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const inner = x >= 6 && x < N - 6 && y >= 5 && y < N - 4;
      if (!inner) {
        // frame: squared timber with an inside bevel
        const edge = x < 2 || y < 2 || x >= N - 2 || y >= N - 2;
        const bevel = x === 5 || x === N - 6 || y === 4 || y === N - 5;
        t.set(x, y, edge ? f0 : bevel ? f0 : (x + y * 3) % 9 === 0 ? f2 : f1);
        continue;
      }
      if (kind === 'wood') {
        const plank = Math.floor((x - 6) / 10.4);
        const lx = (x - 6) % 10;
        let c = f1;
        if (lx === 0 || lx === 9) c = f0;
        else if (lx === 1) c = f3;
        else if ((x * 2 + y + plank * 11) % 13 === 0) c = f2;
        else if ((y + plank * 17) % 23 < 2) c = f2;
        t.set(x, y, c);
      } else {
        // bamboo: horizontal poles, a node ring every pole, pale lit top lip
        const pole = Math.floor((y - 5) / 8);
        const ly = (y - 5) % 8;
        const node = (x + pole * 19) % 29 < 2;
        const b0 = hexRgb('#3a3a1c');
        const b1 = hexRgb('#6b6a32');
        const b2 = hexRgb('#9a9a52');
        const b3 = hexRgb('#c2bd7a');
        let c = ly === 0 ? b0 : ly === 1 ? b3 : ly < 5 ? b2 : ly < 7 ? b1 : b0;
        if (node) c = b0;
        t.set(x, y, c);
      }
    }
  }
  if (kind === 'wood') {
    // two cross battens with nail heads
    for (const by of [16, 44]) {
      for (let x = 6; x < N - 6; x++) {
        t.set(x, by, f0);
        t.set(x, by + 1, f3);
        t.set(x, by + 2, f2);
        t.set(x, by + 3, f2);
        t.set(x, by + 4, f0);
      }
      for (const nx of [10, 20, 31, 42, 52]) {
        t.set(nx, by + 2, hexRgb(PAL.steel0));
        t.set(nx, by + 1, hexRgb(PAL.steel3));
      }
    }
  } else {
    // vine lashing at two columns
    const v0 = hexRgb(PAL.root0);
    const v1 = hexRgb(PAL.root2);
    for (const lx of [16, 47]) {
      for (let y = 5; y < N - 4; y++) {
        t.set(lx, y, v0);
        t.set(lx + 1, y, y % 4 < 2 ? v1 : hexRgb(PAL.root1));
        t.set(lx + 2, y, v0);
      }
    }
  }
  // pull rope loop
  const rope0 = hexRgb(PAL.root0);
  const rope1 = hexRgb(PAL.root2);
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    const x = 46 + Math.round(Math.cos(ang) * 4);
    const y = 32 + Math.round(Math.sin(ang) * 5);
    t.set(x, y, a % 3 === 0 ? rope1 : rope0);
  }
  if (locked) {
    const s0 = hexRgb(PAL.steel0);
    const s1 = hexRgb(PAL.steel1);
    const s2 = hexRgb(PAL.steel2);
    const s3 = hexRgb(PAL.steel3);
    const rust = hexRgb(PAL.rust);
    // cross bar resting in two brackets
    for (let x = 4; x < N - 4; x++) {
      t.set(x, 28, s0);
      t.set(x, 29, s3);
      t.set(x, 30, s2);
      t.set(x, 31, s1);
      t.set(x, 32, s0);
      if (r() > 0.85) t.set(x, 30, rust);
    }
    for (const bx of [8, N - 12]) {
      for (let y = 22; y < 39; y++) {
        t.set(bx, y, s0);
        t.set(bx + 1, y, s2);
        t.set(bx + 2, y, s1);
        t.set(bx + 3, y, s0);
      }
    }
    // padlock
    for (let y = 34; y < 46; y++) {
      for (let x = 28; x < 38; x++) {
        const edge = x === 28 || x === 37 || y === 34 || y === 45;
        t.set(x, y, edge ? s0 : y < 38 ? s3 : x < 32 ? s2 : s1);
      }
    }
    t.set(32, 40, s0);
    t.set(32, 41, s0);
    for (let y = 29; y < 34; y++) {
      t.set(30, y, s2);
      t.set(35, y, s2);
    }
    t.set(31, 28, s2);
    t.set(32, 27, s3);
    t.set(33, 27, s3);
    t.set(34, 28, s2);
  }
  // clay crumbs against the frame so it reads as set into earth
  for (let y = 4; y < N; y += 6) {
    t.set(2, y, lat1);
    t.set(N - 3, y + 2, lat2);
  }
}

/** Top face of a trapdoor lid: short planks, a rope pull, packed-earth crumbs. */
function makeLid(): Uint8ClampedArray {
  const t = new Tex();
  const f0 = hexRgb(PAL.wood0);
  const f1 = hexRgb(PAL.wood1);
  const f2 = hexRgb(PAL.wood2);
  const f3 = hexRgb(PAL.wood3);
  const c3 = hexRgb(PAL.lat3);
  const c2 = hexRgb(PAL.lat2);
  const r = rng(555);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const plank = Math.floor(y / 11);
      const ly = y % 11;
      let c = f1;
      if (ly === 0) c = f0;
      else if (ly === 1) c = f3;
      else if ((x * 3 + plank * 13 + ly) % 17 === 0) c = f2;
      else if (x % 29 === 0 && ly > 3) c = f0;
      if (x < 2 || x >= N - 2) c = f0;
      t.set(x, y, c);
    }
  }
  for (let i = 0; i < 90; i++) {
    const x = (r() * N) | 0;
    const y = (r() * N) | 0;
    t.set(x, y, r() > 0.5 ? c3 : c2);
  }
  for (let a = 0; a < 14; a++) {
    const ang = (a / 14) * Math.PI * 2;
    t.set(48 + Math.round(Math.cos(ang) * 5), 32 + Math.round(Math.sin(ang) * 4), a % 3 ? hexRgb(PAL.root0) : hexRgb(PAL.root2));
  }
  return t.data;
}

function makeWallVariant(variant: number): Uint8ClampedArray {
  const t = new Tex();
  const seed = 1000 + variant * 37;
  if (variant === 3) clayBase(t, seed, -0.06);
  else clayBase(t, seed, variant === 2 ? -0.03 : 0);
  if (variant === 0) {
    pebbles(t, 5, 9);
  } else if (variant === 1) {
    toolMarks(t, 17, 5);
    pebbles(t, 6, 4);
  } else if (variant === 2) {
    pebbles(t, 7, 4);
    roots(t);
  } else if (variant === 3) {
    pebbles(t, 8, 3);
    damp(t, 22, 22, 13, 10, true);
    damp(t, 48, 46, 8, 7, false);
  } else if (variant === 4) {
    timber(t);
  } else if (variant === 5) {
    hatch(t, 'wood', false);
  } else if (variant === 6) {
    hatch(t, 'bamboo', false);
  } else if (variant === 7) {
    hatch(t, 'bamboo', true);
  } else if (variant === 8) {
    sootWall(t, seed);
  } else if (variant === 9) {
    limeWall(t, seed);
  } else if (variant === 10) {
    stoneWall(t, seed);
  } else if (variant === 11) {
    grate(t);
  } else if (variant === 12) {
    looseClay(t, seed);
  } else if (variant === 13) {
    caveIn(t, seed);
  } else if (variant === 14) {
    laterite(t, seed);
  } else if (variant === 15) {
    oddSoil(t, seed);
  }
  return t.data;
}

function tint(t: Tex, x: number, y: number, k: number, rgb?: RGB): void {
  const c = t.get(x, y);
  if (rgb) t.set(x, y, [Math.round(c[0] * k + rgb[0] * (1 - k)), Math.round(c[1] * k + rgb[1] * (1 - k)), Math.round(c[2] * k + rgb[2] * (1 - k))]);
  else t.set(x, y, [Math.round(c[0] * k), Math.round(c[1] * k), Math.round(c[2] * k)]);
}

/** Kitchen clay, blackened by years of cooking smoke: dark above, with soot streaks running down. */
function sootWall(t: Tex, seed: number): void {
  clayBase(t, seed, -0.2);
  const r = rng(seed + 5);
  const ink: RGB = [14, 11, 10];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const top = 1 - y / N;
      const k = 0.78 - top * 0.42;
      tint(t, x, y, Math.max(0.3, k), ink);
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = (r() * N) | 0;
    const len = 14 + ((r() * 30) | 0);
    for (let y = 0; y < len; y++) if ((y + i) % 5 !== 0) tint(t, x, y, 0.55, ink);
  }
  pebbles(t, seed + 9, 3);
}

/** Aid-station wall: lime-wash over clay, chipped back to the earth in places. */
function limeWall(t: Tex, seed: number): void {
  clayBase(t, seed, 0.12);
  const r = rng(seed + 3);
  const lime: RGB = [196, 184, 150];
  const chalk: RGB = [226, 216, 184];
  const n = noiseField(seed + 31, 8);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const v = n[y * N + x]!;
      if (v > 0.36) tint(t, x, y, 0.2, v > 0.78 ? chalk : lime);
    }
  }
  for (let i = 0; i < 4; i++) {
    let x = (r() * N) | 0;
    let y = (r() * 10) | 0;
    for (let k = 0; k < 24 + ((r() * 18) | 0); k++) {
      t.set(x, y, [60, 44, 34]);
      y += 1;
      x += r() < 0.5 ? 0 : r() < 0.5 ? -1 : 1;
    }
  }
  damp(t, 20, 46, 12, 8, false);
}

/** Well lining: courses of rough stone, mortar lines, a green wet band at the base. */
function stoneWall(t: Tex, seed: number): void {
  clayBase(t, seed, -0.05);
  const r = rng(seed + 7);
  const mortar: RGB = [34, 28, 24];
  const course = 13;
  for (let row = 0; row * course < N; row++) {
    const y0 = row * course;
    const off = (row % 2) * 11;
    for (let x = 0; x < N; x++) for (const yy of [y0, y0 + 1]) tint(t, x, yy, 0.6, mortar);
    const w = 20 + ((r() * 6) | 0);
    for (let bx = -off; bx < N; bx += w) {
      for (let y = y0; y < y0 + course; y++) tint(t, bx, y, 0.6, mortar);
      for (let y = y0 + 2; y < y0 + course; y++) {
        for (let x = bx + 1; x < bx + w; x++) {
          const edge = x === bx + 1 || y === y0 + 2 ? 1.18 : y === y0 + course - 1 ? 0.78 : 1;
          tint(t, x, y, 0.75, [118, 112, 104]);
          if (edge !== 1) tint(t, x, y, edge);
        }
      }
    }
  }
  for (let y = N - 14; y < N; y++) for (let x = 0; x < N; x++) if ((x * 7 + y * 3) % 5 < 3) tint(t, x, y, 0.5, [40, 70, 40]);
}

/** A patch of clay that was backfilled: paler and crumbly, ringed by hairline cracks, with crumbs heaped at its foot. */
function looseClay(t: Tex, seed: number): void {
  clayBase(t, seed, 0.08);
  const r = rng(seed + 11);
  const pale: RGB = [176, 130, 86];
  const crack: RGB = [30, 20, 14];
  const n = noiseField(seed + 5, 5);
  for (let y = 6; y < N - 6; y++) {
    for (let x = 8; x < N - 8; x++) {
      const edge = Math.min(x - 8, N - 8 - x, y - 6, N - 6 - y);
      const v = n[y * N + x]!;
      if (edge > 1 && v > 0.3) tint(t, x, y, 0.45, pale);
      if (edge > 1 && (x * 5 + y * 3) % 11 === 0 && v > 0.6) tint(t, x, y, 0.5);
    }
  }
  for (let x = 8; x < N - 8; x++) {
    const j = Math.round(Math.sin(x * 0.7) * 1.2);
    tint(t, x, 6 + j, 0.4, crack);
    tint(t, x, N - 7 + j, 0.4, crack);
  }
  for (let y = 6; y < N - 6; y++) {
    const j = Math.round(Math.sin(y * 0.6) * 1.2);
    tint(t, 8 + j, y, 0.4, crack);
    tint(t, N - 9 + j, y, 0.4, crack);
  }
  for (let i = 0; i < 5; i++) {
    let x = 12 + ((r() * 40) | 0);
    let y = 10 + ((r() * 16) | 0);
    for (let k = 0; k < 10 + ((r() * 14) | 0); k++) {
      tint(t, x, y, 0.5, crack);
      y += 1;
      x += r() < 0.5 ? 0 : r() < 0.5 ? -1 : 1;
    }
  }
  for (let i = 0; i < 46; i++) {
    const x = 6 + ((r() * 52) | 0);
    const y = N - 9 - ((r() * 9) | 0);
    t.set(x, y, r() > 0.5 ? pale : [128, 90, 58]);
    t.set(x + 1, y, [88, 60, 38]);
  }
  pebbles(t, seed + 2, 4);
}

/** A fallen section: slabs of clay and stone in a heap, a snapped timber end, roots hanging out of the break. */
function caveIn(t: Tex, seed: number): void {
  clayBase(t, seed, -0.1);
  const r = rng(seed + 19);
  for (let i = 0; i < 26; i++) {
    const cx = (r() * N) | 0;
    const cy = 10 + ((r() * (N - 10)) | 0);
    const rw = 3 + ((r() * 6) | 0);
    const rh = 2 + ((r() * 4) | 0);
    const stone = r() > 0.55;
    const base: RGB = stone ? [92 + ((r() * 24) | 0), 86 + ((r() * 20) | 0), 80 + ((r() * 18) | 0)] : [112 + ((r() * 30) | 0), 74 + ((r() * 20) | 0), 44 + ((r() * 12) | 0)];
    for (let y = -rh; y <= rh; y++) {
      for (let x = -rw; x <= rw; x++) {
        if ((x * x) / (rw * rw) + (y * y) / (rh * rh) > 1) continue;
        const lit = y < 0 && x < 0 ? 1.18 : y > 0 && x > 0 ? 0.7 : 1;
        const edge = (x * x) / (rw * rw) + (y * y) / (rh * rh) > 0.72 ? 0.62 : 1;
        t.set((cx + x + N) % N, Math.min(N - 1, Math.max(0, cy + y)), [Math.min(255, base[0] * lit * edge), Math.min(255, base[1] * lit * edge), Math.min(255, base[2] * lit * edge)] as RGB);
      }
    }
  }
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < N; x++) {
      const k = (12 - y) / 12;
      if (r() < k * 0.55) tint(t, x, y, 0.35, [10, 6, 4]);
    }
  }
  for (let y = 4; y < 34; y++) {
    for (let x = 41; x < 48; x++) {
      const g = x === 41 ? 0.8 : x === 47 ? 0.55 : 1;
      t.set(x, y, [Math.round(120 * g), Math.round(88 * g), Math.round(52 * g)]);
      if ((y * 3 + x) % 7 === 0) t.set(x, y, [70, 50, 30]);
    }
  }
  for (let x = 41; x < 48; x++) t.set(x, 4 + (x % 3), [60, 42, 26]);
  for (let a = 0; a < 3; a++) rootLine(t, 12 + a * 7, 0, 10 + a * 3, a + 1, false);
}

/** Baked laterite: a paler, redder skin in cracked plates, flecked with grit. A shovel skids on it dry. */
function laterite(t: Tex, seed: number): void {
  clayBase(t, seed, 0.1);
  const r = rng(seed + 3);
  const grit: RGB = [200, 150, 108];
  const dark: RGB = [64, 34, 24];
  const n = noiseField(seed + 9, 6);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (n[y * N + x]! > 0.5) tint(t, x, y, 0.62, [168, 78, 52]);
    }
  }
  for (let i = 0; i < 260; i++) t.set((r() * N) | 0, (r() * N) | 0, r() > 0.4 ? grit : [150, 104, 74]);
  // plate seams
  for (let k = 0; k < 4; k++) {
    let x = (r() * N) | 0;
    for (let y = 0; y < N; y++) {
      if (r() < 0.5) x += r() < 0.5 ? -1 : 1;
      tint(t, x, y, 0.5, dark);
    }
  }
}

/** Soil a shade off from its neighbours: finer grain, a little yellower, few stones. Only close up. */
function oddSoil(t: Tex, seed: number): void {
  clayBase(t, 1000 + 37 * 0, 0.025);
  const r = rng(seed + 5);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (((x * 3 + y * 5) & 7) === 0) tint(t, x, y, 0.9, [196, 150, 96]);
    }
  }
  for (let i = 0; i < 3; i++) pebbles(t, seed + i, 1);
  void r;
}

/** Texels that catch the light on wet ground. */
function makeGlint(): Uint8Array {
  const r = rng(991);
  const g = new Uint8Array(N * N);
  const n = noiseField(77, 8);
  for (let i = 0; i < g.length; i++) g[i] = n[i]! > 0.58 && r() < 0.5 ? 1 : 0;
  return g;
}

function makeFloor(): Uint8ClampedArray {
  const t = new Tex();
  clayBase(t, 4000, -0.14);
  // two shallow drag ruts from crawling, edge-lit
  const lip = hexRgb(PAL.lat3);
  for (let y = 0; y < N; y++) {
    const x1 = 18 + Math.round(Math.sin(y * 0.11) * 2);
    const x2 = 44 + Math.round(Math.sin(y * 0.09 + 1) * 2);
    for (const x of [x1, x2]) {
      t.set(x, y, hexRgb(PAL.lat1));
      t.set(x + 1, y, hexRgb(PAL.lat1));
      t.set(x - 1, y, lip);
    }
  }
  pebbles(t, 31, 12);
  damp(t, 50, 12, 9, 5, false);
  return t.data;
}

function makeCeiling(): Uint8ClampedArray {
  const t = new Tex();
  clayBase(t, 7000, -0.2);
  toolMarks(t, 41, 4);
  // hanging fibres
  rootLine(t, 8, 10, 14, 1, false);
  rootLine(t, 40, 30, 20, 3, false);
  pebbles(t, 12, 5);
  return t.data;
}

export interface TextureSet {
  walls: Uint8ClampedArray[];
  floor: Uint8ClampedArray;
  ceiling: Uint8ClampedArray;
  lid: Uint8ClampedArray;
  glint: Uint8Array;
}

export function makeTextureSet(): TextureSet {
  return {
    walls: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(makeWallVariant),
    floor: makeFloor(),
    ceiling: makeCeiling(),
    lid: makeLid(),
    glint: makeGlint(),
  };
}
