import { hexRgb, PAL } from './palette';

const TEX_SIZE = 64;

/** 4×4 Bayer matrix for ordered dither (values 0..15). */
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function setPixel(
  data: Uint8ClampedArray,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
): void {
  const i = (y * TEX_SIZE + x) * 4;
  data[i] = r;
  data[i + 1] = g;
  data[i + 2] = b;
  data[i + 3] = 255;
}

function pickRamp(
  ramp: [number, number, number][],
  t: number,
  x: number,
  y: number,
): [number, number, number] {
  const n = ramp.length - 1;
  const f = Math.max(0, Math.min(0.999, t)) * n;
  const i0 = f | 0;
  const frac = f - i0;
  const threshold = (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
  return frac > threshold ? ramp[i0 + 1]! : ramp[i0]!;
}

/**
 * Clay wall: horizontal strata, chunky clusters, root/crack lines,
 * 5-color ramp + ordered dither (not per-pixel noise speckles).
 */
export function makeWallTexture(_seed = 1): ImageData {
  const img = new ImageData(TEX_SIZE, TEX_SIZE);
  const d = img.data;

  const ramp: [number, number, number][] = [
    hexRgb(PAL.clay0),
    hexRgb(PAL.clay1),
    hexRgb(PAL.clay2),
    hexRgb(PAL.clay3),
    hexRgb(PAL.oliveDark),
  ];
  const damp = hexRgb(PAL.damp);
  const root = hexRgb(PAL.olive);

  for (let y = 0; y < TEX_SIZE; y++) {
    // Horizontal strata — slow vertical bands with gentle waviness
    const stratum = ((y + ((y >> 3) & 1) * 2) % 14) / 14;
    const band = 0.25 + stratum * 0.55;

    for (let x = 0; x < TEX_SIZE; x++) {
      let t = band;
      // Soft horizontal shift per band (hand strata, not noise)
      t += Math.sin((x + (y >> 2) * 3) * 0.08) * 0.04;

      // Chunky clay clusters (blocky 4×4 / 8×4 regions)
      const cx = x >> 3;
      const cy = y >> 2;
      const cluster = ((cx * 3 + cy * 5) % 7) / 7;
      if (cluster > 0.72) t += 0.18;
      else if (cluster < 0.18) t -= 0.12;

      // Occasional damp patch (large rounded blob)
      const dx = x - 20 - (cy % 3) * 12;
      const dy = y - 28 - (cx % 2) * 16;
      if (dx * dx + dy * dy < 90) t = Math.min(1, t + 0.12);

      let col = pickRamp(ramp, t, x, y);

      // Crack / bedding lines — sparse horizontal hairlines
      if (y % 14 === 0 || y % 14 === 1) {
        if ((x + y) % 3 !== 0) col = pickRamp(ramp, Math.min(1, t + 0.25), x, y);
      }

      // Vertical root threads (few, deliberate)
      const rootX = 11 + (cy % 4) * 13;
      if (x === rootX || x === rootX + 1) {
        if ((y + cx) % 5 !== 0) col = root;
      }
      // Diagonal crack
      if ((x + y * 2) % 37 === 0) col = damp;

      setPixel(d, x, y, col[0], col[1], col[2]);
    }
  }
  return img;
}

export function makeFloorTexture(_seed = 2): ImageData {
  const img = new ImageData(TEX_SIZE, TEX_SIZE);
  const d = img.data;
  const ramp: [number, number, number][] = [
    hexRgb(PAL.clay0),
    hexRgb(PAL.clay1),
    hexRgb(PAL.clay2),
  ];
  for (let y = 0; y < TEX_SIZE; y++) {
    for (let x = 0; x < TEX_SIZE; x++) {
      const t = 0.35 + ((y >> 3) % 3) * 0.12 + ((x >> 4) & 1) * 0.08;
      const col = pickRamp(ramp, t, x, y);
      setPixel(d, x, y, col[0] >> 1, col[1] >> 1, col[2] >> 1);
    }
  }
  return img;
}

export const TEX_W = TEX_SIZE;
