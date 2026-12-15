import { type Bitmap, Canvas, type RGB } from './sprites';
import { hexRgb } from './palette';

/**
 * Hand-built hunter sprites. Each is drawn as shapes on a small pixel grid,
 * inked, then shaded by hand: a lit left edge, a shadowed right edge, and
 * a few deliberate folds. Four cloth/head-gear variants share the same
 * poses: front stand/step, side step, back step, a lunge, and a body.
 */

const CLOTH: Record<number, [string, string, string]> = {
  0: ['#2a211b', '#493a2d', '#6d5a43'],
  1: ['#17171c', '#2c2d36', '#474a56'],
  2: ['#2c3024', '#454b36', '#67704f'],
  3: ['#262c33', '#3b4753', '#586a78'],
  4: ['#2a2e1c', '#434a2c', '#656f45'],
  5: ['#2d2a24', '#4d4638', '#72674f'],
  6: ['#1b2418', '#2c3a27', '#44573b'],
  7: ['#30291c', '#52472b', '#7a6b43'],
};

const BASE: Record<string, string> = {
  o: '#0d0705',
  k: '#94583a',
  K: '#6b3b26',
  h: '#bd7f55',
  v: '#6b6f58',
  V: '#3c3f31',
  x: '#e8d890',
  y: '#b9bdb0',
  Y: '#6f7468',
  z: '#7a1f16',
  B: '#1a1410',
  b: '#4a2f1a',
  d: '#92683a',
  s: '#48502f',
  S: '#2f3322',
  t: '#667143',
  w: '#5b4528',
  W: '#8a6a3c',
};

export const EYE_COLOR = hexRgb(BASE.x!);

function toBitmap(c: Canvas, variant: number): Bitmap {
  const [p, q, u] = CLOTH[variant]!.map(hexRgb) as [RGB, RGB, RGB];
  const px: (RGB | null)[] = [];
  for (const row of c.g) {
    for (const ch of row) {
      if (ch === '.') px.push(null);
      else if (ch === 'p') px.push(p);
      else if (ch === 'q') px.push(q);
      else if (ch === 'u') px.push(u);
      else px.push(hexRgb(BASE[ch] ?? '#ff00ff'));
    }
  }
  return { w: c.w, h: c.h, px };
}

type HeadGear = 'wrap' | 'hat' | 'band' | 'hood' | 'cap' | 'helmet';
const GEAR: HeadGear[] = ['wrap', 'hat', 'band', 'hood', 'cap', 'wrap', 'hood', 'helmet'];

