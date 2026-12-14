import { type Bitmap, Canvas, CRATE } from './sprites';
import { PROP_ART } from './itemSprites';

/**
 * Hand-built pixel art for the furniture you can work with E: a closed and a worked state for each,
 * and a "wired" variant for the ones a booby trap can sit in. The wire is thin and dull on purpose;
 * the torch has to be on and pointed at it to read.
 */

function line(c: Canvas, x0: number, y0: number, x1: number, y1: number, ch: string): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) c.set(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), ch);
}

function sprite(w: number, h: number, draw: (c: Canvas) => void): Bitmap {
  const c = new Canvas(w, h);
  draw(c);
  c.ink();
  return c.toBitmap();
}

/** Paint over a finished sprite. */
function overlay(base: Bitmap, draw: (c: Canvas) => void): Bitmap {
  const c = new Canvas(base.w, base.h);
  draw(c);
  const top = c.toBitmap();
  return { w: base.w, h: base.h, px: base.px.map((p, i) => top.px[i] ?? p) };
}

/** The thread and the little tin it runs to. */
function thread(c: Canvas, x0: number, y0: number, x1: number, y1: number): void {
  line(c, x0, y0, x1, y1, 'w');
  c.rect(x1 - 1, y1, x1 + 1, y1 + 2, 'M');
  c.rect(x1 - 1, y1, x1 + 1, y1, 'N');
  c.set(x1 + 1, y1 + 2, 'i');
}

// ---------------------------------------------------------------- desk

function deskBase(c: Canvas, open: boolean): void {
  c.rect(1, 4, 26, 7, 'b');
  c.rect(1, 3, 26, 3, 'c');
  c.rect(1, 7, 26, 7, 'a');
  c.rect(2, 8, 25, 17, 'a');
  c.rect(2, 17, 4, 21, 'a');
  c.rect(23, 17, 25, 21, 'a');
  c.rect(14, 8, 14, 16, 'a');
  if (open) {
    // the left drawer drawn out, its dark mouth and papers riding the lip
    c.rect(3, 12, 12, 18, 'b');
    c.rect(3, 12, 12, 12, 'c');
    c.rect(4, 13, 11, 15, 'i');
    c.rect(4, 16, 11, 18, 'd');
    c.rect(5, 12, 9, 13, 'u');
    c.rect(7, 11, 11, 12, 'W');
    c.set(8, 11, 'j');
    c.set(10, 12, 'j');
    c.rect(3, 9, 12, 10, 'b');
    c.rect(15, 9, 24, 15, 'b');
    c.rect(15, 9, 24, 9, 'c');
    c.rect(19, 12, 20, 12, 'y');
    // papers slid across the top, one hanging off
    c.poly([[6, 1], [13, 0], [14, 4], [6, 4]], 'u');
    c.rect(8, 2, 12, 2, 'j');
    c.poly([[17, 2], [23, 1], [24, 4], [18, 4]], 'W');
    c.rect(24, 5, 27, 8, 'u');
    c.set(25, 6, 'j');
    c.rect(2, 21, 8, 21, 'D');
  } else {
    c.rect(3, 9, 12, 15, 'b');
    c.rect(3, 9, 12, 9, 'c');
    c.rect(15, 9, 24, 15, 'b');
    c.rect(15, 9, 24, 9, 'c');
    c.rect(7, 12, 8, 12, 'y');
    c.rect(19, 12, 20, 12, 'y');
    c.rect(5, 1, 11, 3, 'u');
    c.rect(6, 2, 10, 2, 'j');
    c.rect(5, 3, 11, 3, 'W');
  }
  c.rect(20, 0, 22, 3, 'M');
  c.set(21, 1, 'y');
  c.set(21, 2, 'y');
  c.rect(16, 2, 17, 3, 'i');
}
const DESK = sprite(28, 22, (c) => deskBase(c, false));
const DESK_OPEN = sprite(28, 22, (c) => deskBase(c, true));
const DESK_WIRED = overlay(DESK, (c) => thread(c, 8, 12, 5, 18));

// ---------------------------------------------------------------- crate

