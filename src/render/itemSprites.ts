import type { ItemKind } from '../game/types';
import { type Bitmap, Canvas } from './sprites';
import { GEAR_ART, GEAR_WORLD_W } from './gearSprites';
import { brushIcon, shovelIcon } from './toolSprites';

/**
 * Hand-built pixel art for things you can pick up (16x16, also used as the pack icons)
 * and for the furnishings that make rooms recognisable.
 */

function line(c: Canvas, x0: number, y0: number, x1: number, y1: number, ch: string, thick = 1): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps);
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    c.set(x, y, ch);
    if (thick > 1) {
      c.set(x + 1, y, ch);
      if (thick > 2) c.set(x, y + 1, ch);
    }
  }
}

function icon(draw: (c: Canvas) => void): Bitmap {
  const c = new Canvas(16, 16);
  draw(c);
  c.ink();
  return c.toBitmap();
}

function ammo(c: Canvas): void {
  for (const x of [2, 6, 10]) {
    c.rect(x, 6, x + 2, 12, 'q');
    c.rect(x + 2, 6, x + 2, 12, 'Q');
    c.rect(x + 1, 3, x + 1, 5, 'n');
    c.set(x, 5, 'm');
    c.set(x + 2, 5, 'm');
    c.set(x + 1, 6, 'y');
  }
  c.rect(1, 9, 14, 11, 'u');
  c.rect(1, 11, 14, 11, 'j');
  c.set(7, 10, 'j');
  c.set(11, 9, 'j');
}

function bandage(c: Canvas): void {
  c.rect(2, 4, 13, 12, 'u');
  c.rect(2, 12, 13, 12, 'j');
  c.rect(13, 4, 13, 11, 'j');
  c.rect(2, 4, 13, 4, 'W');
  c.rect(7, 5, 8, 11, 'z');
  c.rect(5, 7, 10, 8, 'z');
  c.set(8, 11, 'D');
  c.set(10, 8, 'D');
}

function matches(c: Canvas): void {
  for (const x of [4, 7, 10]) {
    c.rect(x, 3, x, 7, 'b');
    c.set(x, 2, 'z');
    c.set(x, 3, 'z');
  }
  c.rect(2, 7, 13, 13, 'c');
  c.rect(2, 13, 13, 13, 'd');
  c.rect(2, 9, 13, 11, 'z');
  c.rect(3, 10, 12, 10, 'y');
  c.set(5, 9, 'y');
  c.set(9, 11, 'y');
}

function battery(c: Canvas): void {
  c.rect(6, 1, 9, 2, 'n');
  c.rect(4, 3, 11, 14, 'M');
  c.rect(4, 3, 5, 14, 'm');
  c.rect(11, 3, 11, 14, 'i');
  c.rect(4, 6, 11, 10, 'y');
  c.rect(4, 6, 5, 10, 'q');
  c.rect(11, 6, 11, 10, 'Q');
  c.poly([[8, 6], [6, 9], [8, 9], [7, 11], [10, 8], [8, 8]], 'i');
  c.rect(4, 3, 4, 14, 'N');
}

function knife(c: Canvas): void {
  c.poly([[13, 1], [14, 2], [8, 10], [5, 8]], 'n');
  line(c, 13, 1, 6, 8, 'N');
  line(c, 14, 2, 8, 10, 'M');
  line(c, 4, 7, 9, 11, 'M', 2);
  line(c, 2, 14, 7, 10, 'b', 3);
  line(c, 3, 14, 6, 11, 'a');
  c.set(2, 14, 'd');
}

function cutters(c: Canvas): void {
  line(c, 3, 14, 8, 8, 'z', 2);
  line(c, 12, 14, 8, 8, 'z', 2);
  line(c, 3, 15, 8, 9, 'D');
  line(c, 8, 8, 5, 1, 'n', 2);
  line(c, 9, 8, 11, 1, 'n', 2);
  line(c, 6, 1, 6, 4, 'N');
  line(c, 10, 1, 10, 4, 'N');
  c.set(8, 8, 'N');
  c.set(8, 9, 'M');
}

