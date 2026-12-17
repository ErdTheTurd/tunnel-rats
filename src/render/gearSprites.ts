import type { ItemKind } from '../game/types';
import { type Bitmap, Canvas, bitmapFromRows } from './sprites';

/** Pack icons and floor sprites for the pass's new gear: light, water, maps, climbing and crafting parts. 16x16, hand drawn. */

function line(c: Canvas, x0: number, y0: number, x1: number, y1: number, ch: string): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) c.set(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), ch);
}

function icon(draw: (c: Canvas) => void): Bitmap {
  const c = new Canvas(16, 16);
  draw(c);
  c.ink();
  return c.toBitmap();
}

function bulb(c: Canvas): void {
  c.ellipse(7.5, 6.5, 4.2, 4.6, 'u');
  c.ellipse(6.8, 5.6, 2, 2.2, 'W');
  c.set(5, 4, 'u');
  c.rect(5, 10, 10, 11, 'u');
  c.rect(5, 11, 10, 14, 'n');
  for (const y of [11, 13]) c.rect(5, y, 10, y, 'N');
  c.rect(7, 14, 8, 14, 'm');
  line(c, 6, 8, 6, 6, 'y');
  line(c, 9, 8, 9, 6, 'y');
  line(c, 6, 6, 9, 6, 'y');
  c.set(7, 5, 'q');
}

function lamp(c: Canvas): void {
  c.rect(2, 7, 11, 10, 'm');
  c.rect(2, 7, 11, 7, 'N');
  c.rect(2, 10, 11, 10, 'M');
  for (const x of [4, 6, 8]) c.rect(x, 8, x, 9, 'M');
  c.rect(11, 5, 14, 12, 'n');
  c.rect(11, 5, 14, 5, 'N');
  c.rect(14, 6, 14, 11, 'M');
  c.rect(12, 6, 13, 11, 'l');
  c.set(12, 7, 'W');
  c.rect(1, 8, 1, 9, 'z');
  c.rect(5, 5, 6, 6, 'z');
}

function canteen(c: Canvas): void {
  c.ellipse(7.5, 9, 5.2, 5.4, 'P');
  c.ellipse(7.5, 9, 4.2, 4.4, 'V');
  c.ellipse(6.5, 8, 2, 2, 'W');
  c.rect(6, 2, 9, 4, 'n');
  c.rect(6, 2, 9, 2, 'N');
  c.rect(7, 1, 8, 1, 'M');
  line(c, 4, 4, 11, 3, 'C');
  line(c, 3, 5, 3, 10, 'C');
  line(c, 12, 5, 12, 10, 'C');
  c.rect(3, 13, 12, 13, 'p');
}

function bucket(c: Canvas): void {
  c.poly([[2, 5], [13, 5], [11, 14], [4, 14]], 'b');
  c.rect(2, 4, 13, 5, 'c');
  for (const x of [5, 8, 11]) line(c, x, 6, x - (x < 8 ? 0 : 0), 13, 'a');
  c.rect(3, 7, 12, 7, 'm');
  c.rect(4, 11, 11, 11, 'm');
  c.rect(4, 14, 11, 14, 'd');
  line(c, 3, 4, 3, 2, 'n');
  line(c, 3, 2, 12, 2, 'n');
  line(c, 12, 2, 12, 4, 'n');
  c.set(7, 6, 'l');
  c.set(8, 6, 'l');
}

function mapIcon(c: Canvas): void {
  c.rect(2, 2, 13, 13, 'u');
  c.rect(2, 2, 13, 2, 'q');
  c.rect(2, 13, 13, 13, 'q');
  c.rect(2, 2, 2, 13, 'q');
  c.rect(13, 2, 13, 13, 'q');
  c.rect(7, 2, 7, 13, 'j');
  c.rect(10, 2, 10, 13, 'j');
  line(c, 3, 5, 6, 8, 'i');
  line(c, 6, 8, 9, 6, 'i');
  line(c, 9, 6, 12, 10, 'i');
  c.rect(4, 10, 5, 11, 'j');
  line(c, 10, 11, 12, 12, 'z');
  line(c, 12, 11, 10, 12, 'z');
}

