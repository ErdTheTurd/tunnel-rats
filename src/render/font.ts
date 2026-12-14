/**
 * Hand pixel font — 5×5 cells (bit 4 = leftmost).
 * Advance is 6px per glyph at scale 1.
 */
export const GLYPH_W = 5;
export const GLYPH_H = 5;
export const GLYPH_ADVANCE = 6;

/**
 * Rows top→bottom. Bits: 0b10000 left … 0b00001 right.
 */
const GLYPHS: Record<string, number[]> = {
  A: [0b01110, 0b10001, 0b11111, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b11110, 0b10001, 0b11110],
  C: [0b01111, 0b10000, 0b10000, 0b10000, 0b01111],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b11110, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b11110, 0b10000, 0b10000],
  G: [0b01111, 0b10000, 0b10011, 0b10001, 0b01111],
  H: [0b10001, 0b10001, 0b11111, 0b10001, 0b10001],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b11111],
  J: [0b00111, 0b00001, 0b00001, 0b10001, 0b01110],
  K: [0b10001, 0b10010, 0b11100, 0b10010, 0b10001],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  // M: peak / double thick top — no descending diagonal
  M: [0b10001, 0b11011, 0b10101, 0b10001, 0b10001],
  // N: stems + thin diagonal TL→BR (not a filled cross)
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b11110, 0b10000, 0b10000],
  Q: [0b01110, 0b10001, 0b10001, 0b01110, 0b00001],
  R: [0b11110, 0b10001, 0b11110, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b01110, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  V: [0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  // W: outer stems + inner peaks at bottom
  W: [0b10001, 0b10001, 0b10101, 0b11011, 0b10001],
  // X: only the diagonals (no full side stems)
  X: [0b10001, 0b01010, 0b00100, 0b01010, 0b10001],
  Y: [0b10001, 0b01010, 0b00100, 0b00100, 0b00100],
  Z: [0b11111, 0b00010, 0b00100, 0b01000, 0b11111],
  // 0 keeps an inner slash so ≠ O
  '0': [0b01110, 0b10001, 0b10101, 0b10001, 0b01110],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b01110],
  '2': [0b11110, 0b00001, 0b01110, 0b10000, 0b11111],
  '3': [0b11110, 0b00001, 0b01110, 0b00001, 0b11110],
  '4': [0b10001, 0b10001, 0b11111, 0b00001, 0b00001],
  '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b11110],
  '6': [0b01111, 0b10000, 0b11110, 0b10001, 0b01110],
  '7': [0b11111, 0b00001, 0b00010, 0b00100, 0b00100],
  '8': [0b01110, 0b10001, 0b01110, 0b10001, 0b01110],
  '9': [0b01110, 0b10001, 0b01111, 0b00001, 0b11110],
  ' ': [0b00000, 0b00000, 0b00000, 0b00000, 0b00000],
  '.': [0b00000, 0b00000, 0b00000, 0b00000, 0b00100],
  ',': [0b00000, 0b00000, 0b00000, 0b00100, 0b01000],
  '-': [0b00000, 0b00000, 0b11111, 0b00000, 0b00000],
  ':': [0b00000, 0b00100, 0b00000, 0b00100, 0b00000],
  '!': [0b00100, 0b00100, 0b00100, 0b00000, 0b00100],
  '?': [0b01110, 0b10001, 0b00110, 0b00000, 0b00100],
  "'": [0b00100, 0b00100, 0b00000, 0b00000, 0b00000],
  '/': [0b00001, 0b00010, 0b00100, 0b01000, 0b10000],
  '(': [0b00010, 0b00100, 0b00100, 0b00100, 0b00010],
  ')': [0b01000, 0b00100, 0b00100, 0b00100, 0b01000],
};

export function glyphOf(ch: string): number[] | undefined {
  return GLYPHS[ch.toUpperCase()];
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
): void {
  ctx.fillStyle = color;
  let cx = x;
  const up = text.toUpperCase();
  for (const ch of up) {
    const g = GLYPHS[ch] ?? GLYPHS['?']!;
    for (let row = 0; row < GLYPH_H; row++) {
      const bits = g[row]!;
      for (let col = 0; col < GLYPH_W; col++) {
        if (bits & (1 << (GLYPH_W - 1 - col))) {
          ctx.fillRect(cx + col * scale, y + row * scale, scale, scale);
        }
      }
    }
    cx += GLYPH_ADVANCE * scale;
  }
}

export function textWidth(text: string, scale = 1): number {
  return text.length * GLYPH_ADVANCE * scale;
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