function charge(c: Canvas): void {
  line(c, 8, 5, 12, 1, 'u');
  c.set(13, 1, 'y');
  c.set(12, 0, 'y');
  c.rect(2, 5, 13, 14, 'S');
  c.rect(2, 12, 13, 14, 's');
  c.rect(2, 5, 3, 14, 't');
  c.poly([[2, 5], [13, 5], [13, 8], [8, 10], [2, 8]], 'S');
  line(c, 2, 8, 8, 10, 's');
  line(c, 13, 8, 8, 10, 's');
  c.rect(7, 9, 9, 11, 'q');
  c.set(8, 10, 'Q');
  c.rect(5, 5, 5, 14, 'D');
  c.rect(10, 5, 10, 14, 'D');
}

function bar(c: Canvas): void {
  line(c, 2, 14, 11, 4, 'n', 2);
  line(c, 3, 14, 12, 5, 'M');
  line(c, 11, 4, 13, 2, 'n', 2);
  c.set(14, 3, 'n');
  c.set(14, 2, 'N');
  c.set(13, 1, 'N');
  line(c, 2, 15, 4, 13, 'N');
  line(c, 10, 4, 12, 3, 'N');
}

function key(c: Canvas): void {
  c.ellipse(5, 5, 3.4, 3.4, 'M');
  c.ellipse(5, 5, 1.6, 1.6, '.');
  line(c, 3, 3, 6, 2, 'n');
  line(c, 7, 7, 13, 13, 'n', 2);
  line(c, 8, 7, 14, 13, 'M');
  c.rect(11, 9, 13, 10, 'n');
  c.rect(13, 12, 15, 13, 'n');
  c.set(9, 8, 'N');
}

function brasskey(c: Canvas): void {
  c.ellipse(4.5, 5, 3, 3, 'y');
  c.ellipse(4.5, 5, 1.2, 1.2, 'i');
  c.rect(7, 5, 13, 6, 'y');
  c.rect(7, 6, 13, 6, 'Q');
  c.rect(11, 7, 11, 9, 'y');
  c.rect(13, 7, 13, 8, 'y');
  c.set(3, 3, 'W');
}

function note(c: Canvas): void {
  c.poly([[3, 3], [12, 2], [13, 12], [4, 13]], 'u');
  c.rect(4, 5, 11, 5, 'j');
  c.rect(4, 7, 9, 7, 'j');
  c.rect(5, 9, 10, 9, 'i');
  c.set(12, 12, 'j');
}

function intel(c: Canvas): void {
  c.rect(4, 2, 11, 6, 'u');
  line(c, 5, 3, 10, 3, 'j');
  line(c, 5, 5, 9, 5, 'j');
  c.rect(2, 6, 13, 13, 'm');
  c.rect(2, 6, 13, 7, 'n');
  c.rect(2, 13, 13, 13, 'M');
  c.rect(13, 7, 13, 12, 'M');
  c.rect(7, 8, 8, 9, 'z');
  c.set(7, 10, 'D');
  c.rect(2, 7, 2, 12, 'N');
}

function tags(c: Canvas): void {
  line(c, 4, 1, 8, 5, 'j');
  line(c, 12, 1, 9, 5, 'j');
  for (const [cx, cy] of [[6, 10], [10, 11]] as const) {
    c.ellipse(cx, cy, 3, 4, 'n');
    c.ellipse(cx - 1, cy - 1, 1.2, 2, 'N');
    c.rect(cx - 1, cy, cx + 1, cy, 'M');
    c.rect(cx - 1, cy + 2, cx + 1, cy + 2, 'M');
  }
  c.set(6, 6, 'M');
}

function codebook(c: Canvas): void {
  c.rect(3, 2, 12, 14, 'z');
  c.rect(3, 2, 4, 14, 'D');
  c.rect(12, 2, 12, 14, 'u');
  c.rect(3, 14, 12, 14, 'D');
  c.rect(6, 4, 10, 7, 'u');
  line(c, 7, 5, 9, 5, 'j');
  line(c, 7, 6, 9, 6, 'j');
  c.rect(6, 10, 10, 10, 'q');
  c.set(8, 12, 'q');
}

