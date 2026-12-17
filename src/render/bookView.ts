import { RECIPES, type Recipe } from '../game/craft';
import { BOOK_NEXT, BOOK_PER_PAGE, BOOK_PREV, PACK_CLOSE, bookPages, bookSpreads } from '../game/sim';
import type { ItemKind, SimState } from '../game/types';
import { CHAR_W, drawText, textWidth, wrapText } from './font';
import { ITEM_ART } from './itemSprites';
import { PAL } from './palette';
import type { HitRect } from './mapView';
import type { Bitmap } from './sprites';

const INK = '#2b241c';
const PENCIL = '#5a4e3c';
const RED = '#8a2a1c';

function blit(g: CanvasRenderingContext2D, bm: Bitmap, x: number, y: number, sc = 1): void {
  for (let j = 0; j < bm.h; j++) {
    for (let i = 0; i < bm.w; i++) {
      const c = bm.px[j * bm.w + i];
      if (!c) continue;
      g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      g.fillRect(x + i * sc, y + j * sc, sc, sc);
    }
  }
}

/** What a recipe makes, as an icon: the item itself, or the nearest thing for the two that make none. */
export function bookResult(r: Recipe): ItemKind {
  if (r.out) return r.out;
  return r.id === 'fill' ? 'canteen' : r.id === 'combine' ? 'map' : r.id === 'brush' ? 'brush' : 'map';
}

/** What a recipe uses, as icons with counts. The two that need no parts get a plain stand-in and a note. */
export function bookParts(r: Recipe): { kind: ItemKind; n: number }[] {
  if (r.needs.length) return r.needs.map(([kind, n]) => ({ kind, n }));
  if (r.id === 'combine') return [{ kind: 'map', n: 2 }];
  if (r.id === 'fill') return [{ kind: 'bucket', n: 1 }];
  return [];
}

const NOTE: Record<string, string> = { fill: 'AT A WELL. CANTEEN OR BUCKET', combine: 'TWO MAPS BECOME ONE SHEET' };

/** Every line that appears on the notes page. */
export const BOOK_NOTES = [
  'PARTS LIE IN DESKS, CRATES AND ALONG THE TUNNELS.',
  'TAB OPENS THE PACK. Q SWITCHES TO CRAFT.',
  'B OPENS THIS BOOK. A D TURN THE PAGE.',
  'THE BOOK LISTS EVERY RECIPE, MADE OR NOT.',
];

function pageRecipes(page: number): Recipe[] {
  return RECIPES.slice(page * BOOK_PER_PAGE, page * BOOK_PER_PAGE + BOOK_PER_PAGE);
}

function drawPage(g: CanvasRenderingContext2D, page: number, x: number, y: number, pw: number, ph: number): void {
  const last = bookPages() - 1;
  const num = String(page + 1);
  drawText(g, page === last ? 'NOTES' : 'TUNNEL CRAFT', x + 6, y + 5, INK, 1, null);
  drawText(g, num, x + pw - 6 - textWidth(num, 1), y + ph - 10, PENCIL, 1, null);
  g.fillStyle = PENCIL;
  g.fillRect(x + 6, y + 15, pw - 12, 1);
  if (page === last) {
    let ny = y + 22;
    for (const n of BOOK_NOTES) {
      for (const l of wrapText(n, Math.floor((pw - 16) / CHAR_W))) {
        drawText(g, l, x + 8, ny, INK, 1, null);
        ny += 9;
      }
      ny += 4;
    }
    g.fillStyle = RED;
    g.fillRect(x + 8, ny + 2, 3, 3);
    drawText(g, 'CHARCOAL MARKS A MAP.', x + 15, ny, RED, 1, null);
    return;
  }
  const top = y + 19;
  const rows = BOOK_PER_PAGE;
  const rh = Math.floor((ph - 32) / rows);
  pageRecipes(page).forEach((r, i) => {
    const ry = top + i * rh;
    drawText(g, r.name, x + 8, ry, RED, 1, null);
    const parts = bookParts(r);
    let ix = x + 8;
    const iy = ry + 9;
    parts.forEach((pt, k) => {
      if (k > 0) drawText(g, '+', ix, iy + 5, INK, 1, null);
      if (k > 0) ix += 8;
      blit(g, ITEM_ART[pt.kind], ix, iy, 1);
      ix += 17;
      if (pt.n > 1) {
        const t = `X${pt.n}`;
        drawText(g, t, ix, iy + 5, RED, 1, null);
        ix += textWidth(t, 1) + 2;
      }
    });
    drawText(g, '>', ix + 1, iy + 5, INK, 1, null);
    blit(g, ITEM_ART[bookResult(r)], ix + 11, iy, 1);
    if (rh >= 36) {
      const line = NOTE[r.id] ?? r.makes;
      const w = Math.floor((pw - 16) / CHAR_W);
      drawText(g, wrapText(line, w)[0] ?? '', x + 8, iy + 18, PENCIL, 1, null);
    }
    g.fillStyle = 'rgba(90,78,60,0.35)';
    g.fillRect(x + 8, ry + rh - 3, pw - 16, 1);
  });
}

