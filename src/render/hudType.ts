import { DISPLAY_H, drawDisplay, measureDisplay } from './display';
import { PAL } from './palette';

type G = CanvasRenderingContext2D;

/** Largest scale (<= want) at which the title fits the buffer with a margin. */
export function fitTitle(w: number, text: string, want: number): number {
  let sc = want;
  while (sc > 1 && measureDisplay(text, sc) > w - 16) sc--;
  return sc;
}

/** Height a display title occupies, including its shadow. */
export function titleHeight(scale: number): number {
  return DISPLAY_H * scale + scale;
}

/**
 * Big centred heading in the display face: offset shadow, and a short rule either side of the ink
 * so the title reads as a stamped plate. Returns the y just under the title.
 */
export function drawTitle(g: G, text: string, cx: number, y: number, color: string, scale: number, rule = '#8a4627'): number {
  const w = measureDisplay(text, scale);
  drawDisplay(g, text, cx, y, { scale, color, shadow: PAL.textShadow, align: 'center' });
  const ry = y + DISPLAY_H * scale + scale + 3;
  const half = Math.max(8, Math.floor(w / 2));
  g.fillStyle = rule;
  g.fillRect(Math.round(cx - half), ry, half * 2, 1);
  g.fillStyle = PAL.textShadow;
  g.fillRect(Math.round(cx - half) + 1, ry + 1, half * 2, 1);
  return ry + 4;
}
