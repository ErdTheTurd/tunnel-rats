/**
 * Display face for titles and captions: 11px tall caps and digits with 2px stems, square-shouldered,
 * with stencil breaks cut into the round letters (O, Q, D, 0). Glyphs are variable width; rows are
 * written top to bottom, '#' is ink.
 */
export const DISPLAY_H = 11;
export const DISPLAY_CAP = 11;
const SPACE_W = 5;

const D = (s: string): string[] => s.trim().split('\n').map((r) => r.trim());

const RAW: Record<string, string> = {
  A: `
..###..
.#####.
##...##
##...##
##...##
#######
#######
##...##
##...##
##...##
##...##`,
  B: `
#####..
##..###
##...##
##...##
##..###
#####..
##..###
##...##
##...##
##..###
#####..`,
  C: `
.#####.
###.###
##...##
##.....
##.....
##.....
##.....
##.....
##...##
###.###
.#####.`,
  D: `
#####..
##..###
##...##
##...##
##...##
##...##
##...##
##...##
##...##
##..###
#####..`,
  E: `
#######
#######
##.....
##.....
##.....
#####..
#####..
##.....
##.....
#######
#######`,
  F: `
#######
#######
##.....
##.....
##.....
#####..
#####..
##.....
##.....
##.....
##.....`,
  G: `
.#####.
###.###
##...##
##.....
##.....
##.####
##.####
##...##
##...##
###.###
.#####.`,
  H: `
##...##
##...##
##...##
##...##
##...##
#######
#######
##...##
##...##
##...##
##...##`,
  I: `
####
.##.
.##.
.##.
.##.
.##.
.##.
.##.
.##.
.##.
####`,
  J: `
....###
....###
.....##
.....##
.....##
.....##
.....##
##...##
##...##
###.###
.#####.`,
  K: `
##...##
##..##.
##.##..
####...
###....
###....
####...
##.##..
##..##.
##...##
##...##`,
  L: `
##.....
##.....
##.....
##.....
##.....
##.....
##.....
##.....
##.....
#######
#######`,
  M: `
##...##
###.###
#######
#######
##.#.##
##...##
##...##
##...##
##...##
##...##
##...##`,
  N: `
##...##
###..##
###..##
####.##
####.##
##.####
##.####
##..###
##..###
##...##
##...##`,
  O: `
.#####.
###.###
##...##
##...##
##...##
##...##
##...##
##...##
##...##
###.###
.#####.`,
  P: `
#####..
##..###
##...##
##...##
##..###
#####..
##.....
##.....
##.....
##.....
##.....`,
  Q: `
.#####.
###.###
##...##
##...##
##...##
##...##
##...##
##.#.##
##..###
###.###
.######`,
  R: `
#####..
##..###
##...##
##...##
##..###
#####..
##.##..
##..##.
##...##
##...##
##...##`,
  S: `
.######
###..##
##.....
###....
.#####.
..#####
....###
.....##
##...##
###..##
######.`,
  T: `
#######
#######
..###..
..###..
..###..
..###..
..###..
..###..
..###..
..###..
..###..`,
  U: `
##...##
##...##
##...##
##...##
##...##
##...##
##...##
##...##
##...##
###.###
.#####.`,
  V: `
##...##
##...##
##...##
##...##
##...##
##...##
.##.##.
.##.##.
..###..
..###..
...#...`,
  W: `
##...##
##...##
##...##
##...##
##...##
##.#.##
##.#.##
##.#.##
#######
#######
.##.##.`,
  X: `
##...##
###.###
.#####.
..###..
..###..
..###..
..###..
..###..
.#####.
###.###
##...##`,
  Y: `
##...##
###.###
.#####.
..###..
..###..
..###..
..###..
..###..
..###..
..###..
..###..`,
  Z: `
#######
#######
....###
...###.
..###..
..###..
.###...
###....
##.....
#######
#######`,
  '0': `
.#####.
###.###
##...##
##..###
##..###
##.#.##
###..##
###..##
##...##
###.###
.#####.`,
  '1': `
..##.
.###.
####.
..##.
..##.
..##.
..##.
..##.
..##.
..##.
#####`,
  '2': `
.#####.
###.###
##...##
.....##
....###
...###.
..###..
.###...
###....
#######
#######`,
  '3': `
.#####.
###.###
.....##
.....##
..####.
..####.
.....##
.....##
##...##
###.###
.#####.`,
  '4': `
.....##
....###
...####
..##.##
.##..##
##...##
#######
#######
.....##
.....##
.....##`,
  '5': `
#######
#######
##.....
##.....
######.
#######
.....##
.....##
##...##
###.###
.#####.`,
  '6': `
.#####.
###.###
##.....
##.....
######.
#######
##...##
##...##
##...##
###.###
.#####.`,
  '7': `
#######
#######
.....##
....###
....##.
...###.
...##..
..###..
..##...
..##...
..##...`,
  '8': `
.#####.
###.###
##...##
###.###
.#####.
###.###
##...##
##...##
##...##
###.###
.#####.`,
  '9': `
.#####.
###.###
##...##
##...##
###.###
.######
.....##
.....##
.....##
###.###
.#####.`,
  '.': `
..
..
..
..
..
..
..
..
..
##
##`,
  ',': `
..
..
..
..
..
..
..
##
##
##
#.`,
  ':': `
..
..
..
..
##
##
..
..
..
##
##`,
  '!': `
##
##
##
##
##
##
##
..
..
##
##`,
  '?': `
.#####.
###.###
##...##
.....##
....###
...###.
...##..
...##..
.......
...##..
...##..`,
  "'": `
##
##
##
#.
..
..
..
..
..
..
..`,
  '-': `
.....
.....
.....
.....
.....
#####
#####
.....
.....
.....
.....`,
  '/': `
....##
....##
...##.
...##.
..##..
..##..
.##...
.##...
##....
##....
##....`,
};

