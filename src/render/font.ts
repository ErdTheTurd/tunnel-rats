/**
 * Pixel fonts, all drawn from tables below; no font files and no smoothing.
 *
 *  - HUD: caps and digits on a 6x7 grid (M and W run 7), stems 2px, bars 1px. Proportional: each glyph
 *    advances by its own ink plus one, then a short list of pair adjustments closes the worst holes.
 *  - Typewriter: fixed 6px pitch, thin strokes with slab feet, per-letter ink variation (faint, heavy
 *    or knocked a pixel out of line) and ~struck~ words.
 *  - Scrawl: the thin set sheared and wobbled for pencil and ballpoint notes.
 *
 * Rows run top to bottom; bit 6 is the leftmost pixel of the 7px cell.
 */
export const GLYPH_W = 7;
/** Cap height. Comma, semicolon and underscore drop one row below it. */
export const GLYPH_H = 7;
/** Typical advance, for sizing wrap columns. */
export const CHAR_W = 7;
export const LINE_HEIGHT = 10;

const H = (...rows: string[]): number[] => {
  const out = rows.map((r) => parseInt(r.padEnd(GLYPH_W, '.').replace(/#/g, '1').replace(/\./g, '0'), 2));
  while (out.length < GLYPH_H) out.push(0);
  return out;
};

const GLYPHS: Record<string, number[]> = {
  ' ': H(),
  A: H('..##..', '.####.', '##..##', '##..##', '######', '##..##', '##..##'),
  B: H('#####.', '##..##', '##..##', '#####.', '##..##', '##..##', '#####.'),
  C: H('.####.', '##..##', '##....', '##....', '##....', '##..##', '.####.'),
  D: H('####..', '##.##.', '##..##', '##..##', '##..##', '##.##.', '####..'),
  E: H('######', '##....', '##....', '####..', '##....', '##....', '######'),
  F: H('######', '##....', '##....', '####..', '##....', '##....', '##....'),
  G: H('.####.', '##..##', '##....', '##.###', '##..##', '##..##', '.####.'),
  H: H('##..##', '##..##', '##..##', '######', '##..##', '##..##', '##..##'),
  I: H('####', '.##.', '.##.', '.##.', '.##.', '.##.', '####'),
  J: H('..####', '...##.', '...##.', '...##.', '##.##.', '##.##.', '.###..'),
  K: H('##..##', '##.##.', '####..', '###...', '####..', '##.##.', '##..##'),
  L: H('##....', '##....', '##....', '##....', '##....', '##....', '######'),
  M: H('##...##', '###.###', '#######', '##.#.##', '##...##', '##...##', '##...##'),
  N: H('##..##', '###.##', '######', '##.###', '##..##', '##..##', '##..##'),
  O: H('.####.', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'),
  P: H('#####.', '##..##', '##..##', '#####.', '##....', '##....', '##....'),
  Q: H('.####.', '##..##', '##..##', '##..##', '##.###', '##..#.', '.###.#'),
  R: H('#####.', '##..##', '##..##', '#####.', '####..', '##.##.', '##..##'),
  S: H('.#####', '##....', '##....', '.####.', '....##', '....##', '#####.'),
  T: H('######', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..'),
  U: H('##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'),
  V: H('##..##', '##..##', '##..##', '##..##', '##..##', '.####.', '..##..'),
  W: H('##...##', '##...##', '##...##', '##.#.##', '#######', '###.###', '##...##'),
  X: H('##..##', '##..##', '.####.', '..##..', '.####.', '##..##', '##..##'),
  Y: H('##..##', '##..##', '.####.', '..##..', '..##..', '..##..', '..##..'),
  Z: H('######', '....##', '...##.', '..##..', '.##...', '##....', '######'),
  '0': H('.####.', '##..##', '##.###', '######', '###.##', '##..##', '.####.'),
  '1': H('..##.', '.###.', '..##.', '..##.', '..##.', '..##.', '.####'),
  '2': H('.####.', '##..##', '....##', '..###.', '.##...', '##....', '######'),
  '3': H('.####.', '##..##', '....##', '..###.', '....##', '##..##', '.####.'),
  '4': H('...##.', '..###.', '.####.', '##.##.', '######', '...##.', '...##.'),
  '5': H('######', '##....', '#####.', '....##', '....##', '##..##', '.####.'),
  '6': H('.####.', '##....', '#####.', '##..##', '##..##', '##..##', '.####.'),
  '7': H('######', '....##', '...##.', '..##..', '..##..', '.##...', '.##...'),
  '8': H('.####.', '##..##', '##..##', '.####.', '##..##', '##..##', '.####.'),
  '9': H('.####.', '##..##', '##..##', '.#####', '....##', '....##', '.####.'),
  '.': H('.......', '.......', '.......', '.......', '.......', '##', '##'),
  ',': H('.......', '.......', '.......', '.......', '.......', '##', '##', '#.'),
  ':': H('.......', '##', '##', '.......', '.......', '##', '##', '.......'),
  ';': H('.......', '##', '##', '.......', '.......', '##', '##', '#.'),
  '!': H('##', '##', '##', '##', '##', '..', '##'),
  '?': H('.####.', '##..##', '....##', '..###.', '..##..', '......', '..##..'),
  "'": H('##', '##', '#.'),
  '"': H('##.##', '##.##', '#..#.'),
  '-': H('.......', '.......', '.......', '#####', '.......', '.......', '.......'),
  '_': H('.......', '.......', '.......', '.......', '.......', '.......', '.......', '######'),
  '+': H('.......', '..##..', '..##..', '######', '..##..', '..##..'),
  '=': H('.......', '.......', '######', '.......', '######'),
  '/': H('....##', '....##', '...##.', '..##..', '.##...', '##....', '##....'),
  '%': H('##...#', '##..##', '...##.', '..##..', '.##...', '##..##', '#...##'),
  '(': H('..##', '.##.', '##..', '##..', '##..', '.##.', '..##'),
  ')': H('##..', '.##.', '..##', '..##', '..##', '.##.', '##..'),
  '<': H('...##', '..##.', '.##..', '##...', '.##..', '..##.', '...##'),
  '>': H('##...', '.##..', '..##.', '...##', '..##.', '.##..', '##...'),
  '*': H('..##..', '#.##.#', '.####.', '######', '.####.', '#.##.#', '..##..'),
  '&': H('.###..', '##.##.', '.###..', '.##.##', '##.###', '##..#.', '.###.#'),
  '[': H('####', '##..', '##..', '##..', '##..', '##..', '####'),
  ']': H('####', '..##', '..##', '..##', '..##', '..##', '####'),
  '#': H('.##.##', '######', '.##.##', '.##.##', '######', '.##.##', '.##.##'),
};

/** Thin 5x7 set behind the typewriter and handwriting; bit 4 is the leftmost pixel. */
const G = (...rows: string[]): number[] => rows.map((r) => parseInt(r, 2));
const THIN: Record<string, number[]> = {
  B: G('11110', '10001', '10001', '11110', '10001', '10001', '11110'),
  C: G('01110', '10001', '10000', '10000', '10000', '10001', '01110'),
  D: G('11110', '10001', '10001', '10001', '10001', '10001', '11110'),
  E: G('11111', '10000', '10000', '11110', '10000', '10000', '11111'),
  F: G('11111', '10000', '10000', '11110', '10000', '10000', '10000'),
  G: G('01110', '10001', '10000', '10011', '10001', '10001', '01111'),
  K: G('10001', '10010', '10100', '11000', '10100', '10010', '10001'),
  M: G('10001', '11011', '10101', '10101', '10001', '10001', '10001'),
  N: G('10001', '10001', '11001', '10101', '10011', '10001', '10001'),
  O: G('01110', '10001', '10001', '10001', '10001', '10001', '01110'),
  P: G('11110', '10001', '10001', '11110', '10000', '10000', '10000'),
  Q: G('01110', '10001', '10001', '10001', '10101', '10010', '01101'),
  R: G('11110', '10001', '10001', '11110', '10010', '10001', '10001'),
  S: G('01110', '10001', '10000', '01110', '00001', '10001', '01110'),
  W: G('10001', '10001', '10001', '10101', '10101', '11011', '10001'),
  X: G('10001', '10001', '01010', '00100', '01010', '10001', '10001'),
  Z: G('11111', '00001', '00010', '00100', '01000', '10000', '11111'),
  '0': G('01110', '10001', '10011', '10101', '11001', '10001', '01110'),
  '1': G('00100', '01100', '00100', '00100', '00100', '00100', '01110'),
  '2': G('01110', '10001', '00001', '00110', '01000', '10000', '11111'),
  '3': G('01110', '10001', '00001', '00110', '00001', '10001', '01110'),
  '4': G('00010', '00110', '01010', '10010', '11111', '00010', '00010'),
  '5': G('11111', '10000', '11110', '00001', '00001', '10001', '01110'),
  '6': G('00110', '01000', '10000', '11110', '10001', '10001', '01110'),
  '7': G('11111', '00001', '00010', '00100', '01000', '01000', '01000'),
  '8': G('01110', '10001', '10001', '01110', '10001', '10001', '01110'),
  '9': G('01110', '10001', '10001', '01111', '00001', '00010', '01100'),
  ' ': G('00000', '00000', '00000', '00000', '00000', '00000', '00000'),
  '.': G('00000', '00000', '00000', '00000', '00000', '01100', '01100'),
  ',': G('00000', '00000', '00000', '00000', '01100', '00100', '01000'),
  ':': G('00000', '01100', '01100', '00000', '01100', '01100', '00000'),
  ';': G('00000', '01100', '01100', '00000', '01100', '00100', '01000'),
  '!': G('00100', '00100', '00100', '00100', '00100', '00000', '00100'),
  '?': G('01110', '10001', '00001', '00010', '00100', '00000', '00100'),
  "'": G('00100', '00100', '01000', '00000', '00000', '00000', '00000'),
  '"': G('01010', '01010', '00000', '00000', '00000', '00000', '00000'),
  '-': G('00000', '00000', '00000', '11111', '00000', '00000', '00000'),
  '_': G('00000', '00000', '00000', '00000', '00000', '00000', '11111'),
  '+': G('00000', '00100', '00100', '11111', '00100', '00100', '00000'),
  '=': G('00000', '00000', '11111', '00000', '11111', '00000', '00000'),
  '/': G('00001', '00001', '00010', '00100', '01000', '10000', '10000'),
  '%': G('11001', '11010', '00010', '00100', '01000', '01011', '10011'),
  '(': G('00010', '00100', '01000', '01000', '01000', '00100', '00010'),
  ')': G('01000', '00100', '00010', '00010', '00010', '00100', '01000'),
  '<': G('00010', '00100', '01000', '10000', '01000', '00100', '00010'),
  '>': G('01000', '00100', '00010', '00001', '00010', '00100', '01000'),
  '*': G('00000', '10101', '01110', '11111', '01110', '10101', '00000'),
  '&': G('01100', '10010', '10100', '01000', '10101', '10010', '01101'),
  '[': G('01110', '01000', '01000', '01000', '01000', '01000', '01110'),
  ']': G('01110', '00010', '00010', '00010', '00010', '00010', '01110'),
  '#': G('01010', '01010', '11111', '01010', '11111', '01010', '01010'),
  A: G('00100', '01010', '01010', '10001', '11111', '10001', '11011'),
  H: G('11011', '01010', '01010', '01110', '01010', '01010', '11011'),
  I: G('11111', '00100', '00100', '00100', '00100', '00100', '11111'),
  J: G('01111', '00010', '00010', '00010', '00010', '10010', '01100'),
  L: G('11000', '01000', '01000', '01000', '01000', '01001', '11111'),
  T: G('11111', '10101', '00100', '00100', '00100', '00100', '01110'),
  U: G('11011', '01010', '01010', '01010', '01010', '01010', '01110'),
  V: G('11011', '01010', '01010', '01010', '01010', '00100', '00100'),
  Y: G('11011', '01010', '01010', '00100', '00100', '00100', '01110'),
};

export function glyphOf(ch: string): number[] | undefined {
  return GLYPHS[ch.toUpperCase()];
}

export function hasGlyph(ch: string): boolean {
  return GLYPHS[ch.toUpperCase()] !== undefined;
}

type FillCtx = Pick<CanvasRenderingContext2D, 'fillRect' | 'fillStyle'>;
type InkCtx = FillCtx & Partial<Pick<CanvasRenderingContext2D, 'globalAlpha'>>;

const SPACE_ADVANCE = 4;

/** Extra room after glyphs that read cramped at the default gap (px at scale 1). */
const AFTER: Record<string, number> = { I: 1, J: 0, '1': 1, '7': 0, M: 0, W: 0 };

/**
 * Pairs whose shapes leave a hole (diagonal against a flat or open side) are pulled together; a few
 * heavy neighbours are pushed apart. Values are px at scale 1.
 */
const KERN: Record<string, number> = {
  TA: -1, AT: -1, LT: -2, LY: -2, LV: -1, LW: -1, AV: -1, VA: -1, AY: -1, YA: -1, AW: -1, WA: -1,
  FA: -1, PA: -1, TO: -1, TC: -1, YO: -1, VO: -1, RT: -1, RY: -1, LO: 0,
  'T.': -1, 'Y.': -1, 'V.': -1, 'W.': -1, 'F.': -1, 'P.': -1, 'A.': -1, 'L.': 0,
  'T,': -1, 'Y,': -1, 'V,': -1, 'W,': -1, "L'": -2, '7.': -1, '7,': -1, 'A\'': 0,
};

interface Metric {
  /** Columns trimmed from the left of the cell. */
  lb: number;
  /** Advance in px to the next glyph origin (before kerning). */
  adv: number;
  /** Ink width in px. */
  ink: number;
}

const METRICS = new Map<string, Metric>();
function metric(ch: string): Metric {
  let m = METRICS.get(ch);
  if (m) return m;
  const g = GLYPHS[ch];
  if (ch === ' ' || !g) m = { lb: 0, adv: SPACE_ADVANCE, ink: 0 };
  else {
    let lo = GLYPH_W;
    let hi = -1;
    for (const bits of g) {
      for (let c = 0; c < GLYPH_W; c++) {
        if (bits & (1 << (GLYPH_W - 1 - c))) {
          lo = Math.min(lo, c);
          hi = Math.max(hi, c);
        }
      }
    }
    const ink = hi - lo + 1;
    m = { lb: lo, adv: ink + 1 + (AFTER[ch] ?? 0), ink };
  }
  METRICS.set(ch, m);
  return m;
}

/** Pen x (px at scale 1) of each character, plus the total advance. */
export function glyphPositions(text: string): { xs: number[]; end: number; chars: string[] } {
  const chars = [...text.toUpperCase()];
  const xs: number[] = [];
  let x = 0;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    if (i > 0) x += KERN[chars[i - 1]! + ch] ?? 0;
    xs.push(x - metric(ch).lb);
    x += metric(ch).adv;
  }
  return { xs, end: x, chars };
}

function blitBits(ctx: FillCtx, g: number[], w: number, x: number, y: number, scale: number): void {
  for (let row = 0; row < g.length; row++) {
    const bits = g[row]!;
    let col = 0;
    while (col < w) {
      if (!(bits & (1 << (w - 1 - col)))) {
        col++;
        continue;
      }
      let run = 1;
      while (col + run < w && bits & (1 << (w - 1 - col - run))) run++;
      ctx.fillRect(x + col * scale, y + row * scale, run * scale, scale);
      col += run;
    }
  }
}

function drawRun(ctx: FillCtx, text: string, x0: number, y0: number, scale: number, tracking: number): void {
  const unknown = GLYPHS['?']!;
  const { xs, chars } = glyphPositions(text);
  for (let i = 0; i < chars.length; i++) {
    const g = GLYPHS[chars[i]!] ?? unknown;
    blitBits(ctx, g, GLYPH_W, x0 + (xs[i]! + i * tracking) * scale, y0, scale);
  }
}

/** Draw text at integer pixel positions. `shadow` adds one hard 1px (font px) drop shadow for legibility. */
export function drawText(
  ctx: FillCtx,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
  shadow: string | null = null,
  tracking = 0,
): void {
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  if (shadow) {
    ctx.fillStyle = shadow;
    drawRun(ctx, text, x0 + scale, y0 + scale, scale, tracking);
  }
  ctx.fillStyle = color;
  drawRun(ctx, text, x0, y0, scale, tracking);
}

/** Text over a busy picture: the same single hard shadow, never an outline or glow. */
export function drawTextOutlined(
  ctx: FillCtx,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
  shadow = '#120a07',
  tracking = 0,
): void {
  drawText(ctx, text, x, y, color, scale, shadow, tracking);
}

/** Width of the ink, without the trailing gap. */
export function textWidth(text: string, scale = 1, tracking = 0): number {
  const n = [...text].length;
  if (n === 0) return 0;
  const { xs, chars } = glyphPositions(text);
  const last = chars[n - 1]!;
  const m = metric(last);
  return (xs[n - 1]! + m.lb + m.ink + (n - 1) * tracking) * scale;
}

export function drawTextCentered(
  ctx: FillCtx,
  text: string,
  cx: number,
  y: number,
  color: string,
  scale = 1,
  shadow: string | null = null,
  tracking = 0,
): void {
  drawText(ctx, text, cx - Math.floor(textWidth(text, scale, tracking) / 2), y, color, scale, shadow, tracking);
}

export function glyphAscii(ch: string): string {
  const g = glyphOf(ch);
  if (!g) return '';
  return g
    .map((bits) => {
      let line = '';
      for (let col = 0; col < GLYPH_W; col++) {
        line += bits & (1 << (GLYPH_W - 1 - col)) ? '#' : '.';
      }
      return line;
    })
    .join('\n');
}

/** Greedy word wrap on glyph columns. */
export function wrapText(text: string, maxChars: number): string[] {
  const words = text.toUpperCase().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > maxChars) {
      lines.push(cur);
      cur = w;
    } else {
      cur = cur ? cur + ' ' + w : w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function hash2(a: number, b: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const TYPE_PITCH = 6;

/** Typewriter text without its `~` strike markers. */
export function typedPlain(text: string): string {
  return text.replace(/~/g, '');
}

export function typedWidth(text: string, scale = 1): number {
  return typedPlain(text).length * TYPE_PITCH * scale;
}

/**
 * Typewriter line. Pitch is fixed. Each letter gets its own strike: most are full ink, some faint, some
 * doubled, a few knocked a pixel off the line. `~WORD~` is struck through (typed over, then x'd out).
 * Deterministic in `seed` and the character index, so a page always prints the same.
 */
export function drawTyped(ctx: InkCtx, text: string, x: number, y: number, color: string, seed = 1, scale = 1): void {
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  const base = ctx.globalAlpha ?? 1;
  ctx.fillStyle = color;
  let col = 0;
  let strike = false;
  let runStart = -1;
  const rules: [number, number][] = [];
  for (const ch of text.toUpperCase()) {
    if (ch === '~') {
      if (strike) rules.push([runStart, col]);
      else runStart = col;
      strike = !strike;
      continue;
    }
    const g = THIN[ch];
    if (g && ch !== ' ') {
      const h = hash2(seed, col);
      const h2 = hash2(seed + 77, col);
      let a = 0.86 + h2 * 0.14;
      let dx = 0;
      let dy = 0;
      if (h < 0.05) a = 0.58;
      else if (h > 0.93) a = 1;
      if (h2 < 0.03) dy = scale;
      else if (h2 > 0.985) dy = -scale;
      if (hash2(seed + 5, col) < 0.025) dx = scale;
      const px = x0 + col * TYPE_PITCH * scale + dx;
      const py = y0 + dy;
      ctx.globalAlpha = base * a;
      blitBits(ctx, g, 5, px, py, scale);
      if (h > 0.92) {
        ctx.globalAlpha = base * 0.45;
        blitBits(ctx, g, 5, px + scale, py, scale);
      }
    }
    col++;
  }
  ctx.globalAlpha = base;
  for (const [a, b] of rules) {
    for (let c = a * TYPE_PITCH; c < b * TYPE_PITCH - 1; c++) {
      if (hash2(seed + 9, c) < 0.08) continue;
      ctx.fillRect(x0 + c * scale, y0 + 3 * scale + (c % 11 === 7 ? scale : 0), scale, scale);
    }
  }
}

/** Handwriting width at scale 1 is irregular; this is the pen run the layout should assume. */
export function scrawlWidth(text: string, scale = 1): number {
  let w = 0;
  for (const ch of text) w += ch === ' ' ? 4 : 6;
  return w * scale;
}

/**
 * Pencil or ballpoint caps: the thin set leaned over, with a wandering baseline, uneven spacing and
 * pressure that comes and goes.
 */
export function drawScrawl(ctx: InkCtx, text: string, x: number, y: number, color: string, seed = 1, scale = 1): void {
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  const base = ctx.globalAlpha ?? 1;
  ctx.fillStyle = color;
  let pen = 0;
  let i = 0;
  for (const ch of text.toUpperCase()) {
    i++;
    if (ch === ' ') {
      pen += 4 + Math.floor(hash2(seed, i) * 2);
      continue;
    }
    const g = THIN[ch];
    if (!g) {
      pen += 6;
      continue;
    }
    const wob = Math.round(Math.sin(i * 0.55 + seed) * 0.9 + (hash2(seed + 3, i) - 0.5) * 1.4);
    const lean = hash2(seed + 11, i) < 0.25 ? 2 : 1;
    ctx.globalAlpha = base * (0.72 + hash2(seed + 21, i) * 0.28);
    for (let r = 0; r < g.length; r++) {
      const shear = r < 2 ? lean : r < 4 ? 1 : 0;
      const bits = g[r]!;
      for (let c = 0; c < 5; c++) {
        if (bits & (1 << (4 - c))) ctx.fillRect(x0 + (pen + c + shear) * scale, y0 + (r + wob) * scale, scale, scale);
      }
    }
    pen += 5 + Math.floor(hash2(seed + 31, i) * 3);
  }
  ctx.globalAlpha = base;
}

/** Render a label to a data URL (used for touch buttons so they share the game font). */
export function textToDataUrl(text: string, color: string, scale = 2, shadow: string | null = '#000000'): string {
  const w = textWidth(text, scale) + (shadow ? scale : 0);
  const h = GLYPH_H * scale + (shadow ? scale : 0);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  drawText(ctx, text, 0, 0, color, scale, shadow);
  return c.toDataURL('image/png');
}