/** A worn olive-drab field manual: cloth cover, a paper label, a torn corner and the edge of the pages. */
function manual(c: Canvas): void {
  c.rect(3, 2, 12, 14, 'p');
  c.rect(3, 2, 12, 3, 'P');
  c.rect(3, 2, 4, 14, 'V');
  c.rect(4, 3, 4, 13, 'p');
  c.rect(12, 3, 14, 14, 'u');
  c.rect(11, 4, 11, 13, 'j');
  c.rect(6, 5, 10, 8, 'u');
  for (const y of [6, 7]) c.rect(7, y, 9, y, 'i');
  c.set(8, 10, 'z');
  c.set(9, 10, 'z');
  c.rect(6, 12, 10, 12, 'p');
  c.set(14, 15, '.');
  c.set(13, 15, '.');
  c.set(14, 14, 'j');
  c.set(3, 8, 'p');
  c.set(3, 9, 'p');
}

/** Bent, rusted tin and a shard of shell casing. */
function scrap(c: Canvas): void {
  c.poly([[2, 11], [6, 6], [11, 7], [13, 12], [9, 14], [4, 14]], 'n');
  c.poly([[3, 11], [6, 7], [9, 8], [6, 12]], 'N');
  line(c, 9, 9, 12, 12, 'L');
  line(c, 5, 13, 10, 13, 'm');
  c.set(11, 8, 'L');
  c.set(4, 12, 'L');
  c.poly([[8, 2], [12, 3], [11, 6], [8, 5]], 'j');
  line(c, 9, 3, 11, 4, 'N');
}

function glass(c: Canvas): void {
  c.poly([[3, 12], [6, 4], [9, 11]], 'W');
  c.poly([[8, 13], [11, 6], [13, 12]], 'u');
  line(c, 6, 5, 5, 10, 'l');
  line(c, 11, 7, 12, 11, 'W');
  c.set(7, 7, 'u');
  c.set(10, 9, 'l');
}

function powder(c: Canvas): void {
  c.rect(4, 5, 11, 13, 'S');
  c.rect(5, 6, 10, 12, 't');
  c.rect(4, 3, 11, 4, 'S');
  line(c, 5, 3, 10, 3, 'q');
  c.rect(5, 9, 10, 11, 'i');
  c.set(6, 10, 'N');
  c.set(9, 9, 'N');
  c.rect(6, 14, 10, 14, 'i');
  c.set(11, 14, 'i');
  c.set(3, 13, 'i');
}

function casing(c: Canvas): void {
  c.rect(2, 5, 13, 11, 'n');
  c.rect(2, 5, 13, 6, 'N');
  c.rect(2, 10, 13, 11, 'm');
  c.rect(1, 4, 2, 12, 'M');
  c.rect(13, 4, 14, 12, 'm');
  line(c, 5, 7, 5, 9, 'M');
  line(c, 9, 7, 9, 9, 'M');
  c.set(3, 8, 'N');
}

function blade(c: Canvas): void {
  c.poly([[3, 13], [4, 11], [12, 2], [13, 4], [6, 13]], 'n');
  line(c, 4, 12, 12, 3, 'N');
  line(c, 5, 13, 13, 4, 'm');
  c.rect(2, 12, 6, 14, 'a');
  c.rect(1, 13, 4, 15, 'b');
  c.set(2, 12, 'c');
}

function haft(c: Canvas): void {
  c.poly([[2, 13], [3, 11], [12, 2], [14, 4], [5, 14]], 'c');
  line(c, 3, 12, 12, 3, 'd');
  line(c, 5, 13, 13, 5, 'b');
  line(c, 5, 10, 7, 12, 'u');
  line(c, 7, 8, 9, 10, 'u');
  line(c, 9, 6, 11, 8, 'u');
  c.set(13, 3, 'a');
}

function rope(c: Canvas): void {
  c.ellipse(7.5, 8.5, 6, 5, 'Q');
  c.ellipse(7.5, 8.5, 4.2, 3.2, 'q');
  c.ellipse(7.5, 8.5, 2.2, 1.4, '.');
  for (const [x, y] of [[3, 6], [6, 3], [10, 3], [13, 7], [11, 12], [5, 12]] as const) c.set(x, y, 'Q');
  line(c, 12, 11, 15, 14, 'q');
  line(c, 11, 12, 14, 15, 'Q');
}

function medkit(c: Canvas): void {
  c.rect(2, 4, 13, 13, 'p');
  c.rect(2, 4, 13, 5, 'P');
  c.rect(2, 12, 13, 13, 'p');
  c.rect(5, 2, 10, 3, 'm');
  c.rect(5, 2, 5, 4, 'm');
  c.rect(10, 2, 10, 4, 'm');
  c.rect(5, 6, 10, 11, 'u');
  c.rect(7, 6, 8, 11, 'z');
  c.rect(5, 8, 10, 9, 'z');
  c.set(2, 8, 'n');
  c.set(13, 8, 'n');
}

