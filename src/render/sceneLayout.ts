export const SW = 320;
export const SH = 200;

export interface SceneLayout {
  portrait: boolean;
  k: number;
  sx: number;
  sy: number;
  srcW: number;
  srcH: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  /** Cinematic bar height inside the picture, in buffer pixels. */
  bar: number;
}

/**
 * Fits the 320x200 cutscene canvas to the game buffer with a whole-number scale. Landscape shows the
 * full width; portrait crops around the point of interest and puts the picture in the upper part.
 */
export function layoutScene(w: number, h: number, focusX: number): SceneLayout {
  const portrait = w < h;
  const k = portrait ? Math.max(1, Math.round(w / 200)) : 1;
  const srcW = Math.min(SW, Math.ceil(w / k));
  const srcH = Math.min(SH, Math.ceil(h / k));
  const sx = Math.max(0, Math.min(SW - srcW, Math.round(focusX - srcW / 2)));
  const sy = Math.floor((SH - srcH) / 2);
  const dw = srcW * k;
  const dh = srcH * k;
  const dx = Math.floor((w - dw) / 2);
  const dy = portrait ? Math.max(24, Math.floor((h - dh) * 0.38)) : Math.floor((h - dh) / 2);
  const bar = portrait ? 0 : Math.round(Math.min(18, dh * 0.09));
  return { portrait, k, sx, sy, srcW, srcH, dx, dy, dw, dh, bar };
}