function head(c: Canvas, cx: number, cy: number, gear: HeadGear, view: 'front' | 'side' | 'back'): void {
  const sideShift = view === 'side' ? 2 : 0;
  if (gear === 'hood') {
    c.ellipse(cx + sideShift, cy, 6, 7, 'p');
    c.ellipse(cx + sideShift, cy + 1, 5, 6, 'q');
    if (view === 'front') {
      c.rect(cx - 3, cy - 1, cx + 3, cy + 2, 'o');
      c.set(cx - 2, cy, 'x');
      c.set(cx + 2, cy, 'x');
    } else if (view === 'side') {
      c.rect(cx + 2, cy - 1, cx + 6, cy + 2, 'o');
      c.set(cx + 5, cy, 'x');
    }
    return;
  }
  c.ellipse(cx + sideShift, cy, 5, 6, 'k');
  c.rect(cx + 2 + sideShift, cy - 3, cx + 4 + sideShift, cy + 3, 'K');
  if (view === 'back') {
    c.ellipse(cx, cy - 1, 5, 6, 'p');
    c.rect(cx - 3, cy + 3, cx + 3, cy + 6, 'k');
  }
  if (view === 'front') {
    c.rect(cx - 4, cy - 2, cx - 2, cy - 2, 'o');
    c.rect(cx + 2, cy - 2, cx + 4, cy - 2, 'o');
    c.set(cx - 3, cy - 1, 'x');
    c.set(cx + 3, cy - 1, 'x');
    c.set(cx, cy + 1, 'K');
    c.rect(cx - 2, cy + 3, cx + 2, cy + 3, 'K');
  } else if (view === 'side') {
    c.rect(cx + 4, cy - 2, cx + 6, cy - 2, 'o');
    c.set(cx + 5, cy - 1, 'x');
    c.set(cx + 7, cy + 1, 'K');
  }
  if (gear === 'wrap') {
    c.rect(cx - 5 + sideShift, cy - 6, cx + 5 + sideShift, cy - 4, 'V');
    c.rect(cx - 5 + sideShift, cy - 4, cx + 5 + sideShift, cy - 4, 'v');
    if (view !== 'back') c.poly([[cx - 4 + sideShift, cy + 2], [cx + 5 + sideShift, cy + 2], [cx + 4 + sideShift, cy + 7], [cx - 3 + sideShift, cy + 7]], 'v');
  } else if (gear === 'hat') {
    c.ellipse(cx + sideShift, cy - 5, 11, 3, 'W');
    c.ellipse(cx + sideShift, cy - 6, 7, 3, 'w');
    for (let x = cx - 10; x <= cx + 10; x += 3) c.set(x + sideShift, cy - 5, 'w');
    c.rect(cx - 3 + sideShift, cy + 3, cx + 3 + sideShift, cy + 4, 'V');
  } else if (gear === 'cap') {
    // a peaked officer's cap: olive crown, a dark band, a brass badge and a short brim
    c.rect(cx - 5 + sideShift, cy - 8, cx + 5 + sideShift, cy - 5, 's');
    c.rect(cx - 5 + sideShift, cy - 8, cx - 4 + sideShift, cy - 5, 't');
    c.rect(cx - 5 + sideShift, cy - 5, cx + 5 + sideShift, cy - 4, 'S');
    if (view === 'front') {
      c.rect(cx - 6, cy - 3, cx + 6, cy - 3, 'B');
      c.rect(cx - 1, cy - 7, cx + 1, cy - 6, 'd');
    } else if (view === 'side') {
      c.rect(cx + 4, cy - 3, cx + 9, cy - 3, 'B');
      c.set(cx + 3, cy - 6, 'd');
    }
    c.rect(cx - 3 + sideShift, cy + 3, cx + 3 + sideShift, cy + 4, 'V');
  } else if (gear === 'helmet') {
    c.ellipse(cx + sideShift, cy - 4, 7, 4, 's');
    c.rect(cx - 7 + sideShift, cy - 3, cx + 7 + sideShift, cy - 2, 'S');
    c.rect(cx - 6 + sideShift, cy - 7, cx - 4 + sideShift, cy - 5, 't');
    if (view === 'front') c.rect(cx - 1, cy - 6, cx + 1, cy - 4, 'z');
    c.rect(cx - 3 + sideShift, cy + 3, cx + 3 + sideShift, cy + 4, 'V');
  } else if (gear === 'band') {
    c.rect(cx - 5 + sideShift, cy - 5, cx + 5 + sideShift, cy - 4, 'z');
    c.rect(cx - 5 + sideShift, cy - 7, cx + 5 + sideShift, cy - 6, 'p');
    c.poly([[cx - 4 + sideShift, cy + 3], [cx + 4 + sideShift, cy + 3], [cx + 3 + sideShift, cy + 6], [cx - 3 + sideShift, cy + 6]], 'V');
  }
}

function torso(c: Canvas, x0: number, x1: number, y0: number, y1: number): void {
  c.poly([[x0, y0], [x1, y0], [x1 - 1, y1], [x0 + 1, y1]], 'q');
  for (let y = y0; y < y1; y++) {
    c.set(x0 + 1, y, 'u');
    c.set(x1 - 2, y, 'p');
    c.set(x1 - 3, y, 'p');
    if ((y * 3) % 11 === 0) for (let x = x0 + 4; x < x0 + 8; x++) c.set(x, y, 'p');
    if ((y * 5 + 3) % 13 === 0) for (let x = x1 - 9; x < x1 - 5; x++) c.set(x, y, 'u');
  }
  c.rect(x0 + 1, y1 - 3, x1 - 1, y1 - 2, 'p');
  c.rect(Math.round((x0 + x1) / 2) - 1, y1 - 3, Math.round((x0 + x1) / 2) + 1, y1 - 2, 'd');
  c.rect(x1 - 7, y1 - 6, x1 - 3, y1 - 3, 'S');
  c.rect(x1 - 7, y1 - 6, x1 - 3, y1 - 6, 's');
}