function charcoal(c: Canvas): void {
  line(c, 3, 13, 12, 3, 'i');
  line(c, 4, 13, 13, 3, 'i');
  line(c, 3, 12, 12, 2, 'M');
  line(c, 5, 11, 9, 7, 'z');
  line(c, 6, 11, 10, 7, 'z');
  line(c, 5, 10, 9, 6, 'u');
  c.set(2, 14, 'i');
  c.set(3, 14, 'i');
  c.set(12, 2, 'j');
}

function ladder(c: Canvas): void {
  line(c, 4, 1, 4, 14, 'b');
  line(c, 5, 1, 5, 14, 'c');
  line(c, 11, 1, 11, 14, 'b');
  line(c, 12, 1, 12, 14, 'c');
  for (const y of [3, 6, 9, 12]) {
    c.rect(4, y, 12, y, 'a');
    c.rect(5, y + 1, 11, y + 1, 'd');
  }
  c.set(4, 2, 'q');
  c.set(11, 2, 'q');
}

function torch(c: Canvas): void {
  line(c, 3, 14, 10, 6, 'a');
  line(c, 4, 14, 11, 6, 'b');
  c.ellipse(10.5, 5, 2.8, 3, 'u');
  c.ellipse(10, 5, 1.6, 2, 'j');
  c.rect(9, 7, 12, 7, 'D');
  c.poly([[10, 0], [13, 3], [12, 4], [9, 4], [8, 2]], 'y');
  c.poly([[10, 1], [12, 3], [11, 4], [10, 4]], 'z');
  c.set(10, 3, 'W');
}

function parchment(c: Canvas): void {
  c.rect(2, 3, 12, 12, 'u');
  c.rect(2, 3, 12, 3, 'q');
  c.rect(2, 12, 12, 12, 'q');
  c.rect(12, 3, 13, 11, 'j');
  c.ellipse(13, 4, 1.5, 1.5, 'q');
  c.set(14, 5, 'Q');
  c.rect(4, 6, 9, 6, 'W');
  c.rect(4, 8, 8, 8, 'W');
}

function bamboo(c: Canvas): void {
  for (const [x0, x1] of [[2, 4], [7, 9]] as const) {
    line(c, x0, 14, x1 + 4, 1, 'V');
    line(c, x0 + 1, 14, x1 + 5, 1, 'P');
    line(c, x0 + 2, 14, x1 + 6, 1, 'p');
    for (const k of [0.3, 0.65]) {
      const px = Math.round(x0 + (x1 + 4 - x0) * k);
      const py = Math.round(14 - 13 * k);
      c.rect(px - 1, py, px + 3, py, 'q');
    }
  }
}

function vine(c: Canvas): void {
  c.ellipse(7.5, 8, 5.4, 4.8, 'P');
  c.ellipse(7.5, 8, 3.4, 2.8, '.');
  c.ellipse(7.5, 8, 4.4, 3.8, 'V');
  c.ellipse(7.5, 8, 2.6, 2, '.');
  line(c, 11, 11, 14, 14, 'P');
  line(c, 12, 11, 14, 13, 'p');
  c.set(5, 5, 'W');
  c.set(10, 12, 'p');
  c.set(3, 8, 'p');
}

function cloth(c: Canvas): void {
  c.rect(2, 4, 13, 12, 'j');
  c.rect(2, 4, 13, 5, 'u');
  c.rect(2, 12, 13, 12, 'i');
  c.rect(13, 5, 13, 11, 'i');
  c.rect(4, 7, 11, 7, 'u');
  c.rect(4, 9, 11, 9, 'u');
  c.set(6, 6, 'q');
  c.set(9, 10, 'q');
  c.rect(2, 3, 5, 3, 'u');
}

function stick(c: Canvas): void {
  line(c, 2, 13, 13, 2, 'b');
  line(c, 3, 13, 14, 2, 'c');
  line(c, 2, 12, 13, 1, 'a');
  line(c, 7, 8, 5, 5, 'a');
  c.set(4, 5, 'b');
  c.set(13, 1, 'd');
}

function fuel(c: Canvas): void {
  c.rect(4, 5, 11, 14, 'm');
  c.rect(4, 5, 4, 14, 'N');
  c.rect(11, 5, 11, 14, 'M');
  c.rect(5, 8, 10, 12, 'y');
  c.rect(6, 9, 9, 9, 'q');
  c.rect(6, 2, 9, 4, 'n');
  c.rect(7, 1, 8, 1, 'M');
  c.rect(5, 6, 10, 6, 'M');
  c.set(8, 11, 'z');
}

