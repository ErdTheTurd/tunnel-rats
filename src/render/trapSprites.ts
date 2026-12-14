import { type Bitmap, Canvas } from './sprites';

/**
 * Booby-trap pieces, painted shape by shape. Each is deliberately a little
 * crooked: lashings, nicks in the wood and uneven spikes, because a man made
 * them in the dark with a knife and some wire.
 */

function buildViper(): Bitmap {
  const c = new Canvas(13, 40);
  // the string it hangs from
  c.rect(6, 0, 6, 6, 'u');
  // body: a lazy S, light belly on the inside of each bend
  const path: [number, number][] = [];
  for (let y = 6; y < 33; y++) path.push([6 + Math.round(Math.sin((y - 6) * 0.42) * 3.2), y]);
  path.forEach(([x, y], i) => {
    c.set(x - 1, y, 'p');
    c.set(x, y, 'P');
    c.set(x + 1, y, 'p');
    if (i % 5 === 2) {
      c.set(x, y, 'y');
      c.set(x - 1, y, 'P');
    }
    if (i % 5 === 3) c.set(x + 1, y, 'P');
  });
  // wedge head, tipped up to strike
  c.poly([[3, 33], [10, 33], [8, 39], [5, 39]], 'p');
  c.set(5, 35, 'y');
  c.set(8, 35, 'y');
  c.set(6, 33, 'P');
  c.set(7, 33, 'P');
  c.set(6, 39, 'z');
  c.ink();
  return c.toBitmap();
}

function buildHornetBox(): Bitmap {
  const c = new Canvas(20, 17);
  // lashed bamboo-and-plank box, lid slid a finger-width open
  c.rect(1, 6, 18, 15, 'b');
  c.rect(1, 6, 18, 7, 'c');
  for (let y = 9; y < 15; y += 3) c.rect(1, y, 18, y, 'a');
  c.rect(1, 6, 1, 15, 'a');
  c.rect(18, 6, 18, 15, 'a');
  c.rect(0, 4, 19, 6, 'a');
  c.rect(1, 4, 18, 4, 'b');
  c.rect(5, 6, 14, 7, 'i');
  // grey paper nest glimpsed through the gap
  c.ellipse(9, 6, 3, 1.4, 'j');
  // lashing
  c.rect(6, 4, 7, 15, 'g');
  c.set(6, 10, 'f');
  c.set(7, 12, 'f');
  // the odd hornet escaping
  for (const [x, y] of [[3, 1], [12, 0], [16, 3], [8, 2]] as const) {
    c.set(x, y, 'y');
    c.set(x + 1, y, 'i');
  }
  c.ink();
  return c.toBitmap();
}

function buildNail(): Bitmap {
  const c = new Canvas(11, 13);
  // a scrap of board with a nail driven up through it
  c.poly([[0, 10], [10, 9], [10, 12], [0, 12]], 'b');
  c.rect(0, 10, 10, 10, 'c');
  c.rect(0, 12, 10, 12, 'a');
  c.set(7, 11, 'a');
  c.rect(5, 6, 5, 9, 'N');
  c.set(5, 5, 'u');
  // brass case seated on the point
  c.rect(4, 2, 6, 6, 'r');
  c.rect(4, 2, 4, 6, 'l');
  c.rect(6, 3, 6, 6, 'y');
  c.rect(4, 1, 6, 1, 'N');
  c.ink();
  return c.toBitmap();
}