function crateOpenBm(): Bitmap {
  const W = CRATE.w;
  const opened = overlay(CRATE, (o) => {
    o.rect(4, 1, W - 5, 3, 'i');
    o.rect(5, 1, W - 6, 1, 'D');
    for (const [x, y] of [[7, 2], [11, 3], [15, 2], [19, 3], [22, 2], [9, 1], [17, 1]] as const) o.set(x, y, 'q');
    o.set(13, 2, 'u');
    o.set(14, 2, 'u');
    o.set(20, 1, 'Q');
    o.rect(3, 4, W - 4, 4, 'a');
  });
  return overlay(opened, (o) => {
    o.poly([[22, 0], [29, 0], [29, 6], [25, 6]], 'c');
    o.rect(28, 0, 29, 6, 'a');
    o.set(24, 2, 'n');
    o.set(26, 4, 'n');
  });
}
const CRATE_OPEN = crateOpenBm();
const CRATE_WIRED = overlay(CRATE, (c) => {
  line(c, 15, 3, 15, 12, 'w');
  c.rect(14, 12, 16, 14, 'M');
  c.set(14, 12, 'N');
  c.set(15, 12, 'N');
  c.set(16, 14, 'i');
});

// ---------------------------------------------------------------- pot

function pot(c: Canvas): void {
  c.ellipse(9.5, 13, 8, 1.5, 'D');
  c.ellipse(9.5, 8, 8, 6, 'C');
  c.ellipse(7, 7, 4, 3, 'L');
  c.rect(14, 5, 17, 12, 'D');
  c.rect(3, 3, 16, 4, 'D');
  c.rect(4, 2, 15, 2, 'L');
  c.ellipse(9.5, 2.5, 5, 1.6, 'b');
  c.rect(9, 0, 10, 1, 'c');
  line(c, 15, 3, 19, 0, 'c');
  c.set(19, 0, 'd');
  for (const x of [5, 8, 11, 13]) c.set(x, 9, 'D');
  c.rect(3, 7, 16, 7, 'D');
}

function potTipped(c: Canvas): void {
  c.ellipse(8, 13, 9, 1.5, 'D');
  c.ellipse(7, 9, 7, 5, 'C');
  c.ellipse(5, 8, 3, 2, 'L');
  c.ellipse(12.5, 9, 2.2, 4, 'i');
  c.ellipse(11.8, 9, 1.4, 3, 'D');
  // rice fanned out over the earth
  const rice: [number, number][] = [[14, 12], [15, 10], [16, 12], [17, 9], [18, 11], [19, 13], [20, 10], [21, 12], [15, 13], [18, 13], [17, 12], [14, 10], [20, 13]];
  for (const [x, y] of rice) c.set(x, y, (x + y) % 3 === 0 ? 'W' : 'u');
  c.ellipse(3, 13, 3, 1, 'b');
  c.set(2, 12, 'c');
  line(c, 7, 5, 4, 1, 'c');
}

// ---------------------------------------------------------------- shelf

function shelfBase(c: Canvas, rifled: boolean): void {
  c.rect(1, 0, 2, 25, 'a');
  c.rect(19, 0, 20, 25, 'a');
  c.rect(1, 8, 20, 9, 'b');
  c.rect(1, 8, 20, 8, 'c');
  c.rect(1, 17, 20, 18, 'b');
  c.rect(1, 17, 20, 17, 'c');
  c.rect(1, 25, 20, 25, 'b');
  if (!rifled) {
    c.rect(4, 3, 7, 7, 'j');
    c.rect(4, 3, 7, 3, 'n');
    c.set(5, 5, 'u');
    c.rect(10, 4, 13, 7, 'q');
    c.rect(13, 4, 13, 7, 'Q');
    c.rect(10, 4, 13, 4, 'y');
    c.rect(15, 4, 18, 7, 'S');
    c.rect(15, 4, 18, 4, 't');
    c.rect(4, 11, 9, 16, 'W');
    c.rect(4, 11, 9, 11, 'u');
    c.rect(9, 11, 9, 16, 'q');
    c.ellipse(13, 14, 2, 2, 'y');
    c.ellipse(17, 14, 1.5, 2, 'L');
    c.rect(4, 20, 8, 24, 'C');
    c.rect(4, 20, 8, 20, 'L');
    c.rect(11, 21, 17, 24, 'd');
    c.rect(11, 21, 17, 21, 'c');
  } else {
    // knocked about: a jar down, the tin gone, cloth hanging off the edge
    c.rect(4, 5, 8, 7, 'j');
    c.rect(8, 6, 9, 7, 'n');
    c.set(5, 6, 'u');
    c.rect(15, 4, 18, 7, 'S');
    c.rect(16, 8, 18, 12, 'S');
    c.rect(17, 11, 18, 13, 't');
    c.rect(4, 12, 9, 16, 'W');
    c.rect(4, 12, 9, 12, 'u');
    c.rect(9, 12, 9, 16, 'q');
    c.set(14, 16, 'y');
    c.rect(4, 20, 8, 24, 'C');
    c.rect(4, 20, 8, 20, 'L');
    c.rect(11, 22, 17, 24, 'd');
    c.rect(11, 22, 17, 22, 'c');
    for (const [x, y] of [[11, 24], [13, 23], [15, 24], [18, 22]] as const) c.set(x, y, 'j');
  }
}
const SHELF = sprite(22, 26, (c) => shelfBase(c, false));
const SHELF_USED = sprite(22, 26, (c) => shelfBase(c, true));
const SHELF_WIRED = overlay(SHELF, (c) => {
  line(c, 8, 5, 14, 5, 'w');
  line(c, 14, 5, 14, 9, 'w');
  c.rect(13, 9, 15, 10, 'M');
  c.set(13, 9, 'N');
});

