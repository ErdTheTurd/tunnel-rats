import type { TutArt } from '../game/tutorial';
import { ITEM_ART } from './itemSprites';
import { drawText, textWidth } from './font';
import type { Bitmap } from './sprites';
import type { ItemKind } from '../game/types';

type G = CanvasRenderingContext2D;

/** The slate the general points at: a pencil sketch on field-board paper, 128 by 92. */
export const ART_W = 128;
export const ART_H = 92;

const PAPER = '#b8a26a';
const PAPER2 = '#c9b47a';
const INK = '#2b241c';
const PENCIL = '#5a4e3c';
const RED = '#8a2a1c';
const GREEN = '#4f6a2c';
const WOOD = '#6b4a2a';
const DIRT = '#5a3c24';
const DIRT2 = '#74502e';
const SKIN = '#cf9168';
const OLIVE = '#4a5a2a';
const SKY = '#a9c4c8';
const GOLD = '#d8a850';

function R(g: G, x: number, y: number, w: number, h: number, c: string): void {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}

function L(g: G, x0: number, y0: number, x1: number, y1: number, c: string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  g.fillStyle = c;
  for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
}

function box(g: G, x: number, y: number, w: number, h: number, c: string): void {
  R(g, x, y, w, 1, c);
  R(g, x, y + h - 1, w, 1, c);
  R(g, x, y, 1, h, c);
  R(g, x + w - 1, y, 1, h, c);
}

function icon(g: G, kind: ItemKind, x: number, y: number): void {
  const bm: Bitmap = ITEM_ART[kind];
  for (let j = 0; j < bm.h; j++) {
    for (let i = 0; i < bm.w; i++) {
      const c = bm.px[j * bm.w + i];
      if (!c) continue;
      g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      g.fillRect(x + i, y + j, 1, 1);
    }
  }
}

function cap(g: G, x: number, y: number, label: string): number {
  const w = textWidth(label, 1) + 6;
  R(g, x, y + 1, w, 11, '#1a120c');
  R(g, x, y, w, 11, '#d8cdb0');
  R(g, x, y, w, 1, '#f0e8d0');
  R(g, x, y + 9, w, 2, '#9a8c6c');
  drawText(g, label, x + 3, y + 2, INK, 1, null);
  return w;
}

/** A small soldier, in profile: stand, crouch or crawl. */
function man(g: G, x: number, y: number, pose: 0 | 1 | 2, c = OLIVE): void {
  if (pose === 0) {
    R(g, x + 1, y, 6, 6, SKIN);
    R(g, x, y - 1, 8, 3, c);
    R(g, x, y + 6, 8, 12, c);
    R(g, x + 1, y + 18, 3, 9, '#33401e');
    R(g, x + 4, y + 18, 3, 9, '#33401e');
  } else if (pose === 1) {
    R(g, x + 3, y + 8, 6, 6, SKIN);
    R(g, x + 2, y + 7, 8, 3, c);
    R(g, x, y + 14, 8, 8, c);
    R(g, x + 6, y + 22, 7, 4, '#33401e');
    R(g, x, y + 22, 4, 4, '#33401e');
  } else {
    R(g, x + 20, y + 18, 6, 6, SKIN);
    R(g, x + 19, y + 17, 8, 3, c);
    R(g, x, y + 20, 20, 6, c);
    R(g, x - 4, y + 22, 5, 3, '#33401e');
    R(g, x + 12, y + 17, 6, 3, c);
  }
}

function hunter(g: G, x: number, y: number): void {
  R(g, x, y, 8, 3, '#3a2a1a');
  R(g, x + 1, y + 3, 6, 5, '#b98558');
  R(g, x, y + 8, 8, 12, '#272d1c');
  R(g, x + 1, y + 20, 3, 8, '#1a1f12');
  R(g, x + 4, y + 20, 3, 8, '#1a1f12');
}

function arrow(g: G, x0: number, y0: number, x1: number, y1: number, c = RED): void {
  L(g, x0, y0, x1, y1, c);
  const a = Math.atan2(y1 - y0, x1 - x0);
  for (const s of [-0.5, 0.5]) L(g, x1, y1, Math.round(x1 - Math.cos(a + s) * 5), Math.round(y1 - Math.sin(a + s) * 5), c);
}

function rings(g: G, cx: number, cy: number, n: number, step: number, c: string, t: number): void {
  for (let i = 1; i <= n; i++) {
    const r = i * step + (Math.floor(t * 3) % 2);
    for (let a = -1.0; a <= 1.0; a += 0.12) g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
  }
  g.fillStyle = c;
}