function arm(c: Canvas, x0: number, x1: number, y0: number, y1: number, hand = true): void {
  c.poly([[x0, y0], [x1, y0], [x1 - 1, y1], [x0 + 1, y1]], 'q');
  for (let y = y0; y < y1; y++) c.set(x1 - 1, y, 'p');
  c.set(x0, y0 + 1, 'u');
  if (hand) c.ellipse((x0 + x1) / 2, y1 + 1.5, 2, 2, 'k');
}

function leg(c: Canvas, x0: number, x1: number, y0: number, y1: number): void {
  c.rect(x0, y0, x1, y1, 'p');
  c.rect(x0, y0, x0, y1, 'q');
  c.rect(x0 - 1, y1 + 1, x1 + 1, y1 + 2, 'B');
  c.set(x0, y0 + 4, 'q');
  c.set(x1, y0 + 8, 'q');
}

function knife(c: Canvas, x: number, y: number): void {
  c.rect(x, y - 9, x + 1, y - 2, 'y');
  c.rect(x + 1, y - 9, x + 1, y - 3, 'Y');
  c.rect(x - 1, y - 2, x + 2, y - 1, 'b');
  c.rect(x, y - 1, x + 1, y + 1, 'b');
}

function front(variant: number, step: 0 | 1 | 2, attack: boolean): Bitmap {
  const c = new Canvas(36, 56);
  const lift1 = step === 1 ? 4 : 0;
  const lift2 = step === 2 ? 4 : 0;
  leg(c, 11, 16, 38, 51 - lift1);
  leg(c, 20, 25, 38, 51 - lift2);
  torso(c, 9, 27, 17, 40);
  if (attack) {
    // lunging: right arm cocked high with the blade, left hand forward
    arm(c, 27, 31, 18, 29, true);
    c.poly([[27, 18], [31, 14], [33, 6], [30, 5]], 'q');
    c.ellipse(32, 5, 2, 2, 'k');
    knife(c, 31, 4);
    arm(c, 5, 9, 20, 36);
  } else {
    arm(c, 5, 9, 18, 36);
    arm(c, 27, 31, 18, 36);
    knife(c, 31, 44);
    c.set(31, 36, 'k');
  }
  if (variant === 4) {
    c.rect(4, 32, 11, 40, 'b');
    c.rect(4, 32, 11, 33, 'd');
    c.rect(7, 35, 8, 36, 'd');
    c.rect(9, 17, 10, 32, 'w');
  }
  c.rect(14, 15, 22, 17, 'k');
  head(c, 18, attack ? 9 : 10, GEAR[variant]!, 'front');
  c.ink();
  return toBitmap(c, variant);
}

function side(variant: number, step: 0 | 1 | 2): Bitmap {
  const c = new Canvas(36, 56);
  const s = step === 1 ? 1 : step === 2 ? -1 : 0;
  if (variant === 0 || variant === 2) {
    c.poly([[7, 18], [14, 17], [14, 33], [8, 34]], 'S');
    c.rect(8, 19, 9, 32, 's');
    c.rect(7, 20, 13, 21, 'b');
  }
  // far leg, then torso, then near leg
  c.poly([[15 - s * 3, 38], [19 - s * 3, 38], [18 - s * 5, 52], [14 - s * 5, 52]], 'p');
  c.rect(13 - s * 5, 53, 19 - s * 5, 54, 'B');
  c.poly([[12, 17], [24, 19], [23, 40], [12, 40]], 'q');
  for (let y = 19; y < 38; y++) {
    c.set(13, y, 'u');
    c.set(22, y, 'p');
  }
  c.rect(12, 37, 23, 38, 'p');
  c.rect(16, 37, 18, 38, 'd');
  c.poly([[16 + s * 3, 38], [21 + s * 3, 38], [21 + s * 5, 52], [16 + s * 5, 52]], 'p');
  c.rect(16 + s * 5, 53, 24 + s * 5, 54, 'B');
  c.set(17 + s * 3, 44, 'q');
  // near arm swings against the leg
  c.poly([[15, 19], [20, 19], [20 + s * 3, 36], [16 + s * 3, 36]], 'q');
  c.ellipse(18 + s * 3, 38, 2, 2, 'k');
  c.rect(15, 14, 21, 17, 'k');
  head(c, 19, 10, GEAR[variant]!, 'side');
  c.ink();
  return toBitmap(c, variant);
}

