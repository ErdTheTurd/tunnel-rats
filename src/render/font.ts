/**
 * Hand-designed 5x7 pixel font (caps only). Every glyph uses 1px strokes,
 * sits on the same baseline and advances a fixed 6px, so spacing is even.
 * Rows run top to bottom; bit 4 is the leftmost pixel.
 */
export const GLYPH_W = 5;
export const GLYPH_H = 7;
export const GLYPH_ADVANCE = 6;
export const LINE_HEIGHT = 10;

const G = (...rows: string[]): number[] => rows.map((r) => parseInt(r, 2));

const GLYPHS: Record<string, number[]> = {
  A: G('01110', '10001', '10001', '11111', '10001', '10001', '10001'),
  B: G('11110', '10001', '10001', '11110', '10001', '10001', '11110'),
  C: G('01110', '10001', '10000', '10000', '10000', '10001', '01110'),
  D: G('11110', '10001', '10001', '10001', '10001', '10001', '11110'),
  E: G('11111', '10000', '10000', '11110', '10000', '10000', '11111'),
  F: G('11111', '10000', '10000', '11110', '10000', '10000', '10000'),
  G: G('01110', '10001', '10000', '10011', '10001', '10001', '01111'),
  H: G('10001', '10001', '10001', '11111', '10001', '10001', '10001'),
  I: G('01110', '00100', '00100', '00100', '00100', '00100', '01110'),
  J: G('00111', '00010', '00010', '00010', '00010', '10010', '01100'),
  K: G('10001', '10010', '10100', '11000', '10100', '10010', '10001'),
  L: G('10000', '10000', '10000', '10000', '10000', '10000', '11111'),
  M: G('10001', '11011', '10101', '10101', '10001', '10001', '10001'),
  N: G('10001', '10001', '11001', '10101', '10011', '10001', '10001'),
  O: G('01110', '10001', '10001', '10001', '10001', '10001', '01110'),
  P: G('11110', '10001', '10001', '11110', '10000', '10000', '10000'),
  Q: G('01110', '10001', '10001', '10001', '10101', '10010', '01101'),
  R: G('11110', '10001', '10001', '11110', '10010', '10001', '10001'),
  S: G('01110', '10001', '10000', '01110', '00001', '10001', '01110'),
  T: G('11111', '00100', '00100', '00100', '00100', '00100', '00100'),
  U: G('10001', '10001', '10001', '10001', '10001', '10001', '01110'),
  V: G('10001', '10001', '10001', '10001', '10001', '01010', '00100'),
  W: G('10001', '10001', '10001', '10101', '10101', '11011', '10001'),
  X: G('10001', '10001', '01010', '00100', '01010', '10001', '10001'),
  Y: G('10001', '10001', '01010', '00100', '00100', '00100', '00100'),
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
};

export function glyphOf(ch: string): number[] | undefined {
  return GLYPHS[ch.toUpperCase()];
}

export function hasGlyph(ch: string): boolean {
  return GLYPHS[ch.toUpperCase()] !== undefined;
}

type FillCtx = Pick<CanvasRenderingContext2D, 'fillRect' | 'fillStyle'>;

/** Glyphs whose ink is much narrower than the cell get a tight advance instead of a full 6px. */
const NARROW = new Set(['.', ',', ':', ';', '!', "'", '"', '(', ')', '[', ']', '/']);
const SPACE_ADVANCE = 4;

/**
 * Pairs whose shapes leave a large hole between them (diagonal against a flat or open side)
 * are pulled together. Values are px at scale 1.
 */
const KERN: Record<string, number> = {
  TA: -1, AT: -1, LT: -2, LY: -2, LV: -1, LW: -1, AV: -1, VA: -1, AY: -1, YA: -1, AW: -1, WA: -1,
  FA: -1, PA: -1, TY: 0, 'T.': -1, 'Y.': -1, 'V.': -1, 'W.': -1, 'F.': -1, 'P.': -1,
  'T,': -1, 'Y,': -1, 'V,': -1, 'W,': -1, 'L\'': -1, '7.': -1, '7,': -1, '1.': 0,
};

interface Metric {
  /** Columns trimmed from the left of the 5px cell. */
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
  if (ch === ' ') m = { lb: 0, adv: SPACE_ADVANCE, ink: 0 };
  else if (!g || !NARROW.has(ch)) m = { lb: 0, adv: GLYPH_ADVANCE, ink: GLYPH_W };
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
    m = { lb: lo, adv: hi - lo + 1 + 1 + (hi - lo + 1 >= 3 ? 0 : 1), ink: hi - lo + 1 };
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

function blitGlyph(ctx: FillCtx, g: number[], x: number, y: number, scale: number): void {
  for (let row = 0; row < GLYPH_H; row++) {
    const bits = g[row]!;
    let col = 0;
    while (col < GLYPH_W) {
      if (!(bits & (1 << (GLYPH_W - 1 - col)))) {
        col++;
        continue;
      }
      let run = 1;
      while (col + run < GLYPH_W && bits & (1 << (GLYPH_W - 1 - col - run))) run++;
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
    blitGlyph(ctx, g, x0 + (xs[i]! + i * tracking) * scale, y0, scale);
  }
}

/** Draw text at integer pixel positions. `shadow` adds a hard drop shadow (1 font px) for legibility. */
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

/** Text with a 1 font px outline on all sides plus a soft drop (outline colour), for text over busy pictures. */
export function drawTextOutlined(
  ctx: FillCtx,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
  outline = '#120a07',
  tracking = 0,
): void {
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  ctx.fillStyle = outline;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 2], [1, 2]] as const) {
    drawRun(ctx, text, x0 + dx * scale, y0 + dy * scale, scale, tracking);
  }
  ctx.fillStyle = color;
  drawRun(ctx, text, x0, y0, scale, tracking);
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