function camera(c: Canvas): void {
  c.rect(4, 3, 7, 4, 'M');
  c.rect(2, 5, 13, 12, 'M');
  c.rect(2, 5, 13, 6, 'n');
  c.rect(2, 11, 13, 12, 'i');
  c.rect(2, 7, 3, 10, 'i');
  c.rect(12, 7, 13, 10, 'i');
  c.ellipse(7.5, 8.5, 3.3, 3.3, 'r');
  c.ellipse(7.5, 8.5, 2.2, 2.2, 'l');
  c.set(6, 7, 'W');
  c.set(11, 5, 'z');
}

function mapcase(c: Canvas): void {
  c.rect(2, 4, 13, 13, 'C');
  c.rect(2, 4, 13, 7, 'L');
  c.rect(2, 7, 13, 7, 'D');
  c.rect(2, 13, 13, 13, 'D');
  c.rect(4, 4, 4, 13, 'D');
  c.rect(11, 4, 11, 13, 'D');
  c.rect(7, 7, 8, 9, 'q');
  c.set(8, 8, 'Q');
  c.rect(5, 1, 10, 3, 'D');
  c.rect(6, 2, 9, 2, 'C');
}

function ledger(c: Canvas): void {
  c.rect(3, 1, 12, 14, 'p');
  c.rect(3, 1, 4, 14, 'i');
  c.rect(12, 1, 12, 14, 'u');
  c.rect(5, 3, 10, 6, 'u');
  line(c, 6, 4, 9, 4, 'j');
  line(c, 6, 5, 9, 5, 'j');
  c.rect(5, 8, 10, 8, 'P');
  c.rect(10, 9, 11, 14, 'z');
  c.rect(3, 14, 12, 14, 'i');
}

export const ITEM_ART: Record<ItemKind, Bitmap> = {
  ammo: icon(ammo),
  bandage: icon(bandage),
  matches: icon(matches),
  battery: icon(battery),
  knife: icon(knife),
  cutters: icon(cutters),
  charge: icon(charge),
  bar: icon(bar),
  key: icon(key),
  brasskey: icon(brasskey),
  note: icon(note),
  intel: icon(intel),
  tags: icon(tags),
  codebook: icon(codebook),
  camera: icon(camera),
  mapcase: icon(mapcase),
  ledger: icon(ledger),
  shovel: icon(shovelIcon),
  brush: icon((c) => brushIcon(c, 0)),
  ...(GEAR_ART as Record<'bulb' | 'lamp' | 'canteen' | 'bucket' | 'map' | 'charcoal' | 'ladder' | 'torch' | 'parchment' | 'bamboo' | 'vine' | 'cloth' | 'stick' | 'fuel' | 'bristles' | 'wire' | 'brace' | 'kit' | 'manual' | 'scrap' | 'glass' | 'powder' | 'casing' | 'blade' | 'haft' | 'rope' | 'medkit', Bitmap>),
};

/** How wide each item lies on the floor, in world units. */
export const ITEM_WORLD_W: Record<ItemKind, number> = {
  ammo: 0.17,
  bandage: 0.15,
  matches: 0.13,
  battery: 0.13,
  knife: 0.17,
  cutters: 0.17,
  charge: 0.2,
  bar: 0.3,
  key: 0.14,
  brasskey: 0.1,
  note: 0.12,
  intel: 0.2,
  tags: 0.14,
  codebook: 0.16,
  camera: 0.19,
  mapcase: 0.2,
  ledger: 0.18,
  shovel: 0.3,
  brush: 0.17,
  ...(GEAR_WORLD_W as Record<'bulb' | 'lamp' | 'canteen' | 'bucket' | 'map' | 'charcoal' | 'ladder' | 'torch' | 'parchment' | 'bamboo' | 'vine' | 'cloth' | 'stick' | 'fuel' | 'bristles' | 'wire' | 'brace' | 'kit' | 'manual' | 'scrap' | 'glass' | 'powder' | 'casing' | 'blade' | 'haft' | 'rope' | 'medkit', number>),
};

// ---------------------------------------------------------------- furnishings

function sprite(w: number, h: number, draw: (c: Canvas) => void): Bitmap {
  const c = new Canvas(w, h);
  draw(c);
  c.ink();
  return c.toBitmap();
}