function buildMace(): Bitmap {
  const c = new Canvas(22, 44);
  // rope into iron chain: pale links so the string of it shows against the dark roof
  c.rect(10, 0, 11, 4, 'g');
  c.set(10, 1, 'f');
  c.set(11, 3, 'f');
  for (let y = 5; y < 26; y++) {
    const link = y % 4 < 2;
    c.set(10 + (y % 2), y, link ? 'N' : 'n');
    c.set(11 - (y % 2), y, link ? 'm' : 'M');
    if (y % 4 === 0) c.set(10, y, 'u');
  }
  // wooden ball bound in iron, spikes every which way
  c.ellipse(11, 33, 7, 7, 'c');
  c.ellipse(10, 32, 5, 5, 'b');
  c.ellipse(9, 30, 2, 2, 'd');
  c.rect(4, 33, 18, 33, 'N');
  c.rect(11, 26, 11, 40, 'N');
  c.rect(5, 34, 17, 34, 'm');
  c.set(8, 29, 'u');
  c.set(9, 28, 'u');
  const spikes: [number, number, number, number][] = [
    [11, 25, 11, 22], [4, 28, 1, 25], [18, 28, 21, 25], [3, 33, 0, 33], [19, 33, 21, 33],
    [5, 38, 2, 41], [17, 38, 20, 41], [11, 40, 11, 43], [7, 26, 5, 23], [15, 26, 17, 23],
  ];
  for (const [x0, y0, x1, y1] of spikes) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n);
      const y = Math.round(y0 + ((y1 - y0) * i) / n);
      c.set(x, y, i > n - 2 ? 'u' : i > n - 3 ? 'N' : 'n');
    }
  }
  c.ink();
  return c.toBitmap();
}

/** Turned clay beside a hidden device: paler and more orange than the trodden floor, with crumbs. */
function buildDisturbedDirt(): Bitmap {
  const c = new Canvas(18, 7);
  c.poly([[0, 6], [2, 3], [6, 1], [11, 1], [15, 3], [17, 6]], 'C');
  c.poly([[3, 6], [5, 3], [8, 2], [12, 2], [14, 4], [15, 6]], 'L');
  c.rect(7, 2, 10, 2, 'L');
  c.rect(0, 6, 17, 6, 'D');
  for (const [x, y] of [[1, 5], [16, 5], [9, 0], [13, 0], [4, 4]] as const) c.set(x, y, 'L');
  c.set(11, 3, 'D');
  c.set(6, 4, 'D');
  return c.toBitmap();
}

/** A vine cut clean through: the sap-wet end is paler than the old growth. */
function buildCutVine(): Bitmap {
  const c = new Canvas(6, 18);
  for (let y = 0; y < 14; y++) {
    const x = 2 + Math.round(Math.sin(y * 0.5) * 1);
    c.set(x, y, 'V');
    c.set(x + 1, y, y % 3 === 0 ? 'P' : 'p');
  }
  c.rect(1, 13, 4, 14, 'W');
  c.set(2, 15, 'V');
  c.set(3, 16, 'p');
  c.set(1, 17, 'W');
  c.ink();
  return c.toBitmap();
}

function buildWhipArched(): Bitmap {
  const c = new Canvas(34, 30);
  // a green bamboo pole pegged down at the foot, bent over and held by a trip pin
  for (let t = 0; t <= 1; t += 0.02) {
    const x = Math.round(3 + t * 28);
    const y = Math.round(28 - Math.sin(t * Math.PI) * 24 - t * 3);
    c.set(x, y, 'q');
    c.set(x, y + 1, t > 0.5 ? 'Q' : 'q');
    c.set(x + 1, y, 'Q');
  }
  for (let t = 0.1; t < 0.95; t += 0.09) {
    const x = Math.round(3 + t * 28);
    const y = Math.round(28 - Math.sin(t * Math.PI) * 24 - t * 3);
    c.set(x, y - 2, 'u');
    c.set(x, y - 1, 'u');
    c.set(x + 1, y + 3, 'u');
  }
  c.rect(1, 26, 4, 29, 'a');
  c.rect(30, 26, 32, 29, 'b');
  c.rect(31, 22, 31, 27, 'c');
  c.ink();
  return c.toBitmap();
}

function buildWhipSprung(): Bitmap {
  const c = new Canvas(34, 16);
  c.poly([[0, 8], [33, 5], [33, 10], [0, 11]], 'q');
  c.rect(0, 10, 33, 10, 'Q');
  for (let x = 3; x < 33; x += 4) {
    c.rect(x, 1 + (x % 3), x, 7, 'u');
    c.rect(x + 1, 11, x + 1, 14 - (x % 3), 'u');
  }
  for (let x = 6; x < 32; x += 9) c.rect(x, 7, x + 1, 10, 'g');
  c.ink();
  return c.toBitmap();
}

