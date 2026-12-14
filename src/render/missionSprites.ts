import { Canvas, type Bitmap } from './sprites';

/**
 * Hand-built props for the ten missions. Same recipe as the rest of the sprites: shapes on a small
 * grid, inked, with a lit left edge and a shadowed right edge, in the shared palette letters.
 */

function bound(): Bitmap {
  // a prisoner sitting against a post, wrists lashed behind it, head down
  const c = new Canvas(30, 38);
  c.rect(19, 2, 22, 35, 'b');
  c.rect(19, 2, 19, 35, 'd');
  c.poly([[5, 17], [18, 15], [19, 30], [4, 32]], 't');
  c.poly([[5, 17], [8, 16], [7, 31], [4, 32]], 's');
  c.rect(14, 18, 18, 30, 'S');
  c.poly([[2, 31], [18, 29], [20, 36], [1, 37]], 'S');
  c.rect(3, 33, 8, 36, 'k');
  c.ellipse(11, 10, 5, 6, 'k');
  c.rect(6, 4, 15, 6, 'a');
  c.rect(6, 8, 15, 9, 'u');
  c.set(9, 11, 'K');
  c.set(13, 11, 'K');
  c.rect(9, 14, 13, 14, 'K');
  c.rect(8, 13, 14, 16, 'k');
  c.rect(5, 17, 18, 18, 'c');
  c.rect(5, 24, 18, 25, 'c');
  c.rect(17, 20, 21, 21, 'c');
  c.set(20, 25, 'N');
  c.ink();
  return c.toBitmap();
}

function standing(step: 0 | 1 | 2): Bitmap {
  const c = new Canvas(26, 50);
  const l1 = step === 1 ? 3 : 0;
  const l2 = step === 2 ? 3 : 0;
  c.rect(7, 30, 11, 46 - l1, 'S');
  c.rect(7, 30, 7, 46 - l1, 's');
  c.rect(14, 30, 18, 46 - l2, 'S');
  c.rect(14, 30, 14, 46 - l2, 's');
  c.rect(6, 47 - l1, 12, 48 - l1, 'a');
  c.rect(13, 47 - l2, 19, 48 - l2, 'a');
  c.poly([[5, 14], [20, 14], [19, 32], [6, 32]], 's');
  c.rect(5, 14, 6, 31, 't');
  c.rect(18, 14, 19, 31, 'S');
  c.rect(6, 31, 19, 32, 'a');
  c.poly([[2, 15], [6, 15], [6, 34], [3, 34]], 's');
  c.poly([[19, 15], [23, 15], [22, 34], [19, 34]], 's');
  c.rect(3, 35, 5, 37, 'k');
  c.rect(20, 35, 22, 37, 'k');
  c.rect(2, 33, 6, 33, 'c');
  c.rect(19, 33, 23, 33, 'c');
  c.rect(10, 11, 15, 14, 'k');
  c.ellipse(12.5, 7, 5, 6, 'k');
  c.rect(7, 1, 18, 4, 'a');
  c.rect(7, 2, 8, 8, 'a');
  c.rect(7, 4, 18, 5, 'u');
  c.set(10, 8, 'K');
  c.set(15, 8, 'K');
  c.rect(10, 11, 15, 11, 'K');
  c.ink();
  return c.toBitmap();
}

function docs(): Bitmap {
  const c = new Canvas(18, 12);
  c.rect(1, 6, 16, 10, 'S');
  c.rect(1, 6, 16, 6, 't');
  c.rect(1, 10, 16, 10, 'a');
  c.rect(1, 6, 1, 10, 'a');
  // papers fanned out of the open lid, one tied with string
  c.poly([[3, 6], [12, 1], [15, 3], [6, 7]], 'u');
  c.poly([[5, 6], [14, 2], [16, 4], [8, 7]], 'H');
  c.rect(5, 3, 10, 3, 'j');
  c.rect(6, 5, 11, 5, 'j');
  c.rect(2, 8, 15, 8, 'w');
  c.set(8, 8, 'z');
  c.ink();
  return c.toBitmap();
}