/** The field manual, held open first person: an olive-drab cloth cover, two typed pages, every recipe. */
export function drawBookSheet(g: CanvasRenderingContext2D, w: number, h: number, state: SimState, rects: HitRect[], touch: boolean): void {
  g.fillStyle = 'rgba(6,3,2,0.72)';
  g.fillRect(0, 0, w, h);
  const footH = 22;
  const bx = 4;
  const by = 4;
  const bw = w - 8;
  const bh = h - footH - by;
  // cover, spine and worn edges
  g.fillStyle = '#2f3a1c';
  g.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  g.fillStyle = '#4a5a2a';
  g.fillRect(bx, by, bw, bh);
  g.fillStyle = '#5f7236';
  g.fillRect(bx, by, bw, 2);
  g.fillStyle = '#3a4822';
  g.fillRect(bx, by + bh - 2, bw, 2);
  for (let i = 0; i < 60; i++) {
    const hx = Math.abs((Math.sin(i * 91.7) * 43758.5453) % 1);
    const hy = Math.abs((Math.sin(i * 17.3 + 5) * 24634.6345) % 1);
    g.fillStyle = i % 2 ? '#3f4e24' : '#566a30';
    g.fillRect(bx + hx * (bw - 2), by + hy * (bh - 2), 2 + (i % 3), 1);
  }
  const m = 5;
  const px = bx + m;
  const py = by + m;
  const pw = Math.floor((bw - m * 2 - 3) / 2);
  const ph = bh - m * 2;
  const left = state.bookPage * 2;
  for (const [i, side] of [[0, px], [1, px + pw + 3]] as const) {
    g.fillStyle = '#c9b680';
    g.fillRect(side, py, pw, ph);
    g.fillStyle = '#d8c892';
    g.fillRect(side, py, pw, 1);
    g.fillStyle = '#a8955f';
    g.fillRect(side, py + ph - 1, pw, 1);
    g.fillRect(i === 0 ? side + pw - 1 : side, py, 1, ph);
    const pg = left + i;
    if (pg < bookPages()) drawPage(g, pg, side, py, pw, ph);
  }
  g.fillStyle = '#2a331a';
  g.fillRect(px + pw, py, 3, ph);

  const cx0 = bx + bw - 14;
  g.fillStyle = '#6a3a1a';
  g.fillRect(cx0 - 1, by + 1, 12, 10);
  drawText(g, 'X', cx0 + 2, by + 2, '#fbe8c0', 1, null);
  rects.push({ idx: PACK_CLOSE, x: cx0 - 4, y: by, w: 18, h: 14 });

  // footer: title, page buttons, hint
  const fy = h - footH + 2;
  g.fillStyle = 'rgba(16,9,6,0.82)';
  g.fillRect(0, fy - 2, w, footH);
  const spreads = bookSpreads();
  const mk = (label: string, x: number, idx: number, on: boolean): void => {
    const bw2 = textWidth(label, 1) + 12;
    g.fillStyle = on ? '#6a3a1a' : '#3a2a20';
    g.fillRect(x, fy, bw2, 11);
    drawText(g, label, x + 6, fy + 2, on ? '#fbe8c0' : PAL.textDim, 1, PAL.textShadow);
    rects.push({ idx, x, y: fy, w: bw2, h: 13 });
  };
  mk('PREV', 6, BOOK_PREV, state.bookPage > 0);
  const nl = 'NEXT';
  mk(nl, w - 6 - (textWidth(nl, 1) + 12), BOOK_NEXT, state.bookPage < spreads - 1);
  const hint = state.message && state.messageT > 0 ? state.message : touch ? 'TAP PREV, NEXT OR X' : 'FIELD MANUAL  A D: PAGE  B OR E: CLOSE';
  const hl = wrapText(hint, Math.floor((w - 110) / CHAR_W))[0] ?? '';
  drawText(g, hl, Math.floor((w - textWidth(hl, 1)) / 2), fy + 2, PAL.textDim, 1, PAL.textShadow);
}

/** The recipe ids on every page, in order: what the book lists. */
export function bookRecipeIds(): string[] {
  const out: string[] = [];
  for (let p = 0; p < bookPages(); p++) for (const r of pageRecipes(p)) out.push(r.id);
  return out;
}