function buildArrowLoaded(): Bitmap {
  const c = new Canvas(24, 26);
  // peg driven into the floor, crossbow lashed to it
  c.rect(11, 14, 13, 25, 'b');
  c.rect(11, 14, 11, 25, 'a');
  // stock
  c.poly([[2, 10], [22, 9], [22, 13], [2, 14]], 'c');
  c.rect(2, 10, 22, 10, 'd');
  c.rect(2, 13, 22, 13, 'b');
  // bow limbs bent back, string drawn
  c.poly([[3, 3], [6, 4], [8, 11], [5, 11]], 'a');
  c.poly([[3, 21], [6, 20], [8, 12], [5, 12]], 'a');
  for (let y = 4; y < 21; y++) c.set(Math.max(4, 5 - Math.abs(12 - y) / 2 | 0), y, 'w');
  // arrow, tip toward the corridor
  c.rect(5, 11, 23, 11, 'u');
  c.set(23, 11, 'N');
  c.set(22, 11, 'N');
  c.rect(5, 10, 6, 10, 'z');
  c.rect(5, 12, 6, 12, 'z');
  // trigger line tied off
  c.rect(15, 13, 15, 16, 'w');
  c.ink();
  return c.toBitmap();
}

function buildArrowSpent(): Bitmap {
  const c = new Canvas(24, 26);
  c.rect(11, 14, 13, 25, 'b');
  c.rect(11, 14, 11, 25, 'a');
  c.poly([[2, 10], [22, 9], [22, 13], [2, 14]], 'c');
  c.rect(2, 10, 22, 10, 'd');
  c.rect(2, 13, 22, 13, 'b');
  c.poly([[5, 6], [8, 8], [8, 11], [5, 10]], 'a');
  c.poly([[5, 17], [8, 15], [8, 12], [5, 13]], 'a');
  c.rect(6, 7, 6, 8, 'w');
  c.rect(6, 15, 6, 16, 'w');
  c.ink();
  return c.toBitmap();
}

function buildDeadfall(): Bitmap {
  const c = new Canvas(34, 18);
  // two rope slings, then a split log with the bark still on
  c.rect(7, 0, 7, 4, 'g');
  c.rect(26, 0, 26, 4, 'g');
  c.poly([[1, 6], [32, 5], [33, 11], [31, 16], [2, 17], [0, 11]], 'a');
  c.rect(2, 7, 31, 8, 'b');
  c.rect(3, 9, 30, 9, 'c');
  for (let x = 3; x < 31; x += 4) c.rect(x, 6 + (x % 3), x, 16 - (x % 2), 'd');
  for (let x = 5; x < 30; x += 7) c.rect(x, 12, x + 2, 12, 'a');
  c.ellipse(1, 11, 1.5, 5, 'd');
  c.ellipse(32, 11, 1.5, 5, 'd');
  c.rect(6, 4, 8, 6, 'f');
  c.rect(25, 4, 27, 6, 'f');
  c.ink();
  return c.toBitmap();
}

function buildCan(): Bitmap {
  const c = new Canvas(11, 15);
  c.rect(1, 2, 9, 13, 'M');
  c.rect(1, 2, 2, 13, 'n');
  c.rect(8, 2, 9, 13, 'M');
  c.rect(3, 2, 7, 13, 'm');
  c.rect(3, 5, 7, 8, 'z');
  c.rect(4, 6, 6, 6, 'u');
  c.rect(1, 1, 9, 1, 'N');
  c.rect(1, 13, 9, 13, 'M');
  // grenade spoon and pin ring showing at the mouth
  c.rect(4, 0, 6, 0, 'n');
  c.set(8, 0, 'y');
  c.set(9, 1, 'y');
  // wire hitch
  c.rect(10, 8, 10, 12, 'w');
  c.ink();
  return c.toBitmap();
}

export const TRAP_ART = {
  viper: buildViper(),
  hornets: buildHornetBox(),
  nail: buildNail(),
  mace: buildMace(),
  whipArched: buildWhipArched(),
  whipSprung: buildWhipSprung(),
  arrowLoaded: buildArrowLoaded(),
  arrowSpent: buildArrowSpent(),
  deadfall: buildDeadfall(),
  can: buildCan(),
  dirt: buildDisturbedDirt(),
  cutVine: buildCutVine(),
};