function cache(): Bitmap {
  const c = new Canvas(44, 30);
  // canvas tarp over a stack of rice sacks and two crates
  c.poly([[2, 28], [4, 12], [14, 6], [30, 5], [41, 11], [43, 28]], 'S');
  c.poly([[2, 28], [4, 12], [8, 10], [7, 28]], 's');
  for (let x = 9; x < 41; x += 6) c.rect(x, 8 + (x % 5), x + 1, 27, 'a');
  c.rect(4, 21, 20, 28, 'b');
  c.rect(4, 21, 20, 22, 'd');
  c.rect(12, 21, 12, 28, 'a');
  c.rect(22, 18, 40, 28, 'q');
  c.rect(22, 18, 40, 19, 'u');
  c.rect(22, 27, 40, 28, 'Q');
  for (let x = 25; x < 40; x += 5) c.rect(x, 20, x, 26, 'Q');
  c.rect(30, 22, 33, 23, 'z');
  c.rect(1, 26, 4, 29, 'a');
  c.rect(38, 24, 43, 27, 'a');
  c.rect(8, 14, 14, 15, 't');
  c.ink();
  return c.toBitmap();
}

function radio(): Bitmap {
  const c = new Canvas(26, 24);
  c.rect(2, 8, 21, 21, 'S');
  c.rect(2, 8, 21, 9, 't');
  c.rect(2, 20, 21, 21, 'a');
  c.rect(4, 11, 12, 15, 'M');
  for (let x = 5; x < 12; x += 2) c.rect(x, 12, x, 13, 'y');
  c.rect(8, 11, 8, 15, 'z');
  c.rect(14, 11, 15, 12, 'N');
  c.rect(18, 11, 19, 12, 'N');
  for (let x = 5; x < 20; x += 3) c.rect(x, 17, x + 1, 18, 'n');
  c.set(19, 17, 'z');
  c.rect(21, 6, 21, 12, 'n');
  c.poly([[22, 0], [23, 0], [23, 14], [22, 14]], 'n');
  c.rect(23, 14, 24, 22, 'w');
  c.ink();
  return c.toBitmap();
}

function marker(): Bitmap {
  const c = new Canvas(14, 24);
  c.rect(6, 2, 7, 21, 'b');
  c.rect(6, 2, 6, 21, 'd');
  c.poly([[7, 3], [13, 4], [11, 7], [13, 10], [7, 9]], 'z');
  c.rect(7, 4, 11, 4, 'H');
  c.ellipse(4, 21, 3, 2, 'j');
  c.ellipse(10, 21, 3, 2, 'j');
  c.ellipse(7, 19, 3, 2, 'n');
  c.rect(3, 22, 11, 22, 'a');
  c.ink();
  return c.toBitmap();
}

function tags(): Bitmap {
  const c = new Canvas(16, 12);
  c.rect(1, 9, 14, 10, 'a');
  c.poly([[2, 3], [7, 2], [8, 8], [3, 9]], 'N');
  c.poly([[8, 4], [13, 3], [14, 8], [9, 9]], 'n');
  c.rect(4, 4, 5, 4, 'M');
  c.rect(10, 5, 11, 5, 'M');
  c.set(6, 6, 'M');
  for (let i = 0; i < 6; i++) c.set(1 + i * 2, 1 + (i % 2), 'N');
  c.set(7, 1, 'N');
  c.ink();
  return c.toBitmap();
}

function ammoStore(): Bitmap {
  const c = new Canvas(44, 30);
  c.rect(2, 14, 20, 28, 'b');
  c.rect(2, 14, 20, 15, 'd');
  c.rect(2, 21, 20, 21, 'a');
  c.rect(10, 14, 10, 28, 'a');
  c.rect(22, 18, 41, 28, 'b');
  c.rect(22, 18, 41, 19, 'd');
  c.rect(30, 18, 30, 28, 'a');
  c.rect(6, 4, 17, 13, 'b');
  c.rect(6, 4, 17, 5, 'd');
  c.rect(11, 4, 11, 13, 'a');
  // brass shells standing in an open crate
  for (let x = 24; x < 40; x += 3) {
    c.rect(x, 9, x + 1, 17, 'r');
    c.rect(x, 9, x, 17, 'l');
    c.set(x, 8, 'N');
    c.set(x + 1, 8, 'n');
  }
  c.rect(23, 14, 40, 14, 'a');
  c.rect(13, 22, 18, 26, 'z');
  c.rect(26, 24, 30, 26, 'z');
  c.ink();
  return c.toBitmap();
}

