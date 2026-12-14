import { DESCENT_CLICK, DESCENT_DURATION } from '../game/constants';
import { DESCENT_CLEARING_END } from '../game/cutscene';
import { missionDef } from '../game/missions';
import type { SimState } from '../game/types';
import { drawText, textWidth } from './font';
import { PAL } from './palette';
import { layoutScene, SH, SW } from './sceneLayout';

/**
 * After the briefing: a jungle clearing at dusk, the hatch, the ladder, the dark, then the flashlight
 * clicking on. Drawn live at 320x200 from rectangles and hand-set tables.
 */

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const WORLD_H = 420;

function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(v: number): number {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
}

function rgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function rect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string): void {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}

// Dusk, hand-banded from indigo to a hot orange at the treeline.
const SKY = ['#14172e', '#211f3d', '#33264a', '#4d2c4c', '#6e3548', '#96423f', '#c2603a', '#e3893f', '#f2b45a'];

function buildWorld(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = SW;
  c.height = WORLD_H;
  const g = c.getContext('2d')!;
  const horizon = 118;

  // sky bands with a dithered seam between each
  const bandH = horizon / (SKY.length - 1);
  for (let y = 0; y < horizon; y++) {
    const v = y / bandH;
    const i = Math.min(SKY.length - 2, Math.floor(v));
    const frac = v - i;
    const a = SKY[i]!;
    const b = SKY[i + 1]!;
    for (let x = 0; x < SW; x++) {
      const th = (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
      g.fillStyle = frac > 0.55 && (frac - 0.55) / 0.45 > th ? b : a;
      g.fillRect(x, y, 1, 1);
    }
  }
  // the sun, half down behind the trees, with a stepped halo
  const sunX = 214;
  const sunY = horizon - 2;
  for (const [r, col] of [
    [44, '#a04a3c'],
    [32, '#c2603a'],
    [22, '#e3893f'],
    [14, '#f6c46a'],
    [10, '#fde7a0'],
  ] as const) {
    for (let y = -r; y <= 0; y++) {
      const hw = Math.floor(Math.sqrt(r * r - y * y));
      for (let x = -hw; x <= hw; x++) {
        if (r > 14 && (x + y + sunX) % 2 !== 0 && r > 20) continue;
        g.fillStyle = col;
        g.fillRect(sunX + x, sunY + y, 1, 1);
      }
    }
  }
  // thin cloud strokes
  for (let k = 0; k < 6; k++) {
    const cy = 24 + k * 13;
    const cx = Math.floor(hash2(k, 4) * 240);
    rect(g, cx, cy, 50 + k * 6, 2, k < 3 ? '#3d2a4a' : '#8a4448');
    rect(g, cx + 10, cy + 2, 30, 1, k < 3 ? '#2a2140' : '#6e3548');
  }
  // far ridge of trees: one flat dark blue-green mass, jagged
  for (let x = 0; x < SW; x++) {
    const h = 20 + Math.floor(Math.sin(x * 0.07) * 5 + hash2(x >> 2, 9) * 8);
    rect(g, x, horizon - h, 1, h + 4, '#1d2a2a');
  }
  // near treeline: palms and broadleaf crowns, darker, with shaped silhouettes
  for (let x = -8; x < SW + 8; x += 14 + Math.floor(hash2(x, 2) * 9)) {
    const th = 28 + Math.floor(hash2(x, 3) * 34);
    rect(g, x, horizon - th, 2, th + 8, '#0a100c');
    const top = horizon - th;
    if (hash2(x, 5) > 0.45) {
      // palm fronds
      for (let i = 0; i < 12; i++) {
        rect(g, x + 1 + i, top + (i >> 1), 1, 2, '#0a100c');
        rect(g, x - i, top + (i >> 1), 1, 2, '#0a100c');
      }
      for (let i = 0; i < 6; i++) {
        rect(g, x + 1 + i, top - 3 + i, 1, 1, '#0a100c');
        rect(g, x - i, top - 3 + i, 1, 1, '#0a100c');
      }
    } else {
      for (let j = -8; j <= 4; j++) {
        const hw = Math.floor(Math.sqrt(Math.max(0, 100 - j * j * 1.3)));
        rect(g, x + 1 - hw, top + j, hw * 2, 1, '#0a100c');
      }
    }
  }
  rect(g, 0, horizon + 4, SW, 18, '#0a100c');
  // bamboo in the foreground edges, lit orange on the sun side
  for (const bx of [10, 24, 292, 306]) {
    for (let y = 40; y < WORLD_H; y++) {
      rect(g, bx, y, 3, 1, '#0b140a');
      if (bx > 250) rect(g, bx, y, 1, 1, '#2a3a1a');
      else rect(g, bx + 2, y, 1, 1, '#2a3a1a');
    }
    for (let y = 56; y < WORLD_H; y += 22) rect(g, bx - 1, y, 5, 1, '#06090a');
    for (let k = 0; k < 4; k++) {
      const y = 70 + k * 28;
      for (let i = 0; i < 12; i++) {
        rect(g, bx + 3 + i * (bx > 250 ? -1 : 1) * -1, y + (i >> 1), 1, 1, '#0b140a');
      }
    }
  }

  // the clearing: laterite, packed and trampled, with grass in tufts
  const ground = ['#2a1810', '#3c2014', '#50291a', '#6a3720'];
  for (let y = horizon + 22; y < WORLD_H; y++) {
    const depth = (y - horizon) / (WORLD_H - horizon);
    for (let x = 0; x < SW; x++) {
      const th = (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
      const v = depth * 2.4 + (hash2(x >> 1, y >> 1) - 0.5) * 0.35;
      const i = Math.max(0, Math.min(2, Math.floor(v)));
      const frac = v - i;
      g.fillStyle = frac > th ? ground[i + 1]! : ground[i]!;
      g.fillRect(x, y, 1, 1);
    }
  }
  // the lit rim of the ground facing the sun
  for (let x = 0; x < SW; x++) {
    const a = Math.max(0, 1 - Math.abs(x - sunX) / 120);
    if (hash2(x, 8) < a) rect(g, x, horizon + 22, 1, 1, '#a85a30');
    if (hash2(x, 12) < a * 0.6) rect(g, x, horizon + 23, 1, 1, '#7a3f22');
  }
  // path of trodden clay leading to the hatch
  for (let y = horizon + 24; y < 330; y++) {
    const w = 6 + (y - horizon) * 0.22;
    const cx = 160 + Math.sin(y * 0.03) * 12;
    for (let x = -w; x < w; x++) if (hash2(x + 50, y) < 0.8) rect(g, cx + x, y, 1, 1, hash2(x, y + 4) < 0.5 ? '#6a3720' : '#7e4526');
  }
  // grass tufts
  for (let i = 0; i < 80; i++) {
    const gx = Math.floor(hash2(i, 70) * SW);
    const gy = horizon + 26 + Math.floor(hash2(i, 71) * (WORLD_H - horizon - 40));
    const len = 3 + Math.floor((gy - horizon) / 28);
    for (let b = -1; b <= 1; b++) for (let j = 0; j < len; j++) rect(g, gx + b * (1 + (j >> 2)), gy - j, 1, 1, j > len - 3 ? '#6d7f3a' : '#2f3d1a');
  }
  // scattered stones and a fallen branch
  for (let i = 0; i < 14; i++) {
    const sx = Math.floor(hash2(i, 90) * SW);
    const sy = horizon + 40 + Math.floor(hash2(i, 91) * 260);
    const sz = 2 + Math.floor((sy - horizon) / 50);
    rect(g, sx, sy, sz * 2, sz, '#3a2418');
    rect(g, sx, sy, sz * 2, 1, '#7a4a2c');
  }
  return c;
}

/** The inside of the shaft, seen from the ladder: clay, shoring, rungs, the sky shrinking away above. */
function drawShaft(g: CanvasRenderingContext2D, depth: number, t: number, dark: number, reduced: boolean): void {
  rect(g, 0, 0, SW, SH, '#2a150d');
  const wall = ['#1d0f0a', '#31180f', '#4b2616', '#6a351e'];
  // back wall: strata of clay that slide upward as we go down
  for (let y = 0; y < SH; y++) {
    const wy = y + depth;
    const stripe = Math.floor(wy / 11) % 4;
    for (let x = 60; x < 260; x++) {
      const th = (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
      const n = hash2(x >> 1, wy >> 1);
      const lvl = Math.max(0, Math.min(3, Math.floor(1 + stripe * 0.5 + n * 1.6 - 0.4)));
      g.fillStyle = n > th * 0.9 + 0.1 ? wall[lvl]! : wall[Math.max(0, lvl - 1)]!;
      g.fillRect(x, y, 1, 1);
    }
  }
  // roots hanging from the wall
  for (let r = 0; r < 7; r++) {
    const rx = 70 + Math.floor(hash2(r, 11) * 180);
    const ry = Math.floor(hash2(r, 12) * 500) - depth;
    const len = 20 + Math.floor(hash2(r, 13) * 40);
    for (let j = 0; j < len; j++) {
      const x = rx + Math.round(Math.sin(j * 0.2 + r) * 2);
      rect(g, x, ry + j, 1, 1, j % 5 === 0 ? '#a07c55' : '#745037');
      if (j < len * 0.7) rect(g, x + 1, ry + j, 1, 1, '#4a3320');
    }
  }
  // side walls closing in, in shadow
  for (let y = 0; y < SH; y++) {
    const wy = y + depth;
    for (let x = 0; x < 60; x++) {
      const n = hash2(x >> 1, wy >> 1);
      const th = (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
      g.fillStyle = n + (x / 60) * 0.3 > th ? '#1d0f0a' : '#0f0805';
      g.fillRect(x, y, 1, 1);
      g.fillRect(SW - 1 - x, y, 1, 1);
    }
  }
  rect(g, 58, 0, 2, SH, '#0a0504');
  rect(g, 260, 0, 2, SH, '#0a0504');
  // timber shoring: a square frame every 70px, nailed
  for (let k = -2; k < 9; k++) {
    const y = k * 70 - (depth % 70) + 10;
    rect(g, 52, y, 216, 8, '#2b1b10');
    rect(g, 52, y, 216, 2, '#6f4a28');
    rect(g, 52, y + 7, 216, 1, '#14090a');
    for (const nx of [58, 150, 262]) rect(g, nx, y + 3, 2, 2, '#585c50');
    for (let x = 52; x < 268; x += 9) if (hash2(x, k + Math.floor(depth / 70)) < 0.3) rect(g, x, y + 4, 4, 1, '#4a2f1a');
  }
  // the ladder: two rails and rungs, lashed with wire
  const rail = ['#2b1b10', '#4a2f1a', '#6f4a28'];
  rect(g, 138, 0, 5, SH, rail[1]!);
  rect(g, 138, 0, 1, SH, rail[2]!);
  rect(g, 142, 0, 1, SH, rail[0]!);
  rect(g, 178, 0, 5, SH, rail[1]!);
  rect(g, 178, 0, 1, SH, rail[2]!);
  rect(g, 182, 0, 1, SH, rail[0]!);
  for (let k = -2; k < 12; k++) {
    const y = k * 26 - (depth % 26) + 6;
    rect(g, 141, y, 38, 4, '#4a2f1a');
    rect(g, 141, y, 38, 1, '#92683a');
    rect(g, 141, y + 3, 38, 1, '#14090a');
    rect(g, 138, y - 1, 5, 2, '#8c9082');
    rect(g, 178, y - 1, 5, 2, '#8c9082');
  }
  // light from the opening far above: a hot rectangle that rises out of frame
  const openY = 6 - depth * 1.0;
  if (openY > -60) {
    rect(g, 40, openY - 30, 240, 36, '#3a2418');
    rect(g, 60, openY - 24, 200, 26, '#c2603a');
    rect(g, 78, openY - 20, 164, 18, '#f2b45a');
    rect(g, 100, openY - 16, 120, 10, '#fde7a0');
  }
  void t;

  // lighting: bright near the opening, dying with depth, then the dark
  const img = g.getImageData(0, 0, SW, SH);
  const d = img.data;
  for (let y = 0; y < SH; y++) {
    const fromOpen = Math.max(0, (y - openY) / 120);
    const base = (0.12 + 0.88 * Math.max(0, 1 - fromOpen / 2.2)) * (1 - dark);
    for (let x = 0; x < SW; x++) {
      const th = (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
      const edge = 1 - Math.min(1, Math.abs(x - 160) / 190) * 0.35;
      const q = Math.min(1, Math.floor(base * edge * 14 + th) / 14);
      const i = (y * SW + x) * 4;
      d[i] = Math.min(255, d[i]! * q * 1.2);
      d[i + 1] = Math.min(255, d[i + 1]! * q * 1.0);
      d[i + 2] = Math.min(255, d[i + 2]! * q * 0.78);
    }
  }
  g.putImageData(img, 0, 0);
  void reduced;
}

/** Gloved hands on the rails, taking one rung at a time: left, then right. */
function drawHands(g: CanvasRenderingContext2D, depth: number, dark: number, reduced: boolean): void {
  const step = (depth / 26) % 1;
  const cyc = Math.floor(depth / 26) % 2;
  const f = Math.max(0, 1 - dark * 1.2);
  const tone = (hex: string): string => {
    const [r, gg, b] = rgb(hex);
    return `rgb(${Math.round(r * (0.25 + f * 0.6))},${Math.round(gg * (0.25 + f * 0.6))},${Math.round(b * (0.25 + f * 0.6))})`;
  };
  const rungY = (k: number) => 6 - (depth % 26) + k * 26;
  const hand = (x: number, y: number, left: boolean) => {
    // forearm and sleeve running off the bottom of the frame
    rect(g, x - 10, y + 14, 22, SH - y, tone('#2f3322'));
    rect(g, x - 10, y + 14, 22, 2, tone('#59673c'));
    rect(g, x - 10 + (left ? 0 : 20), y + 16, 2, SH - y, tone('#1c2014'));
    rect(g, x - 7, y + 10, 16, 5, tone('#6b3b26'));
    // a fist closed round the rail: back of the hand, four knuckles, a thumb across
    rect(g, x - 7, y - 2, 16, 13, tone('#94583a'));
    rect(g, x - 7, y - 2, 16, 2, tone('#d9a074'));
    rect(g, x - 7, y + 9, 16, 2, tone('#6b3b26'));
    for (let i = 0; i < 4; i++) {
      rect(g, x - 7 + i * 4, y - 6, 4, 5, tone('#bd7f55'));
      rect(g, x - 7 + i * 4, y - 6, 4, 1, tone('#d9a074'));
      rect(g, x - 4 + i * 4, y - 5, 1, 4, tone('#6b3b26'));
    }
    rect(g, x + (left ? 7 : -9), y + 1, 4, 8, tone('#bd7f55'));
    rect(g, x + (left ? 9 : -9), y + 1, 2, 8, tone('#6b3b26'));
  };
  // the active hand reaches down to the next rung while the other holds
  const base = 150;
  const reach = reduced ? 0 : (cyc === 0 ? step : 1 - step) * 18;
  const reach2 = reduced ? 0 : (cyc === 0 ? 1 - step : step) * 18;
  void rungY;
  hand(140, base + reach, true);
  hand(181, base + reach2 - 4, false);
}

function clayWall(g: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number, seed: number): void {
  const wall = ['#1d0f0a', '#31180f', '#4b2616', '#6a351e', '#8a4627'];
  for (let y = y0; y < y1; y++) {
    const stripe = Math.floor(y / 9 + seed) % 3;
    for (let x = x0; x < x1; x++) {
      const th = (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
      const n = hash2((x >> 1) + seed, y >> 1);
      const lvl = Math.max(0, Math.min(4, Math.floor(1.2 + stripe * 0.6 + n * 1.8)));
      g.fillStyle = n > th * 0.9 + 0.1 ? wall[lvl]! : wall[Math.max(0, lvl - 1)]!;
      g.fillRect(x, y, 1, 1);
    }
  }
}

/** First sight of the tunnel: clay, a timbered mouth into the dark, the foot of the ladder. */
function lightBeam(g: CanvasRenderingContext2D, t: number, reduced: boolean): void {
  rect(g, 0, 0, SW, SH, '#05030a');
  if (t < DESCENT_CLICK) return;
  const k = t - DESCENT_CLICK;
  const flick = !reduced && ((k > 0.07 && k < 0.14) || (k > 0.2 && k < 0.24));

  clayWall(g, 0, SW, 0, 138, 2);
  // the floor, packed and scuffed, with boot-width planks running into the mouth
  clayWall(g, 0, SW, 138, SH, 7);
  for (let i = 0; i < 9; i++) {
    const fx = 40 + i * 30;
    line(g, fx, SH, 160 + (fx - 160) * 0.35, 138, '#1d0f0a');
  }
  for (const yy of [150, 166, 186]) rect(g, 0, yy, SW, 1, '#1d0f0a');
  // the mouth: square timbers, a lintel, and black beyond
  rect(g, 120, 56, 80, 86, '#2b1b10');
  rect(g, 126, 62, 68, 80, '#040203');
  for (let j = 0; j < 20; j++) rect(g, 128 + j, 66 + j * 0.2, 1, 76 - j * 0.2, '#0a0505');
  rect(g, 118, 52, 84, 8, '#4a2f1a');
  rect(g, 118, 52, 84, 2, '#92683a');
  rect(g, 118, 59, 84, 1, '#14090a');
  rect(g, 120, 56, 6, 86, '#4a2f1a');
  rect(g, 194, 56, 6, 86, '#4a2f1a');
  rect(g, 120, 56, 1, 86, '#92683a');
  rect(g, 194, 56, 1, 86, '#92683a');
  for (const ny of [66, 90, 114]) {
    rect(g, 122, ny, 2, 2, '#8c9082');
    rect(g, 196, ny, 2, 2, '#8c9082');
  }
  // roots over the lintel
  for (let r = 0; r < 5; r++) {
    const rx = 100 + r * 26;
    for (let j = 0; j < 14 + r * 3; j++) rect(g, rx + Math.round(Math.sin(j * 0.3 + r) * 2), 40 + j, 1, 1, j % 4 === 0 ? '#a07c55' : '#745037');
  }
  // the ladder's foot, left, and a dropped canteen
  rect(g, 40, 0, 5, 150, '#4a2f1a');
  rect(g, 72, 0, 5, 150, '#4a2f1a');
  for (let y = 20; y < 150; y += 26) rect(g, 44, y, 28, 4, '#6f4a28');
  rect(g, 30, 168, 14, 9, '#667143');
  rect(g, 30, 168, 14, 2, '#8c9082');
  rect(g, 33, 166, 4, 3, '#2a2620');

  const img = g.getImageData(0, 0, SW, SH);
  const d = img.data;
  const r = Math.min(1, k / 0.35);
  const cx = 160;
  const cy = 102;
  for (let y = 0; y < SH; y++) {
    for (let x = 0; x < SW; x++) {
      const dx = (x - cx) / 128;
      const dy = (y - cy) / 104;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const cone = flick ? 0 : Math.max(0, 1 - dist / Math.max(0.05, r));
      const lit = cone * cone * (3 - 2 * cone) * 1.15;
      const th = (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
      const q = Math.min(1, Math.floor(lit * 14 + th) / 14);
      const i = (y * SW + x) * 4;
      d[i] = Math.min(255, d[i]! * q * 1.2);
      d[i + 1] = Math.min(255, d[i + 1]! * q);
      d[i + 2] = Math.min(255, d[i + 2]! * q * 0.78);
    }
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 26; i++) {
    const ang = i * 2.4 + (reduced ? 0 : k * 0.4);
    const rad = 14 + hash2(i, 5) * 80 * r;
    const x = cx + Math.cos(ang) * rad * 1.2;
    const y = cy + Math.sin(ang * 1.3) * rad * 0.8;
    rect(g, x, y, 1, 1, 'rgba(240,214,150,0.55)');
  }
}

function line(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, c: string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) rect(g, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, 1, 1, c);
}

export class Descent {
  private scene: HTMLCanvasElement;
  private sg: CanvasRenderingContext2D;
  private shaft: HTMLCanvasElement;
  private shg: CanvasRenderingContext2D;
  private world: HTMLCanvasElement | null = null;

  constructor() {
    this.scene = document.createElement('canvas');
    this.scene.width = SW;
    this.scene.height = SH;
    this.sg = this.scene.getContext('2d')!;
    this.shaft = document.createElement('canvas');
    this.shaft.width = SW;
    this.shaft.height = SH;
    this.shg = this.shaft.getContext('2d', { willReadFrequently: true })!;
    this.sg.imageSmoothingEnabled = false;
    this.shg.imageSmoothingEnabled = false;
  }

  private drawScene(t: number, reduced: boolean): void {
    const g = this.sg;
    if (!this.world) this.world = buildWorld();
    const p = smooth(t / DESCENT_CLEARING_END);
    const dark = smooth((t - 4.2) / 2.6);
    const depth = Math.max(0, t - 1.6) * 34;

    if (t >= DESCENT_CLICK - 0.7) {
      lightBeam(g, t, reduced);
      return;
    }

    // clearing: tilt down toward the hatch
    const camY = Math.round(p * 190);
    if (t < DESCENT_CLEARING_END + 0.5) {
      g.drawImage(this.world, 0, camY, SW, SH, 0, 0, SW, SH);
      const hx = 160;
      const hy = 300 - camY;
      const s = 1 + p * 4.6;
      // a log-lined hatch: the frame, the open lid leaning back
      const rx = Math.round(18 * s);
      const ry = Math.round(7 * s);
      // iris: copy rows of the shaft view into an ellipse that grows past the screen
      this.shg.clearRect(0, 0, SW, SH);
      drawShaft(this.shg, -70, t, 0, reduced);
      for (let y = -ry; y <= ry; y++) {
        const hw = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
        const yy = hy + y;
        if (yy < 0 || yy >= SH || hw <= 0) continue;
        const sy = Math.max(0, Math.min(SH - 1, y + 100));
        g.drawImage(this.shaft, Math.max(0, hx - hw), sy, Math.min(SW, hw * 2), 1, Math.max(0, hx - hw), yy, Math.min(SW, hw * 2), 1);
      }
      // rim of packed clay and the timber collar, scaled with the zoom
      for (let a = 0; a < 360; a += 2) {
        const ang = (a * Math.PI) / 180;
        const x = hx + Math.cos(ang) * (rx + 1);
        const y = hy + Math.sin(ang) * (ry + 1);
        const front = Math.sin(ang) > 0;
        rect(g, x, y, Math.ceil(s * 0.6), Math.ceil(s * 0.5), front ? '#2b1b10' : '#92683a');
        rect(g, x, y + Math.ceil(s * 0.5), Math.ceil(s * 0.6), Math.ceil(s * 0.5), front ? '#14090a' : '#4a2f1a');
      }
      // lid, flung open and leaning back behind the hole: a slab seen at a slant
      const lw = Math.round(22 * s);
      const lh = Math.round(9 * s);
      const base0 = hy - ry - Math.round(2 * s);
      for (let j = 0; j < lh; j++) {
        const sq = 1 - (j / lh) * 0.25;
        const w2 = Math.round(lw * sq);
        const yy = base0 - j;
        rect(g, hx - Math.round(w2 / 2), yy, w2, 1, j % Math.max(2, Math.round(lh / 4)) === 0 ? '#14090a' : j > lh - 2 ? '#92683a' : '#4a2f1a');
        if (j % 2 === 0) rect(g, hx - Math.round(w2 / 2), yy, 1, 1, '#6f4a28');
      }
      for (let i = -2; i <= 2; i++) rect(g, hx + Math.round(i * lw * 0.19), base0 - lh, 1, lh, '#2b1b10');
      rect(g, hx - Math.round(lw / 2) - 1, base0 - lh, 2, lh, '#14090a');
      rect(g, hx + Math.round(lw / 2) - 1, base0 - lh, 2, lh, '#14090a');
      // the first hands come in at the very end, so the cut to the shaft is continuous
      if (t >= DESCENT_CLEARING_END - 0.3) {
        const a = Math.min(1, (t - (DESCENT_CLEARING_END - 0.3)) / 0.8);
        g.fillStyle = `rgba(10,5,3,${(a * a).toFixed(2)})`;
        g.fillRect(0, 0, SW, SH);
      }
      if (t < DESCENT_CLEARING_END) return;
    }

    drawShaft(g, depth, t, dark, reduced);
    drawHands(g, depth, dark, reduced);
    if (dark > 0.7) {
      g.fillStyle = `rgba(2,1,3,${Math.min(1, (dark - 0.7) / 0.3).toFixed(2)})`;
      g.fillRect(0, 0, SW, SH);
    }
  }

  render(g: CanvasRenderingContext2D, w: number, h: number, state: SimState, reduced: boolean): void {
    const t = state.sceneT;
    this.drawScene(t, reduced);
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    const L = layoutScene(w, h, 160);
    g.imageSmoothingEnabled = false;
    g.drawImage(this.scene, L.sx, L.sy, L.srcW, L.srcH, L.dx, L.dy, L.dw, L.dh);
    if (L.bar > 0) {
      g.fillStyle = '#000';
      g.fillRect(0, L.dy, w, L.bar);
      g.fillRect(0, L.dy + L.dh - L.bar, w, L.bar);
    }
    const sh = PAL.textShadow;
    const name = state.mission ? missionDef(state.mission.id).name : '';
    if (t > 0.3 && t < 4.2) {
      const a = Math.min(1, (t - 0.3) / 0.6) * Math.min(1, (4.2 - t) / 0.6);
      const sc = w >= 380 ? 2 : 1;
      const lbl = 'DUSK. THE HATCH.';
      const y = L.portrait ? L.dy + L.dh + 14 : L.dy + L.dh - L.bar - 12 * sc - 6;
      g.globalAlpha = a;
      drawText(g, lbl, Math.floor((w - textWidth(lbl, sc)) / 2), y, PAL.text, sc, sh);
      const nw = textWidth(name, 1);
      drawText(g, name, Math.floor((w - nw) / 2), y + 10 * sc + 2, PAL.amber, 1, sh);
      g.globalAlpha = 1;
    }
    const skip = 'ANY KEY TO SKIP';
    if (t > 0.8 && t < DESCENT_DURATION - 0.6) drawText(g, skip, w - textWidth(skip, 1) - 6, h - 12, PAL.textDim, 1, sh);
    const fadeIn = Math.min(1, t / 0.6);
    const fadeOut = Math.min(1, (DESCENT_DURATION - t) / 0.6);
    const fade = Math.min(fadeIn, fadeOut);
    if (fade < 1) {
      g.fillStyle = `rgba(0,0,0,${(1 - fade).toFixed(2)})`;
      g.fillRect(0, 0, w, h);
    }
  }
}