const GLYPHS = new Map<string, string[]>();
for (const [k, v] of Object.entries(RAW)) GLYPHS.set(k, D(v));
// stencil breaks: a 1px slit through each side of the round letters, at mid height
for (const ch of ['O', 'Q', '0', 'D']) {
  const g = GLYPHS.get(ch)!;
  const r = 5;
  const row = g[r]!.split('');
  row[0] = '.';
  row[row.length - 1] = '.';
  g[r] = row.join('');
}
// the crossbar of the A floats free of its legs
GLYPHS.get('A')![5] = '#.###.#';

export function hasDisplayGlyph(ch: string): boolean {
  return ch === ' ' || GLYPHS.has(ch.toUpperCase());
}

export function displayGlyph(ch: string): string[] | undefined {
  return GLYPHS.get(ch.toUpperCase());
}

type FillCtx = Pick<CanvasRenderingContext2D, 'fillRect' | 'fillStyle'>;

export interface DisplayOpts {
  scale?: number;
  color?: string;
  /** Offset drop shadow colour, or null/undefined for none. */
  shadow?: string | null;
  align?: 'left' | 'center' | 'right';
  /** Extra px between glyphs at scale 1 (default 2). */
  tracking?: number;
  /** Shadow offset in font px (default 1). */
  shadowOffset?: number;
}

export interface DisplayCell {
  ch: string;
  /** Left edge at scale 1. */
  x: number;
  w: number;
}

export function displayLayout(text: string, tracking = 2): { cells: DisplayCell[]; width: number } {
  const cells: DisplayCell[] = [];
  let x = 0;
  for (const ch of [...text.toUpperCase()]) {
    const g = GLYPHS.get(ch);
    const w = ch === ' ' ? SPACE_W : (g ?? GLYPHS.get('?')!)[0]!.length;
    cells.push({ ch, x, w });
    x += w + tracking;
  }
  return { cells, width: Math.max(0, x - tracking) };
}

/** Ink width in buffer px. */
export function measureDisplay(text: string, scale = 1, tracking = 2): number {
  return displayLayout(text, tracking).width * scale;
}

/**
 * One glyph with its top-left at (x, y) and a possibly fractional scale; edges are rounded so
 * a scaling glyph never shows seams. Returns nothing.
 */
export function drawDisplayGlyph(ctx: FillCtx, ch: string, x: number, y: number, scale: number): void {
  const g = GLYPHS.get(ch.toUpperCase()) ?? (ch === ' ' ? undefined : GLYPHS.get('?'));
  if (!g) return;
  for (let r = 0; r < g.length; r++) {
    const row = g[r]!;
    let c = 0;
    while (c < row.length) {
      if (row[c] !== '#') {
        c++;
        continue;
      }
      let e = c + 1;
      while (e < row.length && row[e] === '#') e++;
      const x0 = Math.round(x + c * scale);
      const y0 = Math.round(y + r * scale);
      ctx.fillRect(x0, y0, Math.max(1, Math.round(x + e * scale) - x0), Math.max(1, Math.round(y + (r + 1) * scale) - y0));
      c = e;
    }
  }
}

/** Draw a line of display type. Returns the ink width. */
export function drawDisplay(ctx: FillCtx, text: string, x: number, y: number, opts: DisplayOpts = {}): number {
  const scale = opts.scale ?? 1;
  const tracking = opts.tracking ?? 2;
  const { cells, width } = displayLayout(text, tracking);
  const wpx = width * scale;
  const align = opts.align ?? 'left';
  const x0 = Math.round(align === 'center' ? x - wpx / 2 : align === 'right' ? x - wpx : x);
  const y0 = Math.round(y);
  if (opts.shadow) {
    const o = Math.max(1, Math.round((opts.shadowOffset ?? 1) * scale));
    ctx.fillStyle = opts.shadow;
    for (const c of cells) drawDisplayGlyph(ctx, c.ch, x0 + c.x * scale + o, y0 + o, scale);
  }
  ctx.fillStyle = opts.color ?? '#e6d8b8';
  for (const c of cells) drawDisplayGlyph(ctx, c.ch, x0 + c.x * scale, y0, scale);
  return wpx;
}
