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
export function layer(c: Canvas, ox: number, oy: number, rot: number, fn: Fn): void {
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

export function segDist(u: number, v: number, u0: number, v0: number, u1: number, v1: number): number {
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
export function forearm(c: Canvas, wx: number, wy: number, bx: number, by: number, skinLen: number): void {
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

export function finger(u: number, v: number, u0: number, v0: number, u1: number, v1: number, r: number, light = 'k'): string | null {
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
export function backOfHand(u: number, v: number, cu: number, cv: number, rx: number, ry: number): string | null {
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

export interface StrikePose {
  gx: number;
  gy: number;
  rot: number;
  sc: number;
  ex: number;
}

const sized = (fn: Fn, sc: number): Fn => (u, v) => fn(u / sc, v / sc);

/** A closed fist seen from behind as it drives forward: knuckle row on top, thumb folded across the side. */
export function buildFistHand(p: StrikePose): Bitmap {
  const c = new Canvas(HAND_W, HAND_H);
  forearm(c, p.gx - 1, p.gy - 9 * p.sc, p.ex, HAND_H + 4, 22);
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    // four curled fingers stacked above the back of the hand, each a rounded bump with a dark seam
    for (let i = 0; i < 4; i++) {
      const cu = -8.4 + i * 5.6;
      const d = Math.hypot((u - cu) / 3.2, (v - 9.5 - (i === 1 || i === 2 ? 1.2 : 0)) / 3.6);
      if (d < 1) return d > 0.78 ? 'K' : u - cu < -1 ? 'h' : v > 11 ? 'H' : 'k';
    }
    return null;
  }, p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => backOfHand(u, v, 0, -1, 12.4, 10.8), p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    const d = segDist(u, v, 11, -5, 7, 7);
    if (d < 3.3) return d > 2.4 ? 'K' : v > 5 ? 'H' : 'k';
    return null;
  }, p.sc));
  c.ink();
  return c.toBitmap();
}

/** A knife held in a forward grip, blade out beyond the fist. */
export function buildKnifeHand(p: StrikePose): Bitmap {
  const c = new Canvas(HAND_W, HAND_H);
  forearm(c, p.gx - 1, p.gy - 9 * p.sc, p.ex, HAND_H + 4, 22);
  const len = 30;
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    if (v > 3 && v < 4 + len) {
      const k = (v - 3) / len;
      const hw = 3.9 * (1 - k * 0.82);
      if (Math.abs(u) <= hw) {
        if (Math.abs(u) < 0.5 && k > 0.12) return 'M';
        if (u < -hw * 0.45) return 'N';
        if (u > hw * 0.5) return 'm';
        return 'n';
      }
    }
    // crossguard
    if (v >= 1 && v < 3.6 && Math.abs(u) < 7.4) return u < 0 ? 'm' : 'M';
    return null;
  }, p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    for (let i = 0; i < 4; i++) {
      const fv = 4.6 - i * 4.4;
      const f = finger(u, v, -6, fv, -13.5 + i * 0.4, fv - 1.3, 2.7);
      if (f) return f;
    }
    return null;
  }, p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => backOfHand(u, v, 0, -3, 12.4, 10.8), p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    const d = segDist(u, v, 9.5, -7, 7.5, 2);
    if (d < 3.1) return d > 2.2 ? 'K' : 'k';
    return null;
  }, p.sc));
  c.ink();
  return c.toBitmap();
}

/** An open palm pushing away: back of the hand to us, four straight fingers, thumb out to the side. */
export function buildPalmHand(p: StrikePose): Bitmap {
  const c = new Canvas(HAND_W, HAND_H);
  forearm(c, p.gx, p.gy - 9 * p.sc, p.ex, HAND_H + 4, 24);
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    const reach = [13.5, 16, 15, 11.5];
    for (let i = 0; i < 4; i++) {
      const cu = -8.2 + i * 5.5;
      const f = finger(u, v, cu, 7, cu + (i - 1.5) * 0.9, 7 + reach[i]!, 2.55);
      if (f) return f;
    }
    return null;
  }, p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => backOfHand(u, v, 0, -1, 12.4, 10.8), p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    const d1 = segDist(u, v, 11, -4, 17, 2);
    if (d1 < 3.2) return d1 > 2.3 ? 'K' : 'k';
    const d2 = segDist(u, v, 17, 2, 19.5, 9);
    if (d2 < 2.8) return d2 > 2 ? 'K' : v > 7.5 ? 'H' : 'h';
    return null;
  }, p.sc));
  c.ink();
  return c.toBitmap();
}