// ---------------------------------------------------------------- kitchen table

function ktable(c: Canvas, used: boolean): void {
  c.rect(1, 6, 27, 9, 'b');
  c.rect(1, 6, 27, 6, 'c');
  c.rect(1, 9, 27, 10, 'd');
  c.rect(3, 10, 4, 20, 'a');
  c.rect(24, 10, 25, 20, 'a');
  c.rect(5, 15, 23, 15, 'd');
  if (!used) {
    for (const x of [5, 12, 19]) {
      c.ellipse(x + 2, 5, 3.2, 1.8, 'W');
      c.ellipse(x + 2, 4.6, 2.2, 1, 'u');
      c.set(x + 1, 4, 'W');
    }
    line(c, 9, 0, 11, 4, 'a');
    line(c, 10, 0, 12, 4, 'a');
    c.rect(23, 2, 25, 5, 'y');
    c.set(24, 1, 'L');
  } else {
    // wiped bowls shoved aside, one on its rim, a few grains left behind
    c.ellipse(7, 5.5, 3.2, 1.4, 'W');
    c.ellipse(7, 5.4, 2.2, 0.8, 'j');
    c.poly([[14, 3], [19, 4], [18, 8], [13, 7]], 'W');
    c.poly([[15, 4], [18, 5], [17, 7], [14, 6]], 'i');
    c.ellipse(23, 7, 3, 1.2, 'W');
    for (const [x, y] of [[11, 7], [20, 8], [16, 9], [3, 7]] as const) c.set(x, y, 'u');
    line(c, 9, 8, 13, 9, 'a');
    c.rect(22, 3, 24, 5, 'y');
  }
}

// ---------------------------------------------------------------- radio

function radio(c: Canvas): void {
  c.rect(2, 11, 19, 19, 'b');
  c.rect(2, 11, 19, 11, 'c');
  c.rect(2, 19, 19, 19, 'a');
  c.rect(3, 3, 18, 11, 'p');
  c.rect(3, 3, 18, 3, 'P');
  c.rect(3, 10, 18, 10, 'i');
  c.ellipse(7.5, 7, 3, 3, 'i');
  c.ellipse(7.5, 7, 2, 2, 'y');
  c.set(7, 7, 'W');
  line(c, 7, 7, 9, 5, 'i');
  c.rect(12, 5, 16, 9, 'i');
  for (const y of [6, 8]) c.rect(12, y, 16, y, 'j');
  c.set(10, 9, 'n');
  c.set(11, 9, 'n');
  line(c, 17, 3, 20, 0, 'M');
  c.set(20, 0, 'N');
  line(c, 3, 8, 1, 12, 'i');
  line(c, 1, 12, 2, 17, 'i');
  c.rect(2, 16, 4, 18, 'p');
}

// ---------------------------------------------------------------- map table