function dither(g: G, x: number, y: number, w: number, h: number, c: string): void {
  g.fillStyle = c;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((i + j) % 2 === 0) g.fillRect(x + i, y + j, 1, 1);
}

const DRAW: Record<TutArt, (g: G, t: number) => void> = {
  intro(g) {
    R(g, 14, 10, 62, 70, '#d8cdb0');
    box(g, 14, 10, 62, 70, PENCIL);
    for (let i = 0; i < 6; i++) R(g, 22, 20 + i * 8, 40 + ((i * 7) % 14), 2, INK);
    R(g, 22, 68, 30, 2, RED);
    cap(g, 84, 18, 'ENTER');
    drawText(g, 'NEXT', 84, 32, INK, 1, null);
    cap(g, 84, 48, 'ESC');
    drawText(g, 'SKIP', 84, 62, INK, 1, null);
  },
  crawl(g) {
    man(g, 10, 18, 0);
    man(g, 50, 18, 1);
    man(g, 82, 14, 2);
    R(g, 6, 48, 116, 2, DIRT);
    drawText(g, 'UP', 8 + cap(g, 8, 56, 'X') + 3, 58, INK, 1, null);
    drawText(g, 'DOWN', 46 + cap(g, 46, 56, 'C') + 3, 58, INK, 1, null);
    drawText(g, 'CREEP: QUIET', 8 + cap(g, 8, 74, 'SHIFT') + 4, 76, RED, 1, null);
  },
  listen(g, t) {
    R(g, 4, 30, 120, 30, '#1f160e');
    R(g, 4, 30, 120, 3, DIRT);
    R(g, 4, 57, 120, 3, DIRT);
    man(g, 12, 33, 1);
    hunter(g, 98, 26);
    g.fillStyle = RED;
    rings(g, 22, 44, 4, 8, RED, t);
    dither(g, 76, 38, 4, 14, '#3a2a1a');
    drawText(g, 'HEARD', 62, 8, RED, 1, null);
    drawText(g, 'CREEP: SHORT RANGE', 6, 70, INK, 1, null);
    drawText(g, 'RUN: LONG RANGE', 6, 80, INK, 1, null);
  },
  fight(g) {
    cap(g, 6, 6, 'V');
    R(g, 8, 24, 3, 12, WOOD);
    R(g, 7, 20, 5, 4, '#33302a');
    L(g, 9, 6 + 14, 9, 6 + 14, INK);
    R(g, 9, 36, 2, 14, '#c8ccc0');
    R(g, 8, 50, 4, 3, INK);
    drawText(g, 'KNIFE', 4, 58, INK, 1, null);
    cap(g, 48, 6, 'R');
    R(g, 44, 26, 22, 7, '#2a2a28');
    R(g, 44, 26, 22, 1, '#5a5a52');
    R(g, 48, 33, 7, 12, '#2a2a28');
    R(g, 58, 33, 4, 5, '#1a1a18');
    drawText(g, 'PISTOL', 42, 58, INK, 1, null);
    cap(g, 88, 6, 'G');
    R(g, 88, 28, 14, 16, SKIN);
    R(g, 102, 30, 10, 12, SKIN);
    arrow(g, 84, 36, 112, 36, RED);
    R(g, 114, 24, 8, 22, OLIVE);
    drawText(g, 'SHOVE', 84, 58, INK, 1, null);
    drawText(g, 'FROM BEHIND: SILENT', 4, 76, RED, 1, null);
  },
  spider(g, t) {
    R(g, 4, 20, 58, 40, DIRT);
    dither(g, 4, 20, 58, 40, DIRT2);
    R(g, 20, 34, 26, 14, '#1a1008');
    R(g, 18, 32, 30, 4, WOOD);
    R(g, 18, 32, 30, 1, '#8a6a3a');
    if (Math.floor(t * 1.5) % 2 === 0) {
      R(g, 26, 40, 2, 2, GOLD);
      R(g, 36, 40, 2, 2, GOLD);
    }
    drawText(g, 'LID', 24, 62, INK, 1, null);
    R(g, 70, 36, 50, 10, WOOD);
    R(g, 74, 30, 12, 6, '#d8cdb0');
    R(g, 90, 28, 8, 8, SKIN);
    drawText(g, 'Z Z', 98, 20, PENCIL, 1, null);
    drawText(g, 'SLEEPER', 70, 52, INK, 1, null);
    L(g, 8, 76, 60, 76, RED);
    arrow(g, 40, 76, 62, 76, RED);
    R(g, 8, 72, 4, 8, INK);
    drawText(g, 'PATROL', 70, 72, INK, 1, null);
  },
  none(g) {
    hunter(g, 14, 22);
    L(g, 8, 18, 36, 52, RED);
    L(g, 36, 18, 8, 52, RED);
    L(g, 9, 18, 37, 52, RED);
    L(g, 37, 18, 9, 52, RED);
    drawText(g, 'NO HUNTERS', 44, 22, INK, 1, null);
    R(g, 52, 54, 3, 22, WOOD);
    R(g, 112, 54, 3, 22, WOOD);
    L(g, 55, 66, 112, 66, '#d8cdb0');
    R(g, 76, 66, 10, 12, '#6a6a60');
    R(g, 76, 66, 10, 2, '#8a8a80');
    drawText(g, 'WIRE', 4, 66, RED, 1, null);
    drawText(g, 'PIT', 4, 78, RED, 1, null);
  },
  light(g, t) {
    R(g, 8, 36, 26, 12, '#34362f');
    R(g, 8, 36, 26, 2, '#585c50');
    R(g, 2, 33, 8, 18, '#585c50');
    for (let i = 0; i < 4; i++) {
      const x = 38 + i * 6;
      R(g, x, 38 - i * 2, 3, 10 + i * 4, GOLD);
    }
    g.fillStyle = '#e6d890';
    for (let j = -14; j <= 14; j++) for (let i = 0; i < 70; i++) if (Math.abs(j) < i * 0.22 && (i + j) % 3 === 0) g.fillRect(36 + i, 42 + j, 1, 1);
    icon(g, 'bulb', 4, 60);
    icon(g, 'lamp', 24, 60);
    drawText(g, '+1', 8, 78, INK, 1, null);
    drawText(g, '+2', 28, 78, INK, 1, null);
    for (let i = 0; i < 4; i++) R(g, 70 + i * 10, 74, 8, 8, i < 1 + Math.floor(t * 0.7) % 4 ? GOLD : '#7a6a3a');
    drawText(g, 'BEAM', 70, 62, INK, 1, null);
  },
  desk(g) {
    R(g, 8, 36, 110, 10, WOOD);
    R(g, 8, 36, 110, 2, '#8a6a3a');
    R(g, 12, 46, 100, 30, '#4a3220');
    R(g, 16, 52, 28, 18, '#33220f');
    R(g, 48, 52, 28, 18, '#33220f');
    R(g, 80, 52, 28, 18, '#33220f');
    R(g, 20, 50, 20, 3, '#8a6a3a');
    R(g, 84, 50, 20, 3, '#8a6a3a');
    icon(g, 'parchment', 14, 18);
    icon(g, 'charcoal', 40, 18);
    icon(g, 'bulb', 66, 18);
    icon(g, 'canteen', 92, 18);
    cap(g, 8, 4, 'E');
    drawText(g, 'SEARCH', 24, 6, INK, 1, null);
  },
  pack(g) {
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
      R(g, 6 + i * 18, 8 + j * 18, 16, 16, '#3a2518');
      box(g, 6 + i * 18, 8 + j * 18, 16, 16, '#8a6a3a');
    }
    icon(g, 'bamboo', 6, 8);
    icon(g, 'vine', 24, 8);
    icon(g, 'cloth', 42, 26);
    icon(g, 'stick', 60, 26);
    icon(g, 'wire', 6, 44);
    icon(g, 'bristles', 24, 44);
    arrow(g, 82, 28, 96, 28, RED);
    icon(g, 'ladder', 100, 20);
    cap(g, 6, 66, 'TAB');
    cap(g, 40, 66, 'Q');
    drawText(g, 'CRAFT', 56, 68, INK, 1, null);
    drawText(g, 'PACK PAUSES', 6, 82, PENCIL, 1, null);
  },
  book(g) {
    R(g, 18, 8, 92, 62, '#4a5a2a');
    box(g, 18, 8, 92, 62, '#2f3a1c');
    R(g, 23, 13, 40, 52, '#c9b680');
    R(g, 66, 13, 40, 52, '#c9b680');
    R(g, 63, 13, 3, 52, '#2a331a');
    for (let r = 0; r < 4; r++) {
      R(g, 27, 18 + r * 12, 18, 2, RED);
      R(g, 70, 18 + r * 12, 18, 2, RED);
      R(g, 27, 22 + r * 12, 30, 1, INK);
      R(g, 70, 22 + r * 12, 30, 1, INK);
    }
    cap(g, 8, 76, 'B');
    drawText(g, 'EVERY RECIPE', 28, 78, INK, 1, null);
  },
  dig(g, t) {
    R(g, 6, 8, 70, 60, DIRT);
    dither(g, 6, 8, 70, 60, DIRT2);
    R(g, 34, 30, 14, 16, '#1a1008');
    R(g, 6, 8, 70, 2, '#2a1a10');
    const w = Math.floor(t * 2) % 3;
    for (let i = 0; i <= w; i++) {
      R(g, 52 + i * 5, 34 - i * 3, 2, 8 + i * 6, GOLD);
    }
    drawText(g, 'HOLLOW', 80, 10, RED, 1, null);
    L(g, 76, 20, 50, 36, RED);
    R(g, 82, 36, 3, 28, WOOD);
    R(g, 78, 62, 11, 8, '#8c9082');
    cap(g, 6, 74, 'E');
    drawText(g, 'TAP, THEN HOLD', 24, 76, INK, 1, null);
  },
  shaft(g) {
    R(g, 0, 0, 128, 26, SKY);
    R(g, 0, 22, 128, 4, GREEN);
    R(g, 0, 26, 128, 66, DIRT);
    dither(g, 0, 26, 128, 66, DIRT2);
    R(g, 54, 26, 20, 40, '#1a1008');
    R(g, 54, 4, 20, 22, '#d8e8e8');
    R(g, 100, 6, 8, 8, '#f0e0a0');
    R(g, 55, 26, 2, 40, WOOD);
    R(g, 71, 26, 2, 40, WOOD);
    for (let y = 30; y < 66; y += 6) R(g, 55, y, 18, 2, '#8a6a3a');
    R(g, 20, 60, 60, 20, '#1a1008');
    R(g, 20, 78, 60, 2, DIRT2);
    arrow(g, 92, 62, 92, 34, RED);
    drawText(g, 'LADDER', 4 + cap(g, 4, 72, 'E') + 4, 74, '#e6d8b8', 1, null);
  },
  water(g) {
    R(g, 6, 40, 24, 8, '#6a6a60');
    R(g, 8, 34, 20, 6, '#3a3a34');
    R(g, 10, 48, 16, 20, '#53707a');
    R(g, 10, 48, 16, 2, '#7a9ba3');
    R(g, 34, 44, 3, 24, WOOD);
    icon(g, 'canteen', 40, 24);
    arrow(g, 58, 34, 72, 30, RED);
    R(g, 74, 6, 48, 62, '#8a4a2a');
    R(g, 74, 6, 20, 62, '#4a2a18');
    dither(g, 74, 6, 20, 62, '#2a1810');
    for (const [x, y] of [[78, 14], [84, 30], [80, 46], [88, 22], [76, 56]] as const) R(g, x, y, 2, 1, '#9ab8c0');
    drawText(g, 'WET', 78, 72, INK, 1, null);
    drawText(g, 'DRY', 104, 72, INK, 1, null);
    cap(g, 6, 74, 'T');
  },
  brush(g) {
    R(g, 26, 8, 48, 40, '#6b4a2a');
    box(g, 26, 8, 48, 40, '#2a1a10');
    R(g, 30, 12, 40, 32, '#c9b47a');
    R(g, 34, 16, 14, 4, INK);
    R(g, 34, 24, 30, 3, INK);
    R(g, 34, 31, 22, 3, INK);
    dither(g, 50, 12, 20, 14, '#5a3c24');
    R(g, 36, 44, 4, 28, WOOD);
    icon(g, 'brush', 84, 18);
    arrow(g, 82, 30, 66, 30, RED);
    cap(g, 6, 76, 'E');
    drawText(g, 'HOLD', 24, 78, INK, 1, null);
  },
  map(g) {
    R(g, 6, 6, 62, 56, '#d8c898');
    box(g, 6, 6, 62, 56, PENCIL);
    dither(g, 38, 6, 30, 56, '#8a7a50');
    L(g, 12, 50, 30, 50, INK);
    L(g, 30, 50, 30, 28, INK);
    L(g, 30, 28, 50, 28, INK);
    R(g, 46, 24, 5, 5, RED);
    R(g, 14, 44, 3, 3, RED);
    R(g, 24, 33, 5, 1, GREEN);
    for (let i = 0; i < 4; i++) icon(g, 'parchment', 76 + (i % 2) * 18, 6 + Math.floor(i / 2) * 14);
    arrow(g, 98, 40, 98, 52, RED);
    icon(g, 'map', 90, 52);
    drawText(g, 'READ', 6 + cap(g, 6, 70, 'N') + 3, 72, INK, 1, null);
    drawText(g, 'MARK', 60 + cap(g, 60, 70, 'E') + 3, 72, INK, 1, null);
    drawText(g, '4 PARCHMENT = 1 MAP', 6, 84, PENCIL, 1, null);
  },
  pit(g) {
    R(g, 4, 10, 76, 56, '#4a3220');
    dither(g, 4, 10, 76, 56, '#5a3c24');
    R(g, 26, 26, 30, 26, '#1a1008');
    for (let i = 0; i < 5; i++) {
      R(g, 30 + i * 5, 34 - (i % 2) * 3, 2, 16, '#d8cdb0');
      R(g, 30 + i * 5, 34 - (i % 2) * 3, 2, 2, RED);
    }
    for (const [x, y] of [[14, 20], [62, 22], [20, 58], [60, 56], [44, 18], [10, 40]] as const) R(g, x, y, 3, 2, '#6a7a2a');
    drawText(g, 'LEAVES', 84, 14, RED, 1, null);
    L(g, 84, 24, 62, 22, RED);
    drawText(g, 'PIT', 90, 36, INK, 1, null);
    cap(g, 84, 52, 'SPC');
    drawText(g, 'HOP', 84, 68, INK, 1, null);
    cap(g, 6, 74, 'E');
    drawText(g, 'CLIP WIRE', 24, 76, INK, 1, null);
  },
  loop(g, t) {
    R(g, 8, 10, 46, 46, '#1f160e');
    box(g, 14, 16, 34, 34, DIRT2);
    const k = Math.floor(t * 2) % 4;
    const pts: [number, number][] = [[11, 13], [45, 13], [45, 47], [11, 47]];
    R(g, pts[k]![0]!, pts[k]![1]!, 4, 4, GOLD);
    R(g, 82, 14, 12, 24, '#2a4a7a');
    R(g, 84, 16, 8, 20, '#6a9ada');
    R(g, 100, 48, 12, 24, '#7a2a6a');
    R(g, 102, 50, 8, 20, '#da7aca');
    for (let i = 0; i < 8; i++) R(g, 88 + (i % 2) * 2 + (i > 3 ? 4 : 0), 40 + i * 1, 2, 2, PENCIL);
    arrow(g, 60, 30, 78, 26, RED);
    drawText(g, 'DOES NOT ADD UP', 4, 64, RED, 1, null);
    drawText(g, 'TRUST MAP', 4, 76, INK, 1, null);
  },
  team(g, t) {
    R(g, 4, 60, 120, 2, DIRT);
    man(g, 20, 36, 2);
    R(g, 46, 14, 7, 7, RED);
    R(g, 48, 12, 3, 11, '#f0e0d0');
    R(g, 44, 16, 11, 3, '#f0e0d0');
    man(g, 70, 30, 1, '#5a6a3a');
    R(g, 82, 48, 18, 3, SKIN);
    const w = Math.floor(t * 2) % 4;
    R(g, 20, 70, 6 + w * 10, 4, GOLD);
    box(g, 20, 70, 46, 4, PENCIL);
    cap(g, 76, 66, 'E');
    drawText(g, 'HOLD 3 S', 76, 80, INK, 1, null);
  },
  goal(g, t) {
    R(g, 8, 6, 112, 62, '#d8c898');
    box(g, 8, 6, 112, 62, PENCIL);
    L(g, 18, 56, 50, 56, INK);
    L(g, 50, 56, 50, 24, INK);
    L(g, 50, 24, 100, 24, INK);
    L(g, 100, 24, 100, 44, INK);
    R(g, 94, 40, 12, 12, RED);
    L(g, 94, 40, 106, 52, '#f0e0d0');
    L(g, 106, 40, 94, 52, '#f0e0d0');
    R(g, 14, 52, 8, 8, GREEN);
    drawText(g, 'EXIT', 12, 62, GREEN, 1, null);
    drawText(g, 'OBJ', 92, 54, RED, 1, null);
    if (Math.floor(t * 2) % 2 === 0) arrow(g, 56, 56, 56, 34, RED);
    drawText(g, 'GO. QUIET.', 8, 76, INK, 1, null);
  },
};

/** Draws one page's sketch onto a 128x92 canvas, paper and all. */
export function drawTutArt(g: G, art: TutArt, t: number): void {
  g.clearRect(0, 0, ART_W, ART_H);
  R(g, 0, 0, ART_W, ART_H, PAPER);
  dither(g, 0, 0, ART_W, ART_H, PAPER2);
  g.fillStyle = PAPER;
  DRAW[art](g, t);
  box(g, 0, 0, ART_W, ART_H, '#6b5030');
}
