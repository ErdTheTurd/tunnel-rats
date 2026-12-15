import { drawScrawl, drawTyped, wrapText } from './font';

type G = CanvasRenderingContext2D;

/** Characters per column the documents are laid out on (typewriter pitch). */
export const DOC_COL = 6;

export const TYPE_INK = '#2b241c';
export const HAND_INK = '#3d4a66';
export const PENCIL_INK = '#3a3128';
export const STAMP_RED = '#8a2a1c';

/** A line that starts with this is handwritten; everything else is typed. */
export const HAND = '@';
/** Inside a handwritten line, a leading `!` means ballpoint, otherwise pencil. */
export const BALLPOINT = '!';

export function isHand(line: string): boolean {
  return line.startsWith(HAND);
}

/** How many wrapped rows the lines take. */
export function countRows(lines: string[], maxChars: number): number {
  return lines.reduce((n, l) => n + (l === '' ? 1 : wrapText(l.replace(/^@!?/, ''), maxChars).length), 0);
}

/**
 * Prints document lines top-down from `y`, stopping above `limitY`. Typed lines use the typewriter
 * (with `~struck~` words); `@` lines are handwriting. Returns the next free y.
 */
export function drawDocLines(g: G, lines: string[], x: number, y: number, limitY: number, maxChars: number, seed: number, lead = 10): number {
  let row = 0;
  for (const raw of lines) {
    const hand = isHand(raw);
    const ball = raw.startsWith(HAND + BALLPOINT);
    const body = raw.replace(/^@!?/, '');
    for (const line of raw === '' ? [''] : wrapText(body, maxChars)) {
      if (y > limitY) return y;
      if (line !== '') {
        if (hand) drawScrawl(g, line, x, y, ball ? HAND_INK : PENCIL_INK, seed + row * 3, 1);
        else drawTyped(g, line, x, y, TYPE_INK, seed + row * 7, 1);
      }
      y += lead;
      row++;
    }
  }
  return y;
}
