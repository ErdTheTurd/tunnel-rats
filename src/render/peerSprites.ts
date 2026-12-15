import { type Bitmap, Canvas } from './sprites';
import { hexRgb } from './palette';

/**
 * Teammates: a crawler in olive fatigues with a headlamp. Each of the four slots has its own
 * neckerchief so you can tell who is who by the cloth alone. Drawn as shapes, inked, then hand-shaded.
 */

export const PEER_SCARF: [string, string][] = [
  ['#b8452f', '#7e2a1c'],
  ['#3f7fb0', '#27506f'],
  ['#d3a73a', '#8f6f1f'],
  ['#7bb04a', '#4b7229'],
];

const BASE: Record<string, string> = {
  o: '#0d0705',
  k: '#94583a',
  K: '#6b3b26',
  h: '#bd7f55',
  x: '#efe2a8',
  g: '#3c4430',
  G: '#272d1f',
  f: '#586244',
  F: '#3a4230',
  e: '#707a58',
  b: '#1d1712',
  B: '#33281d',
  l: '#fff2b0',
  m: '#8a8f7a',
};

const toBitmap = (c: Canvas, slot: number): Bitmap => {
  const [s1, s2] = PEER_SCARF[slot % 4]!;
  const px = [];
  for (const row of c.g) {
    for (const ch of row) {
      if (ch === '.') px.push(null);
      else if (ch === 'c') px.push(hexRgb(s1));
      else if (ch === 'C') px.push(hexRgb(s2));
      else px.push(hexRgb(BASE[ch] ?? '#ff00ff'));
    }
  }
  return { w: c.w, h: c.h, px };
};

function upright(view: 'front' | 'back' | 'side', step: 0 | 1 | 2): Canvas {
  const c = new Canvas(20, 32);
  const side = view === 'side';
  const bx = side ? 6 : 4;
  const bw = side ? 8 : 12;
  // legs
  const l1 = step === 1 ? 1 : 0;
  const l2 = step === 2 ? 1 : 0;
  if (side) {
    c.rect(7 + l1, 22, 10 + l1, 29 - l1, 'F');
    c.rect(9 - l2, 22, 12 - l2, 29, 'f');
    c.rect(7 + l1, 28, 12 + l1, 30, 'b');
    c.rect(9 - l2, 29, 14 - l2, 31, 'b');
  } else {
    c.rect(5, 22, 9, 29 - l1, 'F');
    c.rect(10, 22, 14, 29 - l2, 'f');
    c.rect(4, 29 - l1, 9, 31 - l1, 'b');
    c.rect(10, 29 - l2, 15, 31 - l2, 'b');
  }
  // torso and arms
  c.rect(bx, 11, bx + bw - 1, 22, 'f');
  c.rect(bx, 11, bx + 1, 22, 'e');
  c.rect(bx + bw - 2, 12, bx + bw - 1, 22, 'F');
  c.rect(bx + 1, 17, bx + bw - 2, 17, 'F');
  if (view === 'front') {
    c.rect(bx + 2, 14, bx + 4, 16, 'F');
    c.rect(bx + bw - 5, 14, bx + bw - 3, 16, 'F');
    c.rect(2, 12, 3, 21, 'f');
    c.rect(16, 12, 17, 21, 'F');
    c.rect(2, 21, 3, 23, 'h');
    c.rect(16, 21, 17, 23, 'k');
    c.rect(bx + 5, 21, bx + 6, 22, 'B');
  } else if (view === 'back') {
    c.rect(2, 12, 3, 21, 'f');
    c.rect(16, 12, 17, 21, 'F');
    c.rect(2, 21, 3, 23, 'h');
    c.rect(16, 21, 17, 23, 'k');
    c.rect(bx + 2, 13, bx + bw - 3, 19, 'g');
    c.rect(bx + 3, 14, bx + bw - 4, 18, 'G');
  } else {
    c.rect(8 + l1, 12, 11 + l1, 20, 'F');
    c.rect(10 + l1, 20, 12 + l1, 22, 'h');
    c.rect(bx, 13, bx + 1, 19, 'g');
  }
  // scarf
  if (side) c.rect(7, 9, 12, 11, 'c');
  else c.rect(6, 9, 13, 11, 'c');
  c.rect(side ? 9 : 8, 10, side ? 10 : 11, 12, 'C');
  // head
  if (side) {
    c.ellipse(10, 5, 4, 4.5, 'h');
    c.rect(11, 4, 14, 4, 'h');
    c.rect(14, 5, 14, 6, 'k');
    c.rect(12, 4, 12, 4, 'x');
    c.rect(7, 4, 8, 9, 'K');
  } else {
    c.ellipse(10, 5.5, 4.5, 4.8, view === 'front' ? 'h' : 'K');
    if (view === 'front') {
      c.rect(7, 5, 8, 5, 'x');
      c.rect(12, 5, 13, 5, 'x');
      c.rect(7, 4, 8, 4, 'B');
      c.rect(12, 4, 13, 4, 'B');
      c.rect(9, 8, 11, 8, 'K');
      c.rect(6, 6, 6, 8, 'k');
      c.rect(14, 6, 14, 8, 'k');
    }
  }
  // cap, with the lamp on its brow
  c.ellipse(10, 2.6, 5, 2.8, 'g');
  c.rect(5, 3, 15, 3, 'g');
  c.rect(5, 4, 15, 4, view === 'back' ? 'g' : 'G');
  if (side) {
    c.rect(13, 3, 17, 4, 'G');
    c.rect(15, 3, 17, 3, 'm');
  } else if (view === 'front') {
    c.rect(9, 2, 11, 3, 'm');
    c.rect(9, 2, 11, 2, 'l');
  }
  c.rect(6, 0, 13, 0, 'g');
  c.ink();
  return c;
}

function downed(): Canvas {
  const c = new Canvas(36, 14);
  c.rect(10, 6, 30, 11, 'f');
  c.rect(10, 6, 30, 7, 'e');
  c.rect(10, 11, 30, 11, 'F');
  c.rect(30, 7, 34, 10, 'F');
  c.rect(33, 7, 35, 11, 'b');
  c.rect(14, 3, 20, 6, 'F');
  c.rect(20, 10, 26, 12, 'h');
  c.ellipse(6, 8, 4.5, 4, 'h');
  c.rect(8, 6, 9, 6, 'x');
  c.rect(8, 7, 9, 7, 'B');
  c.rect(10, 5, 12, 10, 'c');
  c.rect(11, 8, 12, 11, 'C');
  c.ellipse(5, 5, 4.5, 2.4, 'g');
  c.rect(1, 6, 9, 6, 'G');
  c.rect(0, 5, 1, 5, 'l');
  c.ink();
  return c;
}

const CACHE = new Map<string, Bitmap>();

export function peerBitmap(slot: number, view: 'front' | 'back' | 'side', step: 0 | 1 | 2, isDown: boolean, flip: boolean): Bitmap {
  const key = `${slot % 4}${isDown ? 'd' : view}${isDown ? 0 : step}${flip ? 'f' : ''}`;
  let bm = CACHE.get(key);
  if (bm) return bm;
  bm = toBitmap(isDown ? downed() : upright(view, step), slot);
  if (flip) {
    const px = [];
    for (let y = 0; y < bm.h; y++) for (let x = bm.w - 1; x >= 0; x--) px.push(bm.px[y * bm.w + x]!);
    bm = { w: bm.w, h: bm.h, px };
  }
  CACHE.set(key, bm);
  return bm;
}