function mirror(bm: Bitmap): Bitmap {
  const px: Bitmap['px'] = [];
  for (let y = 0; y < bm.h; y++) for (let x = 0; x < bm.w; x++) px.push(bm.px[y * bm.w + (bm.w - 1 - x)]!);
  return { w: bm.w, h: bm.h, px };
}


/** A long-handled spade held in a forward grip: ash handle, a steel blade with a centre rib, the hand wrapped low. */
export function buildShovelHand(p: StrikePose): Bitmap {
  const c = new Canvas(HAND_W, HAND_H);
  forearm(c, p.gx - 1, p.gy - 9 * p.sc, p.ex, HAND_H + 4, 22);
  const top = 30;
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    if (v > -14 && v < top && Math.abs(u) < 1.9) {
      let col = 'b';
      if (u < -0.8) col = 'a';
      else if (u > 0.8) col = 'd';
      if (Math.floor(v + 40) % 11 === 0) col = 'c';
      return col;
    }
    if (v >= top - 1 && v < top + 24) {
      const k = (v - top) / 23;
      if (k < 0) return Math.abs(u) < 3.4 ? 'M' : null;
      const hw = k < 0.3 ? 3 + (k / 0.3) * 5.6 : 8.6 * Math.max(0, 1 - ((k - 0.3) / 0.7) ** 2.3);
      if (Math.abs(u) <= hw) {
        if (Math.abs(u) < 0.6) return 'M';
        if (u < -hw * 0.45) return 'N';
        if (u > hw * 0.55) return 'm';
        return 'n';
      }
    }
    return null;
  }, p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    for (let i = 0; i < 4; i++) {
      const fv = 4.6 - i * 4.4;
      const f = finger(u, v, -6, fv, -13.5 + i * 0.4, fv - 1.3, 2.7);
      if (f) return f;
    }
    return null;
  }, p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => backOfHand(u, v, 0, -3, 12.4, 10.8), p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    const d = segDist(u, v, 9.5, -7, 7.5, 2);
    if (d < 3.1) return d > 2.2 ? 'K' : 'k';
    return null;
  }, p.sc));
  c.ink();
  return c.toBitmap();
}

/** A scrub brush pinched in the fingers: short wooden back, a block of coarse bristles pointing out. */
export function buildBrushHand(p: StrikePose): Bitmap {
  const c = new Canvas(HAND_W, HAND_H);
  forearm(c, p.gx - 1, p.gy - 9 * p.sc, p.ex, HAND_H + 4, 22);
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    if (v > 6 && v < 17 && Math.abs(u) < 5.4 - (v - 6) * 0.05) {
      let col = 'b';
      if (u < -3.2) col = 'a';
      else if (u > 3) col = 'd';
      if (v > 15) col = 'c';
      return col;
    }
    if (v >= 17 && v < 30 && Math.abs(u) < 5.9) {
      const k = (v - 17) / 13;
      const strand = Math.floor((u + 6) * 1.1) % 2 === 0;
      let col = strand ? 'q' : 'Q';
      if (k > 0.7) col = strand ? 'u' : 'q';
      if (((Math.floor(v) * 7 + Math.floor(u * 3)) & 7) === 0) col = 'Q';
      if (k > 0.92 && ((Math.floor(u * 2) & 1) === 0)) return null;
      return col;
    }
    return null;
  }, p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    for (let i = 0; i < 4; i++) {
      const fv = 6 - i * 3.6;
      const f = finger(u, v, -5, fv, -12.5 + i * 0.4, fv - 1.3, 2.5);
      if (f) return f;
    }
    return null;
  }, p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => backOfHand(u, v, 0, -3, 12.4, 10.8), p.sc));
  layer(c, p.gx, p.gy, p.rot, sized((u, v) => {
    const d = segDist(u, v, 9, -7, 6, 6);
    if (d < 3 ) return d > 2.1 ? 'K' : 'k';
    return null;
  }, p.sc));
  c.ink();
  return c.toBitmap();
}