function bristles(c: Canvas): void {
  c.rect(5, 9, 10, 13, 'D');
  c.rect(5, 9, 10, 9, 'C');
  for (let x = 3; x <= 12; x++) {
    line(c, x, 9, x + (x < 7 ? -1 : x > 8 ? 1 : 0), 2 + ((x * 3) % 3), x % 2 ? 'a' : 'c');
  }
  c.rect(4, 8, 11, 8, 'm');
}

function wire(c: Canvas): void {
  c.ellipse(7.5, 8, 5.5, 5, 'N');
  c.ellipse(7.5, 8, 3.8, 3.3, '.');
  c.ellipse(7.5, 8, 4.5, 4, 'w');
  c.ellipse(7.5, 8, 3.2, 2.8, '.');
  c.ellipse(7.5, 8, 2.2, 1.8, 'N');
  c.ellipse(7.5, 8, 1.2, 0.8, '.');
  line(c, 12, 10, 15, 13, 'w');
  c.set(5, 5, 'W');
}

function brace(c: Canvas): void {
  c.rect(6, 1, 9, 14, 'b');
  c.rect(6, 1, 6, 14, 'c');
  c.rect(9, 1, 9, 14, 'a');
  for (const y of [3, 7, 11]) {
    c.rect(4, y, 11, y + 1, 'm');
    c.rect(4, y, 11, y, 'N');
  }
  c.set(5, 5, 'M');
  c.set(10, 9, 'M');
}

function kit(c: Canvas): void {
  c.rect(2, 4, 13, 12, 'q');
  c.rect(2, 4, 13, 5, 'y');
  c.rect(2, 12, 13, 12, 'Q');
  c.rect(13, 5, 13, 11, 'Q');
  c.rect(7, 6, 8, 11, 'z');
  c.rect(5, 8, 10, 9, 'z');
  line(c, 3, 3, 12, 3, 'w');
  c.set(3, 2, 'w');
  c.set(12, 2, 'w');
}

export const GEAR_ART: Partial<Record<ItemKind, Bitmap>> = {
  bulb: icon(bulb),
  lamp: icon(lamp),
  canteen: icon(canteen),
  bucket: icon(bucket),
  map: icon(mapIcon),
  charcoal: icon(charcoal),
  ladder: icon(ladder),
  torch: icon(torch),
  parchment: icon(parchment),
  bamboo: icon(bamboo),
  vine: icon(vine),
  cloth: icon(cloth),
  stick: icon(stick),
  fuel: icon(fuel),
  bristles: icon(bristles),
  wire: icon(wire),
  brace: icon(brace),
  kit: icon(kit),
  manual: icon(manual),
  scrap: icon(scrap),
  glass: icon(glass),
  powder: icon(powder),
  casing: icon(casing),
  blade: icon(blade),
  haft: icon(haft),
  rope: icon(rope),
  medkit: icon(medkit),
};

export const GEAR_WORLD_W: Partial<Record<ItemKind, number>> = {
  bulb: 0.13,
  lamp: 0.19,
  canteen: 0.15,
  bucket: 0.2,
  map: 0.17,
  charcoal: 0.14,
  ladder: 0.22,
  torch: 0.2,
  parchment: 0.15,
  bamboo: 0.22,
  vine: 0.15,
  cloth: 0.16,
  stick: 0.2,
  fuel: 0.12,
  bristles: 0.13,
  wire: 0.13,
  brace: 0.15,
  kit: 0.16,
  manual: 0.16,
  scrap: 0.15,
  glass: 0.12,
  powder: 0.13,
  casing: 0.17,
  blade: 0.2,
  haft: 0.2,
  rope: 0.16,
  medkit: 0.2,
};

/**
 * A ladder standing in a shaft, seen from below: two rails and rungs, 14 wide by 56 tall, for the world billboard.
 */
export const LADDER_STANDING: Bitmap = (() => {
  const rows: string[] = [];
  for (let y = 0; y < 56; y++) {
    const rung = y % 7 === 3;
    const row = Array<string>(14).fill('.');
    row[1] = 'o';
    row[2] = 'b';
    row[3] = 'c';
    row[4] = 'o';
    row[9] = 'o';
    row[10] = 'b';
    row[11] = 'c';
    row[12] = 'o';
    if (rung) for (let x = 4; x <= 9; x++) row[x] = x === 4 || x === 9 ? 'o' : 'a';
    if (y % 7 === 4) for (let x = 5; x <= 8; x++) row[x] = 'd';
    if (y % 14 === 0) {
      row[2] = 'j';
      row[10] = 'j';
    }
    rows.push(row.join(''));
  }
  return bitmapFromRows(rows);
})();
