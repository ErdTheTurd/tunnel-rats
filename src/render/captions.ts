import { drawText, drawTyped, textWidth, typedWidth } from './font';
import { PAL } from './palette';
import type { SceneLayout } from './sceneLayout';

/**
 * Plain slates over the descent: date and place first, then the entrance. Pure functions of the scene
 * clock, so they replay exactly.
 */

export const DATE_IN = 0.45;
export const DATE_OUT = 3.2;
export const ENTRY_IN = 4.5;
export const ENTRY_OUT = 7.1;
export const ENTRY_TEXT = 'TUNNEL ENTRANCE';

export interface SlateInfo {
  /** e.g. "27 NOV 67  1840H" */
  stamp: string;
  /** e.g. "1/27 INF" */
  unit: string;
  /** e.g. "XT 4627" */
  grid: string;
  /** Short objective, e.g. "RECOVER POW". */
  obj: string;
}

type G = CanvasRenderingContext2D;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** Overall caption opacity: ramps up quickly, fades out over the last 0.5 s. */
export function captionAlpha(t: number, tin: number, tout: number): number {
  return clamp01((t - tin) / 0.25) * clamp01((tout - t) / 0.5);
}

function anchorY(w: number, L: SceneLayout, blockH: number): number {
  const u = w >= 380 ? 2 : 1;
  const y = L.portrait ? L.dy + L.dh + 12 + u * 2 : L.dy + L.dh - L.bar - blockH - 6 * u - 4 * u;
  return Math.round(y);
}

function strip(g: G, w: number, y: number, h: number, a: number): void {
  g.globalAlpha = a * 0.7;
  g.fillStyle = '#080404';
  g.fillRect(0, y, w, h);
  g.globalAlpha = 1;
}

function centered(g: G, text: string, w: number, y: number, color: string, sc: number, a: number): void {
  g.globalAlpha = a;
  const tw = textWidth(text, sc);
  drawText(g, text, Math.floor((w - tw) / 2), y, color, sc, PAL.textShadow);
  g.globalAlpha = 1;
}

function drawDate(g: G, w: number, L: SceneLayout, t: number, info: SlateInfo, reduced: boolean): void {
  const a = captionAlpha(t, DATE_IN, DATE_OUT);
  if (a <= 0) return;
  const sc = w >= 380 ? 2 : 1;
  const lh = 12 * sc;
  const y = anchorY(w, L, lh * 3);
  if (!L.portrait) strip(g, w, y - 6 * sc, lh * 3 + 8 * sc, a);
  const shown = reduced ? info.stamp.length : Math.floor((t - DATE_IN) * 16);
  const stamp = info.stamp.slice(0, Math.max(0, shown));
  g.globalAlpha = a;
  const tw = typedWidth(info.stamp, sc);
  drawTyped(g, stamp, Math.floor((w - tw) / 2), y, PAL.text, 5, sc);
  g.globalAlpha = 1;
  centered(g, `${info.unit}  GRID ${info.grid}`, w, y + lh, PAL.textDim, sc, a);
  centered(g, `OBJ: ${info.obj}`, w, y + lh * 2, PAL.amber, sc, a);
}

function drawEntry(g: G, w: number, L: SceneLayout, t: number, info: SlateInfo): void {
  const a = captionAlpha(t, ENTRY_IN, ENTRY_OUT);
  if (a <= 0) return;
  const sc = w >= 380 ? 2 : 1;
  const lh = 12 * sc;
  const y = anchorY(w, L, lh * 2);
  if (!L.portrait) strip(g, w, y - 6 * sc, lh * 2 + 8 * sc, a);
  centered(g, ENTRY_TEXT, w, y, PAL.text, sc, a);
  centered(g, `GRID ${info.grid}`, w, y + lh, PAL.textDim, sc, a);
}

/** Draws whichever caption is live at scene time `t` over the already-composited cutscene. */
export function drawDescentCaptions(g: G, w: number, L: SceneLayout, t: number, info: SlateInfo, reduced: boolean): void {
  if (t >= DATE_IN && t <= DATE_OUT) drawDate(g, w, L, t, info, reduced);
  if (t >= ENTRY_IN && t <= ENTRY_OUT) drawEntry(g, w, L, t, info);
}
