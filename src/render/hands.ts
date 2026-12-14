import { type Bitmap, Canvas } from './sprites';

/**
 * The player's own hands, painted shape by shape: a sleeve, a skin forearm, a back-of-hand with
 * knuckles, fingers wrapped round the grip, and the thing being held. Each pose is a different
 * transform of the same parts, so a pistol that kicks up really is a gripped pistol rotating
 * about the wrist, not a swapped picture.
 */

export const HAND_W = 64;
export const HAND_H = 100;

type Fn = (u: number, v: number) => string | null;

/** Paint a layer in a frame rotated by `rot` about (ox, oy). u runs across, v runs up the held object. */
function layer(c: Canvas, ox: number, oy: number, rot: number, fn: Fn): void {
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  for (let y = 0; y < c.h; y++) {
    for (let x = 0; x < c.w; x++) {
      const dx = x + 0.5 - ox;
      const dy = y + 0.5 - oy;
      const col = fn(dx * cs + dy * sn, dx * sn - dy * cs);
      if (col) c.set(x, y, col);
    }
  }
}

function segDist(u: number, v: number, u0: number, v0: number, u1: number, v1: number): number {
  const du = u1 - u0;
  const dv = v1 - v0;
  const t = Math.max(0, Math.min(1, ((u - u0) * du + (v - v0) * dv) / (du * du + dv * dv || 1)));
  return Math.hypot(u - (u0 + du * t), v - (v0 + dv * t));
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Forearm: skin to the cuff, then a rolled olive sleeve with folds, down off the bottom of the sprite. */
function forearm(c: Canvas, wx: number, wy: number, bx: number, by: number, skinLen: number): void {
  const dx = bx - wx;
  const dy = by - wy;
  const len = Math.hypot(dx, dy);
  const ax = dx / len;
  const ay = dy / len;
  for (let y = 0; y < c.h; y++) {
    for (let x = 0; x < c.w; x++) {
      const px = x + 0.5 - wx;
      const py = y + 0.5 - wy;
      const t = px * ax + py * ay;
      const s = px * -ay + py * ax;
      if (t < -2) continue;
      const hw = 7.6 + t * 0.13;
      if (Math.abs(s) > hw) continue;
      const rel = s / hw;
      const cuff = skinLen + Math.sin(s * 0.7 + 1.2) * 1.4;
      if (t < cuff) {
        // wrist and forearm: lit on the left, shaded under the right edge, a tendon or two
        let col = 'k';
        if (rel < -0.55) col = 'h';
        else if (rel > 0.55) col = 'K';
        if (Math.abs(rel + 0.12) < 0.07 && t > 2 && t < cuff - 3) col = 'K';
        if (Math.abs(rel - 0.12) < 0.06 && t > 5 && t < cuff - 5) col = 'h';
        if (rel < -0.8 && t > 3) col = 'H';
        c.set(x, y, col);
      } else {
        const d = t - cuff;
        let col = 's';
        if (d < 3.2) col = d < 1.2 ? 't' : d < 2.2 ? 's' : 'S';
        else {
          if (rel < -0.62) col = 't';
          else if (rel > 0.5) col = 'S';
          // slack in the cloth: diagonal creases that wander with the arm
          const fold = (d * 0.9 + s * 0.55 + hash(Math.floor(d / 6)) * 5) % 7;
          if (fold < 0.9 && rel > -0.8) col = rel > 0 ? 'S' : 't';
          if (fold > 3.6 && fold < 4.4 && rel > -0.3) col = 'S';
        }
        c.set(x, y, col);
      }
    }
  }
}

function finger(u: number, v: number, u0: number, v0: number, u1: number, v1: number, r: number, light = 'k'): string | null {
  const d = segDist(u, v, u0, v0, u1, v1);
  if (d > r) return null;
  if (d > r - 0.9) return 'K';
  // bright along the knuckle side (top), shade below
  const side = (v - (v0 + v1) / 2) / r;
  if (side > 0.35) return 'h';
  if (side < -0.45) return 'K';
  return light;
}

/** Back of the hand with tendons and four knuckle bumps. */
function backOfHand(u: number, v: number, cu: number, cv: number, rx: number, ry: number): string | null {
  const a = Math.abs((u - cu) / rx) ** 2.5 + Math.abs((v - cv) / ry) ** 2.5;
  if (a > 1) return null;
  let col = 'k';
  if (a > 0.72) col = u - cu > rx * 0.3 || v < cv - ry * 0.4 ? 'K' : 'h';
  else if (v > cv + ry * 0.35) col = 'h';
  else if (u - cu < -rx * 0.35 && v > cv - ry * 0.3) col = 'h';
  // tendons running to the knuckles
  for (const tu of [-6, -2, 2, 6]) {
    if (Math.abs(u - cu - tu) < 0.55 && v < cv + ry * 0.55 && v > cv - ry * 0.55) col = 'K';
  }
  // knuckles: a pale crest with a shadow just below it
  const kv = cv + ry * 0.62;
  for (const ku of [-8.5, -2.8, 2.8, 8.5]) {
    const d = Math.hypot(u - cu - ku, v - kv);
    if (d < 2.1) col = d < 1.1 ? 'H' : 'h';
    else if (d < 3.2 && v < kv) col = 'K';
  }
  // wrist crease
  if (v < cv - ry * 0.78 && v > cv - ry * 0.92) col = 'K';
  return col;
}

export interface TorchPose {
  gx: number;
  gy: number;
  rot: number;
  /** Foreshortening of the torch (planted forward = shorter). */
  sc: number;
  ex: number;
  point?: boolean;
}

export function buildTorchHand(p: TorchPose): Bitmap {
  const c = new Canvas(HAND_W, HAND_H);
  forearm(c, p.gx + 1, p.gy - 9, p.ex, HAND_H + 4, 25);
  const top = 27 * p.sc;
  // torch body, a knurled steel tube with a bezel head
  layer(c, p.gx, p.gy, p.rot, (u, v) => {
    if (v > -15 && v < top && Math.abs(u) < 5.6) {
      let col = 'n';
      if (u < -3.4) col = 'N';
      else if (u > 3.2) col = 'M';
      else if (u > 1.6) col = 'm';
      if ((Math.floor(v + 40) % 7) === 0 && v < top - 2) col = u < -3.4 ? 'n' : 'M';
      return col;
    }
    if (v >= top && v < top + 9 && Math.abs(u) < 8.8 - (v - top) * 0.05) {
      const k = v - top;
      if (k > 7) return Math.abs(u) < 7 ? 'l' : 'r';
      if (k > 5.4) return 'r';
      let col = 'n';
      if (u < -6) col = 'N';
      else if (u > 6) col = 'M';
      if (k < 1.2) col = 'M';
      return col;
    }
    return null;
  });
  const fingerTop = p.point ? 1 : 0;
  layer(c, p.gx, p.gy, p.rot, (u, v) => {
    // fingers curling round the grip, outer (right) side, drawn first so the fist overlaps them
    for (let i = fingerTop; i < 4; i++) {
      const fv = 6.5 - i * 4.4;
      const f = finger(u, v, 6, fv, 13.5 - i * 0.4, fv - 1.3, 2.7);
      if (f) return f;
    }
    return null;
  });
  layer(c, p.gx, p.gy, p.rot, (u, v) => backOfHand(u, v, 0, -1, 12.4, 10.8));
  layer(c, p.gx, p.gy, p.rot, (u, v) => {
    if (p.point) {
      // the index finger runs out ahead of the fist; tip catches the light
      const d = segDist(u, v, 6, 9, -1.5, 23);
      if (d < 2.9) return d > 2 ? 'K' : v > 22 ? 'H' : 'h';
    }
    // thumb up the inside of the torch: a long pad, with the nail bright at the tip
    const d1 = segDist(u, v, -11, -7, -9.5, 4);
    if (d1 < 3.3) return d1 > 2.4 ? 'K' : 'k';
    const d2 = segDist(u, v, -9.5, 4, -5.2, 10);
    if (d2 < 2.9) return d2 > 2.1 ? 'K' : v > 8.5 && u > -7 ? 'H' : 'h';
    return null;
  });
  c.ink();
  return c.toBitmap();
}

export interface PistolPose {
  gx: number;
  gy: number;
  rot: number;
  sc: number;
  ex: number;
  /** Trigger finger laid straight along the frame (used while raising to fire). */
  index?: boolean;
}

export function pistolMuzzle(p: PistolPose): { x: number; y: number } {
  const v = 5 + 28 * p.sc;
  return { x: p.gx + Math.sin(p.rot) * v, y: p.gy - Math.cos(p.rot) * v };
}

export function buildPistolHand(p: PistolPose): Bitmap {
  const c = new Canvas(HAND_W, HAND_H);
  forearm(c, p.gx - 1, p.gy - 9, p.ex, HAND_H + 4, 25);
  const len = 28 * p.sc;
  const hwAt = (v: number) => 5.9 - ((v - 1) / (4 + len)) * 1.9;
  // slide: a long, narrowing wedge seen from behind and above, rear sight, serrations, front post
  layer(c, p.gx, p.gy, p.rot, (u, v) => {
    if (v > 1 && v < 5 + len) {
      const hw = 5.9 - ((v - 1) / (4 + len)) * 1.9;
      if (Math.abs(u) <= hw) {
        let col = 'n';
        if (u < -hw + 1.4) col = 'N';
        else if (u > hw - 1.6) col = 'M';
        else if (u > hw - 3) col = 'm';
        if (v > 5 && v < 8.5 && Math.abs(u) < hw - 1.4 && Math.floor(v * 1.5) % 2 === 0) col = 'M';
        // top flat catches a line of light along its left edge
        if (Math.abs(u + hw - 2.2) < 0.5 && v > 9) col = 'N';
        return col;
      }
    }
    // rear sight with its notch
    if (v >= 3.2 && v < 5.6 && Math.abs(u) < 4.4) return Math.abs(u) < 1.2 ? 'o' : 'M';
    // barrel stepping out of the slide, front sight blade on top
    if (v >= 5 + len && v < 8 + len && Math.abs(u) < 2.3) return u < -0.8 ? 'm' : 'M';
    if (v >= 3 + len && v < 6 + len && Math.abs(u) < 1) return 'N';
    // ejection port flash on the near side
    if (v > 12 && v < 18 && u > -hwAt(v) + 0.2 && u < -hwAt(v) + 1.5) return 'M';
    // hammer spur at the back
    if (v >= -0.6 && v < 2 && Math.abs(u - 0.5) < 1.7) return 'M';
    return null;
  });
  // fingers curl round the front of the grip on the outer (left) side
  layer(c, p.gx, p.gy, p.rot, (u, v) => {
    for (let i = p.index ? 1 : 0; i < 4; i++) {
      const fv = 6.2 - i * 4.4;
      const f = finger(u, v, -6, fv, -13.5 + i * 0.4, fv - 1.3, 2.7);
      if (f) return f;
    }
    return null;
  });
  layer(c, p.gx, p.gy, p.rot, (u, v) => backOfHand(u, v, 0, -3, 12.4, 10.8));
  layer(c, p.gx, p.gy, p.rot, (u, v) => {
    if (p.index) {
      const d = segDist(u, v, -7, 6, -6.5, 15);
      if (d < 2.3) return d > 1.5 ? 'K' : 'h';
    }
    // thumb laid along the slide, nail up
    const d1 = segDist(u, v, 10.5, -8, 9.2, 1);
    if (d1 < 3.2) return d1 > 2.3 ? 'K' : 'k';
    const d2 = segDist(u, v, 9.2, 1, 7.4, 9);
    if (d2 < 2.8) return d2 > 2 ? 'K' : v > 7 ? 'H' : 'h';
    return null;
  });
  c.ink();
  return c.toBitmap();
}

export type Stance = 0 | 1 | 2;

const TORCH_STAND: TorchPose = { gx: 33, gy: 50, rot: -0.14, sc: 1, ex: 52 };
const TORCH_CROUCH: TorchPose = { gx: 33, gy: 54, rot: -0.2, sc: 0.95, ex: 54 };
/** Crawl cycle, from the hand planted far forward, through the pull back, to the lift and reach. */
const TORCH_CRAWL: TorchPose[] = [
  { gx: 29, gy: 62, rot: -0.34, sc: 0.6, ex: 50 },
  { gx: 31, gy: 66, rot: -0.3, sc: 0.68, ex: 54 },
  { gx: 34, gy: 72, rot: -0.24, sc: 0.78, ex: 57 },
  { gx: 32, gy: 64, rot: -0.38, sc: 0.64, ex: 53 },
  { gx: 28, gy: 56, rot: -0.46, sc: 0.56, ex: 49 },
];
const TORCH_REACH: TorchPose = { gx: 28, gy: 48, rot: 0.5, sc: 0.85, ex: 50, point: true };

const PISTOL_STAND: PistolPose = { gx: 32, gy: 50, rot: 0.14, sc: 1, ex: 10 };
const PISTOL_CROUCH: PistolPose = { gx: 31, gy: 54, rot: 0.18, sc: 0.95, ex: 8 };
const PISTOL_CRAWL: PistolPose[] = [
  { gx: 35, gy: 62, rot: 0.32, sc: 0.6, ex: 12 },
  { gx: 33, gy: 66, rot: 0.28, sc: 0.68, ex: 8 },
  { gx: 30, gy: 72, rot: 0.22, sc: 0.78, ex: 5 },
  { gx: 32, gy: 64, rot: 0.36, sc: 0.64, ex: 9 },
  { gx: 36, gy: 56, rot: 0.44, sc: 0.56, ex: 13 },
];
/** Raised and kicking back, then settling. */
const PISTOL_KICK: PistolPose = { gx: 31, gy: 58, rot: -0.42, sc: 0.92, ex: 8, index: true };
const PISTOL_SETTLE: PistolPose = { gx: 32, gy: 53, rot: -0.1, sc: 0.98, ex: 9, index: true };
const PISTOL_LOWERED: PistolPose = { gx: 34, gy: 66, rot: 0.34, sc: 0.78, ex: 8 };

export interface HandFrame {
  bm: Bitmap;
  muzzle?: { x: number; y: number };
}

const torch = (p: TorchPose): HandFrame => ({ bm: buildTorchHand(p) });
const pistol = (p: PistolPose): HandFrame => ({ bm: buildPistolHand(p), muzzle: pistolMuzzle(p) });

export const HANDS = {
  torch: {
    stance: [torch(TORCH_CRAWL[0]!), torch(TORCH_CROUCH), torch(TORCH_STAND)] as HandFrame[],
    crawl: TORCH_CRAWL.map(torch),
    reach: torch(TORCH_REACH),
  },
  pistol: {
    stance: [pistol(PISTOL_CRAWL[0]!), pistol(PISTOL_CROUCH), pistol(PISTOL_STAND)] as HandFrame[],
    crawl: PISTOL_CRAWL.map(pistol),
    kick: pistol(PISTOL_KICK),
    settle: pistol(PISTOL_SETTLE),
    lowered: pistol(PISTOL_LOWERED),
  },
};

export const CRAWL_FRAMES = TORCH_CRAWL.length;

/** Which crawl frame an arm is on, for a cycle phase in radians and a 0..1 offset between the arms. */
export function crawlFrame(phase: number, offset: number): number {
  const t = (((phase / (Math.PI * 2)) + offset) % 1 + 1) % 1;
  return Math.floor(t * CRAWL_FRAMES) % CRAWL_FRAMES;
}
