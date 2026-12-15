import { drawText, textWidth } from './font';

/**
 * Headings use the HUD font at an integer scale (one hard shadow at most). The title logo is the one
 * piece of lettering with its own hand-cut set: crate stencil capitals with the bridges left in.
 */
export const DISPLAY_H = 7;

type FillCtx = Pick<CanvasRenderingContext2D, 'fillRect' | 'fillStyle'>;

export interface DisplayOpts {
  scale?: number;
  color?: string;
  shadow?: string | null;
  shadowOffset?: number;
  align?: 'left' | 'center' | 'right';
}

export function measureDisplay(text: string, scale = 1, tracking = 0): number {
  return textWidth(text, scale, tracking);
}

/** Draw a heading in the HUD face. Returns the ink width. */
export function drawDisplay(ctx: FillCtx, text: string, x: number, y: number, opts: DisplayOpts = {}): number {
  const scale = opts.scale ?? 1;
  const w = measureDisplay(text, scale);
  const x0 = opts.align === 'center' ? x - Math.floor(w / 2) : opts.align === 'right' ? x - w : x;
  drawText(ctx, text, x0, y, opts.color ?? '#e6d8b8', scale, opts.shadow ?? null);
  return w;
}

export const STENCIL_H = 11;

const S = (s: string): string[] => s.trim().split('\n').map((r) => r.trim());

/** Solid crate-stencil capitals: 11 rows, 9 wide, 2px strokes. The stencil look comes from paint dropout, not cuts. */
const STENCIL: Record<string, string[]> = {
  T: S(`
#########
#########
...##....
...##....
...##....
...##....
...##....
...##....
...##....
...##....
...##....`),
  U: S(`
##.....##
##.....##
##.....##
##.....##
##.....##
##.....##
##.....##
##.....##
##.....##
#########
.#######.`),
  N: S(`
####...##
####...##
##.##..##
##.##..##
##.##..##
##..##.##
##..##.##
##..##.##
##...####
##...####
##...####`),
  E: S(`
#########
#########
##.......
##.......
#######..
#######..
##.......
##.......
##.......
#########
#########`),
  L: S(`
##.......
##.......
##.......
##.......
##.......
##.......
##.......
##.......
##.......
#########
#########`),
  R: S(`
#######..
#########
##.....##
##.....##
#########
#######..
##...##..
##...##..
##.....##
##.....##
##.....##`),
  A: S(`
..#####..
.#######.
##.....##
##.....##
##.....##
#########
#########
##.....##
##.....##
##.....##
##.....##`),
  S: S(`
.#######.
#########
##.....##
##.......
########.
.#######.
.########
.......##
##.....##
#########
.#######.`),
};

const STENCIL_GAP = 1;
const STENCIL_SPACE = 9;

function sHash(a: number, b: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ 0x7f4a7c15;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Width in px at scale 1. */
function stencilBase(text: string): number {
  let w = 0;
  for (const ch of text) w += (ch === ' ' ? STENCIL_SPACE : 9 + STENCIL_GAP);
  return Math.max(0, w - STENCIL_GAP);
}

export function measureStencil(text: string, scale = 1): number {
  return stencilBase(text.toUpperCase()) * scale;
}

/**
 * Sprayed-on stencil lettering. Each letter rides a pixel high or low and leans a pixel either way,
 * and about one pixel in twenty is missing where the paint skipped. `x` is the left edge.
 */
export function drawStencil(ctx: FillCtx, text: string, x: number, y: number, color: string, scale = 1, seed = 3): void {
  ctx.fillStyle = color;
  let pen = 0;
  let i = 0;
  for (const ch of text.toUpperCase()) {
    i++;
    if (ch === ' ') {
      pen += STENCIL_SPACE;
      continue;
    }
    const g = STENCIL[ch];
    if (!g) continue;
    const dy = 0;
    const lean = 0;
    for (let r = 0; r < g.length; r++) {
      const row = g[r]!;
      const shear = lean && r < 3 ? 1 : 0;
      for (let c = 0; c < row.length; c++) {
        if (row[c] !== '#') continue;
        if (sHash(seed + 9, i * 131 + r * 17 + c) < 0.006) continue;
        ctx.fillRect(Math.round(x) + (pen + c + shear) * scale, Math.round(y) + (r + dy) * scale, scale, scale);
      }
    }
    pen += 9 + STENCIL_GAP;
  }
}