function mapCase(): Bitmap {
  const c = new Canvas(18, 14);
  c.rect(2, 4, 15, 12, 'Q');
  c.rect(2, 4, 15, 5, 'q');
  c.rect(2, 11, 15, 12, 'a');
  c.rect(2, 4, 2, 12, 'q');
  c.rect(4, 2, 13, 3, 'b');
  c.rect(7, 6, 10, 8, 'r');
  c.rect(8, 7, 9, 7, 'l');
  c.rect(3, 9, 14, 9, 'a');
  c.poly([[1, 3], [3, 3], [3, 11], [1, 11]], 'b');
  c.set(14, 0, 'u');
  c.rect(12, 0, 15, 1, 'u');
  c.ink();
  return c.toBitmap();
}

function ledger(): Bitmap {
  const c = new Canvas(18, 12);
  c.rect(1, 8, 16, 10, 'b');
  c.poly([[2, 8], [9, 3], [16, 7], [9, 10]], 'z');
  c.poly([[4, 7], [9, 4], [13, 6], [9, 8]], 'u');
  c.rect(6, 6, 11, 6, 'j');
  c.rect(7, 5, 10, 5, 'j');
  c.rect(8, 8, 8, 9, 'a');
  c.ink();
  return c.toBitmap();
}

function medCrate(): Bitmap {
  const c = new Canvas(20, 16);
  c.rect(1, 3, 18, 14, 'S');
  c.rect(1, 3, 18, 4, 't');
  c.rect(1, 13, 18, 14, 'a');
  c.rect(1, 3, 1, 14, 's');
  c.rect(7, 5, 12, 12, 'u');
  c.rect(9, 6, 10, 11, 'z');
  c.rect(8, 8, 11, 9, 'z');
  c.rect(3, 6, 4, 8, 'j');
  c.rect(15, 6, 16, 8, 'j');
  c.ink();
  return c.toBitmap();
}

function camera(): Bitmap {
  const c = new Canvas(18, 12);
  c.rect(2, 3, 12, 9, 'M');
  c.rect(2, 3, 12, 4, 'm');
  c.rect(3, 4, 11, 4, 'N');
  c.ellipse(7, 7, 3, 3, 'm');
  c.ellipse(7, 7, 2, 2, 'l');
  c.set(6, 6, 'u');
  c.rect(10, 1, 12, 2, 'n');
  c.rect(13, 5, 16, 10, 'y');
  c.rect(13, 5, 16, 5, 'j');
  c.rect(13, 9, 16, 10, 'Y');
  c.rect(14, 7, 15, 8, 'z');
  c.ink();
  return c.toBitmap();
}

function charge(spark: boolean): Bitmap {
  const c = new Canvas(16, 12);
  c.poly([[2, 4], [13, 3], [14, 10], [3, 11]], 'S');
  c.rect(2, 4, 3, 10, 's');
  c.rect(3, 4, 13, 5, 't');
  c.rect(5, 6, 10, 7, 'b');
  c.rect(6, 5, 6, 10, 'a');
  c.rect(9, 5, 9, 10, 'a');
  c.rect(11, 1, 12, 3, 'z');
  c.rect(12, 0, 12, 1, 'w');
  if (spark) {
    c.set(13, 0, 'l');
    c.set(14, 1, 'r');
    c.set(12, 0, 'l');
    c.set(13, 1, 'l');
  }
  c.ink();
  return c.toBitmap();
}

export const MISSION_ART = {
  pow: bound(),
  docs: docs(),
  cache: cache(),
  radio: radio(),
  marker: marker(),
  tags: tags(),
  ammostore: ammoStore(),
  mapcase: mapCase(),
  ledger: ledger(),
  medcrate: medCrate(),
  camera: camera(),
  charge: [charge(false), charge(true)],
  powStand: [standing(0), standing(1), standing(2)],
} as const;

/** World width of each prop, in cells. */
export const MISSION_WIDTH: Record<string, number> = {
  pow: 0.5,
  docs: 0.3,
  cache: 0.95,
  radio: 0.42,
  marker: 0.26,
  tags: 0.2,
  ammostore: 0.95,
  mapcase: 0.26,
  ledger: 0.26,
  medcrate: 0.3,
  camera: 0.24,
  charge: 0.26,
};
