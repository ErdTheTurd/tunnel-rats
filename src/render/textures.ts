import { hexRgb, PAL } from './palette';

const TEX_SIZE = 64;

function hash(x: number, y: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1274126177) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function setPixel(
  data: Uint8ClampedArray,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a = 255,
): void {
  const i = (y * TEX_SIZE + x) * 4;
  data[i] = r;
  data[i + 1] = g;
  data[i + 2] = b;
  data[i + 3] = a;
}

function ditherMix(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
  x: number,
  y: number,
): [number, number, number] {
  const threshold = ((x & 1) ^ (y & 1)) ? 0.55 : 0.45;
  const pick = t > threshold ? b : a;
  if (Math.abs(t - 0.5) < 0.12 && ((x + y * 3) & 3) === 0) {
    return [(a[0] + b[0]) >> 1, (a[1] + b[1]) >> 1, (a[2] + b[2]) >> 1];
  }
  return pick;
}

/** Hand-authored procedural clay wall with roots and damp patches. */
export function makeWallTexture(seed = 1): ImageData {
  const img = new ImageData(TEX_SIZE, TEX_SIZE);
  const d = img.data;
  const c0 = hexRgb(PAL.clay1);
  const c1 = hexRgb(PAL.clay2);
  const c2 = hexRgb(PAL.clay3);
  const damp = hexRgb(PAL.damp);
  const olive = hexRgb(PAL.oliveDark);

  for (let y = 0; y < TEX_SIZE; y++) {
    for (let x = 0; x < TEX_SIZE; x++) {
      const n = hash(x, y, seed);
      const n2 = hash(x + 3, y + 7, seed + 9);
      let col = ditherMix(c0, c1, n, x, y);
      if (n2 > 0.72) col = ditherMix(col, c2, n2, x, y);
      // Vertical scrape marks
      if ((x + (y >> 2)) % 11 === 0 && n > 0.4) {
        col = ditherMix(col, olive, 0.6, x, y);
      }
      // Damp blotches
      const blot = hash(x >> 2, y >> 2, seed + 3);
      if (blot > 0.78) col = ditherMix(col, damp, 0.7, x, y);
      // Root hair
      if (hash(x, y, seed + 20) > 0.965) {
        col = hexRgb(PAL.olive);
      }
      setPixel(d, x, y, col[0], col[1], col[2]);
    }
  }
  return img;
}

export function makeFloorTexture(seed = 2): ImageData {
  const img = new ImageData(TEX_SIZE, TEX_SIZE);
  const d = img.data;
  const a = hexRgb(PAL.clay0);
  const b = hexRgb(PAL.clay1);
  const c = hexRgb(PAL.clay2);
  for (let y = 0; y < TEX_SIZE; y++) {
    for (let x = 0; x < TEX_SIZE; x++) {
      const n = hash(x, y, seed);
      let col = ditherMix(a, b, n, x, y);
      if (hash(x, y, seed + 4) > 0.88) col = c;
      setPixel(d, x, y, col[0] >> 1, col[1] >> 1, col[2] >> 1);
    }
  }
  return img;
}

export const TEX_W = TEX_SIZE;
