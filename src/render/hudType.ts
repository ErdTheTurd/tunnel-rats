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

/** Big centred heading in the HUD face with one hard shadow. Returns the y just under the title. */
export function drawTitle(g: G, text: string, cx: number, y: number, color: string, scale: number, shadow: string = PAL.textShadow): number {
  drawDisplay(g, text, cx, y, { scale, color, shadow, align: 'center' });
  return y + DISPLAY_H * scale + scale + 4;
}
