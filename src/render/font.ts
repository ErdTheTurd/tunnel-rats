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
  G: G('01110', '10001', '10000', '10111', '10001', '10001', '01111'),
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
  R: G('11110', '10001', '10001', '11110', '10100', '10010', '10001'),
  S: G('01111', '10000', '10000', '01110', '00001', '00001', '11110'),
  T: G('11111', '00100', '00100', '00100', '00100', '00100', '00100'),
  U: G('10001', '10001', '10001', '10001', '10001', '10001', '01110'),
  V: G('10001', '10001', '10001', '10001', '10001', '01010', '00100'),
  W: G('10001', '10001', '10001', '10101', '10101', '11011', '10001'),
  X: G('10001', '10001', '01010', '00100', '01010', '10001', '10001'),
  Y: G('10001', '10001', '01010', '00100', '00100', '00100', '00100'),
  Z: G('11111', '00001', '00010', '00100', '01000', '10000', '11111'),
  '0': G('01110', '10001', '10011', '10101', '11001', '10001', '01110'),
  '1': G('00100', '01100', '00100', '00100', '00100', '00100', '01110'),
  '2': G('01110', '10001', '00001', '00010', '00100', '01000', '11111'),
  '3': G('11110', '00001', '00001', '01110', '00001', '00001', '11110'),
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
};

export function glyphOf(ch: string): number[] | undefined {
  return GLYPHS[ch.toUpperCase()];
}

export function hasGlyph(ch: string): boolean {
  return GLYPHS[ch.toUpperCase()] !== undefined;
}

type FillCtx = Pick<CanvasRenderingContext2D, 'fillRect' | 'fillStyle'>;

function blitGlyph(ctx: FillCtx, g: number[], x: number, y: number, scale: number): void {
  for (let row = 0; row < GLYPH_H; row++) {
    const bits = g[row]!;
    for (let col = 0; col < GLYPH_W; col++) {
      if (bits & (1 << (GLYPH_W - 1 - col))) {
        ctx.fillRect(x + col * scale, y + row * scale, scale, scale);
      }
    }
  }
}

/** Draw text at integer pixel positions. `shadow` adds a hard 1px drop shadow for legibility. */
export function drawText(
  ctx: FillCtx,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
  shadow: string | null = null,
): void {
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  const unknown = GLYPHS['?']!;
  const chars = [...text.toUpperCase()];
  if (shadow) {
    ctx.fillStyle = shadow;
    let sx = x0;
    for (const ch of chars) {
      blitGlyph(ctx, GLYPHS[ch] ?? unknown, sx + scale, y0 + scale, scale);
      sx += GLYPH_ADVANCE * scale;
    }
  }
  ctx.fillStyle = color;
  let cx = x0;
  for (const ch of chars) {
    blitGlyph(ctx, GLYPHS[ch] ?? unknown, cx, y0, scale);
    cx += GLYPH_ADVANCE * scale;
  }
}

/** Width of the ink, without the trailing gap. */
export function textWidth(text: string, scale = 1): number {
  const n = [...text].length;
  return n === 0 ? 0 : (n * GLYPH_ADVANCE - (GLYPH_ADVANCE - GLYPH_W)) * scale;
}

export function drawTextCentered(
  ctx: FillCtx,
  text: string,
  cx: number,
  y: number,
  color: string,
  scale = 1,
  shadow: string | null = null,
): void {
  drawText(ctx, text, cx - Math.floor(textWidth(text, scale) / 2), y, color, scale, shadow);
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