function back(variant: number, step: 0 | 1 | 2): Bitmap {
  const c = new Canvas(36, 56);
  const lift1 = step === 1 ? 4 : 0;
  const lift2 = step === 2 ? 4 : 0;
  leg(c, 11, 16, 38, 51 - lift1);
  leg(c, 20, 25, 38, 51 - lift2);
  torso(c, 9, 27, 17, 40);
  c.rect(11, 18, 25, 30, variant === 1 ? 'p' : 'S');
  c.rect(12, 19, 24, 20, variant === 1 ? 'q' : 's');
  c.rect(11, 25, 25, 25, 'o');
  c.rect(17, 18, 18, 30, 'o');
  arm(c, 5, 9, 18, 36);
  arm(c, 27, 31, 18, 36);
  if (variant === 4) {
    c.rect(24, 32, 31, 40, 'b');
    c.rect(24, 32, 31, 33, 'd');
    c.rect(26, 17, 27, 32, 'w');
  }
  c.rect(14, 15, 22, 17, 'k');
  head(c, 18, 10, GEAR[variant]!, 'back');
  c.ink();
  return toBitmap(c, variant);
}

function body(variant: number): Bitmap {
  const c = new Canvas(52, 16);
  c.poly([[4, 8], [30, 5], [32, 12], [6, 14]], 'q');
  c.rect(30, 6, 44, 8, 'p');
  c.rect(30, 9, 44, 11, 'p');
  c.rect(43, 7, 47, 12, 'B');
  c.ellipse(6, 8, 4, 4, 'k');
  c.rect(2, 4, 8, 5, GEAR[variant] === 'hood' ? 'p' : 'V');
  c.poly([[14, 5], [22, 2], [24, 4], [16, 7]], 'q');
  c.rect(22, 10, 25, 12, 'z');
  c.ink();
  return toBitmap(c, variant);
}

function sleeper(variant: number): Bitmap {
  const c = new Canvas(52, 16);
  c.rect(1, 12, 50, 14, 'w');
  c.rect(1, 12, 50, 12, 'W');
  c.poly([[4, 8], [30, 5], [32, 12], [6, 14]], 'q');
  c.ellipse(6, 8, 4, 4, 'k');
  c.rect(2, 4, 8, 5, GEAR[variant] === 'hood' ? 'p' : 'V');
  c.poly([[13, 5], [46, 4], [48, 11], [13, 13]], 'v');
  c.rect(13, 5, 46, 5, 'W');
  for (let x = 18; x < 46; x += 7) c.rect(x, 6, x + 1, 11, 'V');
  c.rect(44, 6, 48, 10, 'B');
  c.ink();
  return toBitmap(c, variant);
}

export type EnemyView = 'front' | 'side' | 'back';

const cache = new Map<string, Bitmap>();

/** Mirrors a bitmap left-right (side view faces right; the renderer flips for left). */
export function flipBitmap(b: Bitmap): Bitmap {
  const px: (RGB | null)[] = [];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) px.push(b.px[y * b.w + (b.w - 1 - x)]!);
  return { w: b.w, h: b.h, px };
}

export function enemyBitmap(
  variant: number,
  view: EnemyView,
  step: 0 | 1 | 2,
  attack: boolean,
  dead: boolean,
  flip: boolean,
  asleep = false,
): Bitmap {
  const key = `${variant}|${asleep ? 'sleep' : dead ? 'dead' : attack ? 'atk' : view}|${step}|${flip ? 1 : 0}`;
  let b = cache.get(key);
  if (!b) {
    if (asleep) b = sleeper(variant);
    else if (dead) b = body(variant);
    else if (attack) b = front(variant, 0, true);
    else if (view === 'front') b = front(variant, step, false);
    else if (view === 'side') b = side(variant, step);
    else b = back(variant, step);
    if (flip) b = flipBitmap(b);
    cache.set(key, b);
  }
  return b;
}

/** Every distinct frame, for tests and the sprite-sheet dump. */
export function allEnemyFrames(): Bitmap[] {
  const out: Bitmap[] = [];
  for (let v = 0; v < 8; v++) {
    for (const view of ['front', 'side', 'back'] as const) {
      for (const step of [0, 1, 2] as const) out.push(enemyBitmap(v, view, step, false, false, false));
    }
    out.push(enemyBitmap(v, 'front', 0, true, false, false));
    out.push(enemyBitmap(v, 'front', 0, false, true, false));
    out.push(enemyBitmap(v, 'front', 0, false, true, false, true));
  }
  return out;
}