function mapTable(c: Canvas): void {
  c.rect(1, 6, 33, 9, 'b');
  c.rect(1, 6, 33, 6, 'c');
  c.rect(1, 9, 33, 10, 'd');
  c.rect(3, 10, 4, 20, 'a');
  c.rect(29, 10, 30, 20, 'a');
  c.rect(5, 15, 28, 15, 'd');
  // the sheet laid flat, pinned at the corners, inked and pencilled
  c.poly([[3, 6], [30, 6], [32, 1], [6, 1]], 'u');
  c.rect(5, 2, 29, 2, 'W');
  line(c, 8, 4, 14, 2, 'j');
  line(c, 14, 2, 19, 5, 'j');
  line(c, 19, 5, 27, 3, 'j');
  c.ellipse(21, 3, 2.4, 1.2, 'z');
  c.set(21, 3, 'u');
  c.set(10, 5, 'i');
  c.set(11, 4, 'i');
  c.set(26, 4, 'y');
  c.set(7, 2, 'z');
  c.set(30, 5, 'z');
  c.rect(1, 3, 2, 5, 'M');
  c.set(1, 3, 'y');
}


// ---------------------------------------------------------------- chain pieces

function strongbox(c: Canvas, open: boolean): void {
  c.ellipse(11, 17, 10, 1.6, 'D');
  c.rect(1, 6, 20, 16, 'n');
  c.rect(1, 6, 20, 7, 'N');
  c.rect(1, 14, 20, 16, 'M');
  c.rect(2, 16, 19, 16, 'm');
  for (const x of [3, 8, 13, 18]) c.rect(x, 7, x, 15, 'n');
  c.rect(1, 6, 20, 6, 'j');
  if (open) {
    c.rect(1, 1, 20, 6, 'm');
    c.rect(2, 2, 19, 5, 'M');
    c.rect(3, 3, 18, 3, 'i');
  } else {
    c.rect(1, 2, 20, 7, 'm');
    c.rect(1, 2, 20, 3, 'N');
    c.rect(1, 8, 20, 8, 'M');
    c.rect(8, 0, 13, 1, 'M');
    c.rect(9, 1, 12, 1, 'n');
  }
  for (const [x, y] of [[2, 3], [19, 3], [2, 14], [19, 14]] as const) c.set(x, y, 'j');
  c.rect(7, 10, 14, 15, 'M');
  c.ellipse(10.5, 12.5, 3, 2.6, 'n');
  c.ellipse(10.5, 12.5, 2, 1.7, 'i');
  for (const x of [8, 10, 12]) c.set(x, 12, 'y');
}

function footlocker(c: Canvas, open: boolean): void {
  c.ellipse(13, 17, 11, 1.6, 'D');
  c.rect(1, 6, 24, 16, 'p');
  c.rect(1, 6, 24, 9, 'V');
  c.rect(1, 13, 24, 16, 'p');
  c.rect(1, 6, 24, 6, 'P');
  c.rect(1, 16, 24, 16, 'i');
  c.rect(8, 6, 9, 16, 'c');
  c.rect(17, 6, 18, 16, 'c');
  if (open) {
    c.rect(1, 1, 24, 5, 'p');
    c.rect(2, 2, 23, 4, 'i');
    c.rect(2, 2, 23, 2, 'D');
  } else {
    c.rect(1, 2, 24, 5, 'p');
    c.rect(1, 2, 24, 3, 'V');
    c.rect(8, 2, 9, 5, 'c');
    c.rect(17, 2, 18, 5, 'c');
  }
  for (const [x, y] of [[2, 7], [23, 7], [2, 15], [23, 15]] as const) c.set(x, y, 'N');
  c.rect(11, open ? 8 : 6, 14, open ? 11 : 9, 'q');
  c.rect(11, open ? 8 : 6, 14, open ? 8 : 6, 'y');
  c.set(12, open ? 10 : 8, 'i');
}

function panelBoards(c: Canvas, loose: boolean): void {
  c.rect(0, 14, 17, 15, 'D');
  c.rect(1, 1, 16, 14, 'b');
  for (const x of [1, 6, 11]) {
    c.rect(x, 0, x + 4, 14, loose ? 'c' : 'b');
    c.rect(x, 0, x, 14, 'a');
    c.rect(x + 1, 1, x + 1, 13, 'd');
    c.set(x + 2, 3, 'i');
    c.set(x + 2, 11, 'i');
  }
  if (loose) {
    c.rect(2, 4, 4, 13, 'i');
    c.rect(11, 0, 15, 4, 'a');
  } else {
    c.set(12, 6, 'a');
    c.set(12, 7, 'a');
  }
}