/** A hurricane lantern hung from a root in a wall niche: its glass is the brightest thing in the dark. */
function lantern(c: Canvas): void {
  c.rect(5, 0, 5, 4, 'f');
  c.rect(3, 4, 7, 5, 'M');
  c.rect(3, 6, 7, 14, 'y');
  c.rect(4, 7, 6, 13, 'W');
  c.rect(5, 8, 5, 12, 'y');
  c.rect(3, 6, 3, 14, 'q');
  c.rect(7, 6, 7, 14, 'q');
  c.rect(3, 15, 7, 16, 'M');
  c.set(4, 3, 'M');
  c.set(6, 3, 'M');
}

function shrine(c: Canvas): void {
  c.rect(1, 17, 18, 19, 'd');
  c.rect(2, 12, 17, 17, 'a');
  c.rect(2, 12, 17, 12, 'b');
  c.rect(5, 11, 14, 11, 'c');
  // painted lacquer plaque and incense bowl
  c.rect(4, 3, 15, 10, 'z');
  c.rect(4, 3, 15, 3, 'D');
  c.rect(5, 5, 14, 9, 'D');
  c.rect(6, 6, 13, 8, 'q');
  c.rect(8, 7, 11, 7, 'Q');
  c.ellipse(9.5, 14, 2.5, 1.6, 'M');
  c.set(9, 11, 'y');
  c.set(10, 10, 'y');
  // two candles
  for (const x of [3, 16]) {
    c.rect(x, 9, x, 11, 'u');
    c.set(x, 8, 'y');
    c.set(x, 7, 'W');
  }
  c.set(9, 10, 'j');
  c.set(10, 9, 'j');
}

function stove(c: Canvas): void {
  c.rect(1, 5, 22, 19, 'C');
  c.rect(1, 5, 22, 7, 'L');
  c.rect(1, 17, 22, 19, 'D');
  c.rect(1, 7, 2, 17, 'D');
  c.rect(21, 7, 22, 17, 'D');
  c.rect(5, 1, 7, 6, 'D');
  c.rect(15, 2, 17, 6, 'D');
  c.rect(5, 1, 7, 1, 'M');
  c.rect(15, 2, 17, 2, 'M');
  c.set(6, 0, 'j');
  c.set(16, 1, 'j');
  // the fire mouth
  c.rect(7, 10, 15, 16, 'i');
  c.rect(8, 12, 14, 16, 'z');
  c.rect(9, 13, 13, 16, 'y');
  c.rect(10, 14, 12, 16, 'W');
  c.set(11, 11, 'y');
  c.set(12, 12, 'y');
  c.rect(7, 16, 15, 16, 'D');
  for (let x = 3; x < 21; x += 3) c.set(x, 9, 'D');
}

/** A hollow bamboo vent in the roof: a pale slot of daylight dropping through. */
function vent(c: Canvas): void {
  c.rect(1, 0, 6, 3, 'C');
  c.rect(0, 3, 7, 4, 'D');
  c.rect(2, 4, 5, 9, 'W');
  c.rect(3, 5, 4, 9, 'u');
  c.rect(3, 9, 4, 14, 'W');
  c.rect(2, 4, 2, 7, 'j');
  c.rect(5, 4, 5, 7, 'j');
}

function well(c: Canvas): void {
  // stone ring, a crossbeam above with rope and bucket
  c.rect(5, 2, 7, 4, 'a');
  c.rect(1, 3, 26, 4, 'b');
  c.rect(3, 4, 4, 14, 'a');
  c.rect(23, 4, 24, 14, 'a');
  line(c, 13, 4, 13, 12, 'f');
  c.rect(11, 12, 15, 15, 'd');
  c.rect(11, 12, 15, 12, 'c');
  c.rect(1, 15, 26, 18, 'j');
  c.rect(1, 15, 26, 15, 'u');
  c.rect(1, 18, 26, 18, 'i');
  for (const x of [5, 10, 15, 20]) c.rect(x, 16, x, 18, 'i');
  c.rect(2, 19, 25, 20, 'i');
}