export interface MeleeBeat {
  /** Progress through the swing, 0..1, at which this frame begins. */
  from: number;
  left?: Bitmap;
  right?: Bitmap;
  /** Offsets from the usual hand positions, in pixels. */
  lx: number;
  ly: number;
  rx: number;
  ry: number;
}

const fist = (p: StrikePose): Bitmap => buildFistHand(p);
const knife = (p: StrikePose): Bitmap => buildKnifeHand(p);
const palm = (p: StrikePose): Bitmap => buildPalmHand(p);

/** The hand-made beats of each blow. The pistol hand is the one that swings; the torch hand stays put. */
const shovel = (p: StrikePose): Bitmap => buildShovelHand(p);
const brush = (p: StrikePose): Bitmap => buildBrushHand(p);

export const MELEE_BEATS: Record<'punch' | 'stab' | 'shove' | 'takedown' | 'whack', MeleeBeat[]> = {
  punch: [
    { from: 0, left: fist({ gx: 24, gy: 80, rot: 0.55, sc: 0.8, ex: 6 }), lx: 0, ly: 0, rx: 0, ry: 1 },
    { from: 0.2, left: fist({ gx: 27, gy: 84, rot: 0.7, sc: 0.78, ex: 2 }), lx: 0, ly: 0, rx: 0, ry: 2 },
    { from: 0.4, left: fist({ gx: 36, gy: 40, rot: 0.1, sc: 1.3, ex: 24 }), lx: 38, ly: -14, rx: 0, ry: 1 },
    { from: 0.58, left: fist({ gx: 34, gy: 46, rot: 0.06, sc: 1.2, ex: 22 }), lx: 34, ly: -8, rx: 0, ry: 0 },
    { from: 0.76, left: fist({ gx: 30, gy: 62, rot: 0.22, sc: 0.95, ex: 14 }), lx: 12, ly: 2, rx: 0, ry: 0 },
  ],
  stab: [
    { from: 0, left: knife({ gx: 26, gy: 78, rot: 0.75, sc: 0.8, ex: 6 }), lx: 0, ly: 0, rx: 0, ry: 1 },
    { from: 0.22, left: knife({ gx: 25, gy: 84, rot: 0.9, sc: 0.78, ex: 2 }), lx: 0, ly: 0, rx: 0, ry: 2 },
    { from: 0.42, left: knife({ gx: 36, gy: 52, rot: 0.04, sc: 1.2, ex: 22 }), lx: 42, ly: -26, rx: 0, ry: 1 },
    { from: 0.6, left: knife({ gx: 34, gy: 56, rot: 0.04, sc: 1.1, ex: 20 }), lx: 38, ly: -18, rx: 0, ry: 0 },
    { from: 0.78, left: knife({ gx: 31, gy: 64, rot: 0.3, sc: 0.92, ex: 12 }), lx: 14, ly: 2, rx: 0, ry: 0 },
  ],
  shove: (() => {
    const l = (p: StrikePose): Bitmap => palm(p);
    return [
      { from: 0, left: l({ gx: 30, gy: 74, rot: 0.3, sc: 0.85, ex: 8 }), right: mirror(l({ gx: 30, gy: 74, rot: 0.3, sc: 0.85, ex: 8 })), lx: 8, ly: 0, rx: -8, ry: 2 },
      { from: 0.28, left: l({ gx: 33, gy: 56, rot: 0.08, sc: 1.2, ex: 14 }), right: mirror(l({ gx: 31, gy: 56, rot: 0.08, sc: 1.2, ex: 14 })), lx: 26, ly: -18, rx: -26, ry: -18 },
      { from: 0.5, left: l({ gx: 33, gy: 50, rot: 0.04, sc: 1.4, ex: 12 }), right: mirror(l({ gx: 31, gy: 50, rot: 0.04, sc: 1.4, ex: 12 })), lx: 30, ly: -24, rx: -30, ry: -24 },
      { from: 0.74, left: l({ gx: 31, gy: 62, rot: 0.2, sc: 1, ex: 10 }), right: mirror(l({ gx: 31, gy: 62, rot: 0.2, sc: 1, ex: 10 })), lx: 14, ly: -4, rx: -14, ry: -4 },
    ] as MeleeBeat[];
  })(),
  whack: [
    { from: 0, left: shovel({ gx: 24, gy: 82, rot: -0.1, sc: 0.82, ex: 6 }), lx: 0, ly: 0, rx: 0, ry: 1 },
    { from: 0.2, left: shovel({ gx: 20, gy: 90, rot: -0.55, sc: 0.8, ex: 2 }), lx: -2, ly: 2, rx: 0, ry: 2 },
    { from: 0.42, left: shovel({ gx: 30, gy: 66, rot: 0.2, sc: 1.1, ex: 18 }), lx: 14, ly: -16, rx: 0, ry: 1 },
    { from: 0.6, left: shovel({ gx: 36, gy: 54, rot: 0.95, sc: 1.2, ex: 22 }), lx: 30, ly: -2, rx: 0, ry: 0 },
    { from: 0.8, left: shovel({ gx: 30, gy: 66, rot: 0.5, sc: 0.95, ex: 12 }), lx: 12, ly: 4, rx: 0, ry: 0 },
  ],
  takedown: [
    { from: 0, left: palm({ gx: 32, gy: 60, rot: 0.1, sc: 1, ex: 10 }), right: knife({ gx: 32, gy: 74, rot: -0.2, sc: 0.85, ex: 52 }), lx: 40, ly: -14, rx: -2, ry: 4 },
    { from: 0.3, left: palm({ gx: 32, gy: 48, rot: 0.02, sc: 1.4, ex: 10 }), right: knife({ gx: 32, gy: 74, rot: -0.2, sc: 0.85, ex: 52 }), lx: 52, ly: -26, rx: -2, ry: 4 },
    { from: 0.46, left: palm({ gx: 32, gy: 46, rot: 0.02, sc: 1.5, ex: 10 }), right: knife({ gx: 30, gy: 50, rot: -0.35, sc: 1.2, ex: 52 }), lx: 54, ly: -30, rx: -8, ry: -8 },
    { from: 0.7, left: palm({ gx: 32, gy: 52, rot: 0.06, sc: 1.3, ex: 10 }), right: knife({ gx: 31, gy: 64, rot: -0.25, sc: 1, ex: 52 }), lx: 48, ly: -20, rx: -4, ry: 0 },
  ],
};