// ---------------------------------------------------------------- worked variants of existing props

/** The stove with its fire banked: coals under ash, no glow. */
function bankedStove(): Bitmap {
  const base = PROP_ART.stove!.bm;
  const px = base.px.map((p, i) => {
    if (!p) return p;
    const x = i % base.w;
    const y = Math.floor(i / base.w);
    if (x >= 7 && x <= 15 && y >= 10 && y <= 16) {
      const lum = p[0] * 0.5 + p[1] * 0.4 + p[2] * 0.1;
      if (lum > 90) return [64, 38, 28] as [number, number, number];
    }
    return p;
  });
  return overlay({ ...base, px }, (c) => {
    for (const [x, y] of [[8, 14], [10, 15], [12, 14], [13, 15], [9, 16], [11, 12]] as const) c.set(x, y, 'j');
    c.rect(9, 15, 12, 15, 'D');
    c.set(10, 14, 'z');
  });
}

/** The bunk with its blanket dragged back and the mat checked. */
function rumpledCot(): Bitmap {
  return overlay(PROP_ART.cot!.bm, (c) => {
    c.rect(10, 9, 22, 12, 'q');
    c.rect(10, 12, 22, 12, 'Q');
    for (const x of [12, 15, 18, 21]) c.set(x, 10, 'Q');
    c.poly([[21, 7], [29, 8], [29, 13], [21, 12]], 'S');
    c.rect(22, 9, 28, 9, 't');
    c.set(24, 11, 's');
    c.rect(26, 12, 28, 13, 's');
  });
}

export interface PropState {
  bm: Bitmap;
  wWorld: number;
  hang: boolean;
  emit?: boolean;
}

export const FURNITURE_ART: Record<string, PropState> = {
  desk: { bm: DESK, wWorld: 0.78, hang: false },
  shelf: { bm: SHELF, wWorld: 0.46, hang: false },
  pot: { bm: sprite(22, 15, pot), wWorld: 0.42, hang: false },
  ktable: { bm: sprite(29, 21, (c) => ktable(c, false)), wWorld: 0.78, hang: false },
  radio: { bm: sprite(22, 20, radio), wWorld: 0.46, hang: false, emit: true },
  maptable: { bm: sprite(35, 21, mapTable), wWorld: 0.9, hang: false },
  strongbox: { bm: sprite(22, 18, (c) => strongbox(c, false)), wWorld: 0.5, hang: false },
  footlocker: { bm: sprite(26, 18, (c) => footlocker(c, false)), wWorld: 0.62, hang: false },
  panel: { bm: sprite(18, 16, (c) => panelBoards(c, false)), wWorld: 0.36, hang: false },
};

/** What a worked prop looks like, and what a trapped one gives away. */
export const FURNITURE_STATES: Record<string, { used?: PropState; wired?: PropState }> = {
  desk: { used: { bm: DESK_OPEN, wWorld: 0.78, hang: false }, wired: { bm: DESK_WIRED, wWorld: 0.78, hang: false } },
  shelf: { used: { bm: SHELF_USED, wWorld: 0.46, hang: false }, wired: { bm: SHELF_WIRED, wWorld: 0.46, hang: false } },
  crate: { used: { bm: CRATE_OPEN, wWorld: 0.58, hang: false }, wired: { bm: CRATE_WIRED, wWorld: 0.58, hang: false } },
  pot: { used: { bm: sprite(22, 15, potTipped), wWorld: 0.46, hang: false } },
  ktable: { used: { bm: sprite(29, 21, (c) => ktable(c, true)), wWorld: 0.78, hang: false } },
  stove: { used: { bm: bankedStove(), wWorld: 0.7, hang: false } },
  cot: { used: { bm: rumpledCot(), wWorld: 0.86, hang: false } },
  strongbox: { used: { bm: sprite(22, 18, (c) => strongbox(c, true)), wWorld: 0.5, hang: false } },
  footlocker: { used: { bm: sprite(26, 18, (c) => footlocker(c, true)), wWorld: 0.62, hang: false } },
  panel: { used: { bm: sprite(18, 16, (c) => panelBoards(c, true)), wWorld: 0.36, hang: false } },
};