function table(c: Canvas): void {
  c.rect(1, 3, 27, 6, 'b');
  c.rect(1, 3, 27, 3, 'c');
  c.rect(1, 6, 27, 7, 'd');
  c.rect(3, 7, 4, 17, 'a');
  c.rect(24, 7, 25, 17, 'a');
  c.rect(5, 12, 23, 12, 'd');
  // a map pinned flat and a mug
  c.rect(6, 1, 15, 3, 'u');
  c.rect(7, 2, 13, 2, 'j');
  c.rect(19, 0, 21, 3, 'M');
  c.set(20, 0, 'y');
}

function rubble(c: Canvas): void {
  c.poly([[0, 19], [3, 11], [8, 7], [12, 3], [17, 7], [22, 11], [26, 19]], 'L');
  c.poly([[3, 19], [6, 13], [10, 9], [13, 6], [14, 12], [10, 19]], 'C');
  c.poly([[13, 19], [14, 12], [17, 9], [21, 13], [23, 19]], 'D');
  c.rect(8, 8, 9, 9, 'j');
  c.rect(17, 12, 19, 13, 'j');
  c.rect(5, 15, 6, 16, 'j');
  c.rect(2, 17, 24, 19, 'D');
  // a broken support timber sticking out of the pile
  line(c, 18, 3, 23, 12, 'b', 2);
  c.set(18, 2, 'c');
}

function cot(c: Canvas): void {
  c.rect(1, 9, 28, 12, 'S');
  c.rect(1, 9, 28, 9, 't');
  c.rect(1, 12, 28, 13, 's');
  c.rect(1, 6, 6, 9, 'u');
  c.rect(2, 7, 5, 7, 'W');
  c.rect(2, 13, 3, 18, 'a');
  c.rect(26, 13, 27, 18, 'a');
  c.rect(10, 9, 20, 11, 'p');
}

function sacks(c: Canvas): void {
  const sack = (x: number, y: number, w: number, h: number): void => {
    c.rect(x, y, x + w, y + h, 'W');
    c.rect(x, y + h - 1, x + w, y + h, 'q');
    c.rect(x + w, y, x + w, y + h, 'Q');
    c.rect(x + 1, y - 1, x + w - 1, y - 1, 'q');
    c.set(x + 2, y + 2, 'u');
    c.set(x + w - 2, y + 3, 'Q');
    c.set(x + 1, y + h - 3, 'Q');
  };
  sack(1, 12, 10, 6);
  sack(12, 12, 10, 6);
  sack(5, 6, 10, 6);
  sack(15, 5, 9, 6);
}

/** A flat iron plate half under clay: the edge catches the light, the middle is dusted over. */
function plate(c: Canvas): void {
  c.rect(1, 3, 21, 6, 'M');
  c.rect(2, 2, 20, 2, 'n');
  c.rect(3, 2, 8, 2, 'N');
  c.rect(2, 4, 20, 5, 'm');
  c.rect(1, 6, 21, 6, 'i');
  c.rect(5, 3, 17, 5, 'D');
  c.rect(7, 4, 13, 4, 'C');
  c.set(9, 4, 'L');
  c.set(12, 5, 'L');
  c.set(2, 4, 'z');
  c.set(20, 3, 'z');
  c.set(3, 5, 'z');
  c.rect(0, 6, 22, 6, 'D');
}

export const PROP_ART: Record<string, { bm: Bitmap; wWorld: number; hang: boolean; emit?: boolean }> = {
  lantern: { bm: sprite(10, 17, lantern), wWorld: 0.1, hang: true, emit: true },
  shrine: { bm: sprite(20, 21, shrine), wWorld: 0.42, hang: false, emit: true },
  stove: { bm: sprite(24, 21, stove), wWorld: 0.7, hang: false, emit: true },
  vent: { bm: sprite(8, 15, vent), wWorld: 0.16, hang: true, emit: true },
  well: { bm: sprite(28, 21, well), wWorld: 0.92, hang: false },
  table: { bm: sprite(29, 19, table), wWorld: 0.78, hang: false },
  rubble: { bm: sprite(27, 21, rubble), wWorld: 0.92, hang: false },
  cot: { bm: sprite(30, 20, cot), wWorld: 0.86, hang: false },
  sacks: { bm: sprite(26, 19, sacks), wWorld: 0.64, hang: false },
  plate: { bm: sprite(23, 7, plate), wWorld: 0.44, hang: false },
};