/** Shovel in the carry, and the digging stroke: lift, high, plunge, pull. */
export const SHOVEL_CARRY = shovel({ gx: 30, gy: 86, rot: 0.3, sc: 1.0, ex: 6 });
export const DIG_FRAMES: { bm: Bitmap; lx: number; ly: number }[] = [
  { bm: shovel({ gx: 30, gy: 84, rot: 0.3, sc: 1.0, ex: 6 }), lx: 6, ly: -4 },
  { bm: shovel({ gx: 26, gy: 90, rot: -0.1, sc: 1.0, ex: 4 }), lx: 6, ly: -14 },
  { bm: shovel({ gx: 34, gy: 64, rot: 0.6, sc: 1.15, ex: 18 }), lx: 20, ly: 6 },
  { bm: shovel({ gx: 32, gy: 76, rot: 0.42, sc: 1.05, ex: 12 }), lx: 12, ly: 4 },
];
/** Brush strokes back and forth across a sign. */
export const BRUSH_FRAMES: { bm: Bitmap; lx: number; ly: number }[] = [
  { bm: brush({ gx: 34, gy: 70, rot: -0.35, sc: 0.95, ex: 14 }), lx: 18, ly: -14 },
  { bm: brush({ gx: 34, gy: 68, rot: -0.1, sc: 0.95, ex: 14 }), lx: 26, ly: -16 },
  { bm: brush({ gx: 34, gy: 70, rot: 0.2, sc: 0.95, ex: 14 }), lx: 34, ly: -14 },
  { bm: brush({ gx: 34, gy: 68, rot: -0.1, sc: 0.95, ex: 14 }), lx: 26, ly: -16 },
];
export const BRUSH_CARRY = brush({ gx: 30, gy: 78, rot: 0.2, sc: 0.8, ex: 8 });

/** The beat on show for a given progress. */
export function meleeBeat(kind: keyof typeof MELEE_BEATS, progress: number): MeleeBeat {
  const beats = MELEE_BEATS[kind];
  let pick = beats[0]!;
  for (const b of beats) if (progress >= b.from) pick = b;
  return pick;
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
