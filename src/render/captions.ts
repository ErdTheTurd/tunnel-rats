import { DISPLAY_H, displayLayout, drawDisplayGlyph, measureDisplay } from './display';
import { drawTextOutlined, textWidth } from './font';
import { PAL } from './palette';
import type { SceneLayout } from './sceneLayout';

/**
 * Cinematic captions for the descent. DUSK types in during the clearing; TUNNEL is stamped in as the
 * ladder drops into the dark. Pure functions of the scene clock, so they replay exactly.
 */

export const DUSK_TEXT = 'DUSK. THE HATCH.';
export const TUNNEL_TEXT = 'TUNNEL';
export const TUNNEL_SUB = 'KEEP LOW. KEEP QUIET.';

export const DUSK_IN = 0.45;
export const DUSK_OUT = 3.2;
export const TUNNEL_IN = 4.5;
export const TUNNEL_OUT = 7.1;

const TYPE_CPS = 13;
const LETTER_FADE = 0.12;
const STAMP_GAP = 0.13;
const STAMP_SETTLE = 0.2;
const TRACK = 3;

type G = CanvasRenderingContext2D;

function hash(n: number): number {
  let h = Math.imul(n | 0, 374761393) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOut = (v: number): number => 1 - (1 - clamp01(v)) ** 3;

/** Overall caption opacity: ramps up quickly, fades out over the last 0.5 s. */
export function captionAlpha(t: number, tin: number, tout: number): number {
  return clamp01((t - tin) / 0.25) * clamp01((tout - t) / 0.5);
}

/** Largest display scale (<= want) at which `text` fits inside `maxW`. */
function fitScale(text: string, want: number, maxW: number): number {
  let s = want;
  while (s > 1 && measureDisplay(text, s, TRACK) > maxW) s--;
  return s;
}

/** Soft dark band behind a caption, stepped so it stays in the pixel vocabulary. */
function band(g: G, w: number, y0: number, y1: number, strength: number): void {
  const h = y1 - y0;
  const steps = Math.min(8, Math.max(2, Math.floor(h / 3)));
  for (let i = 0; i < steps; i++) {
    const t = (i + 1) / steps;
    const a = strength * Math.sin(t * Math.PI * 0.5);
    g.fillStyle = `rgba(4,2,2,${a.toFixed(3)})`;
    g.fillRect(0, y0 + Math.floor((i * h) / steps), w, Math.ceil(h / steps));
  }
}

interface Anchor {
  /** Top of the caption block (display text). */
  y: number;
  /** Largest display scale that suits this buffer. */
  scale: number;
  /** Unit for the sub-caption and margins. */
  u: number;
  maxW: number;
}

/**
 * Landscape: lower third of the picture, clear of the letterbox bar. Portrait: in the black below the
 * picture, with the same margins at ~200-wide.
 */
function anchor(w: number, L: SceneLayout, blockH: number): Anchor {
  const u = w >= 380 ? 2 : 1;
  const margin = 6 * u;
  const y = L.portrait ? L.dy + L.dh + 12 + u * 2 : L.dy + L.dh - L.bar - blockH - margin - 4 * u;
  return { y: Math.round(y), scale: u, u, maxW: w - 16 };
}

function subCaption(g: G, text: string, cx: number, y: number, color: string, a: number): void {
  g.globalAlpha = a;
  const sw = textWidth(text, 1, 1);
  drawTextOutlined(g, text, cx - Math.floor(sw / 2), y, color, 1, PAL.textShadow, 1);
  g.globalAlpha = 1;
}

/** DUSK: letters type in with a short fade each, then a soft block cursor that blinks. */
function drawDusk(g: G, w: number, L: SceneLayout, t: number, name: string, reduced: boolean): void {
  const a0 = captionAlpha(t, DUSK_IN, DUSK_OUT);
  if (a0 <= 0) return;
  const probe = anchor(w, L, DISPLAY_H + 14);
  const sc = fitScale(DUSK_TEXT, probe.scale, probe.maxW);
  const blockH = DISPLAY_H * sc + 6 + 7 * probe.u + 4;
  const an = anchor(w, L, blockH);
  if (!L.portrait) band(g, w, an.y - 14 * an.u, L.dy + L.dh - L.bar, 0.78 * a0);
  const { cells, width } = displayLayout(DUSK_TEXT, TRACK);
  const x0 = Math.round((w - width * sc) / 2);
  const typed = (t - DUSK_IN) * TYPE_CPS;

  g.save();
  if (reduced) {
    g.globalAlpha = a0;
    g.fillStyle = '#2a1410';
    for (const c of cells) drawDisplayGlyph(g, c.ch, x0 + c.x * sc + sc, an.y + sc, sc);
    g.fillStyle = PAL.text;
    for (const c of cells) drawDisplayGlyph(g, c.ch, x0 + c.x * sc, an.y, sc);
  } else {
    cells.forEach((c, i) => {
      const age = (typed - i) / (LETTER_FADE * TYPE_CPS);
      if (age <= 0) return;
      const la = a0 * clamp01(age);
      g.globalAlpha = la;
      g.fillStyle = '#2a1410';
      drawDisplayGlyph(g, c.ch, x0 + c.x * sc + sc, an.y + sc, sc);
      g.fillStyle = age < 1 ? '#fff2d0' : PAL.text;
      drawDisplayGlyph(g, c.ch, x0 + c.x * sc, an.y, sc);
    });
    // cursor: a soft block that sits after the last typed letter, blinking once the line is done
    const n = Math.min(cells.length, Math.floor(typed) + 1);
    const done = typed >= cells.length;
    const blink = done ? Math.floor(t * 2.4) % 2 === 0 : true;
    if (blink && n >= 1) {
      const last = cells[Math.min(cells.length - 1, n - 1)]!;
      const cx = x0 + (last.x + last.w + 1) * sc + (done ? 0 : sc);
      g.globalAlpha = a0 * 0.85;
      g.fillStyle = PAL.amber;
      g.fillRect(cx, an.y + DISPLAY_H * sc - 2 * sc, 4 * sc, 2 * sc);
      g.globalAlpha = a0 * 0.25;
      g.fillRect(cx - 1, an.y + DISPLAY_H * sc - 3 * sc, 4 * sc + 2, 3 * sc);
    }
  }
  g.restore();
  const sub = clamp01((t - (DUSK_IN + 1.15)) / 0.5) * clamp01((DUSK_OUT - t) / 0.5);
  if (name) subCaption(g, name, w / 2, an.y + DISPLAY_H * sc + 6 + sc, PAL.amber, sub);
}

/** TUNNEL: each letter slams down large, settles, and leaves a puff of dust and a smear of ink. */
function drawTunnel(g: G, w: number, L: SceneLayout, t: number, reduced: boolean): void {
  const a0 = captionAlpha(t, TUNNEL_IN, TUNNEL_OUT);
  if (a0 <= 0) return;
  const probe = anchor(w, L, DISPLAY_H + 14);
  const sc = fitScale(TUNNEL_TEXT, probe.scale * 2, probe.maxW);
  const blockH = DISPLAY_H * sc + 8 + 7 * probe.u + 4;
  const an = anchor(w, L, blockH);
  if (!L.portrait) band(g, w, an.y - 12 * an.u, L.dy + L.dh - L.bar, 0.8 * a0);
  const { cells, width } = displayLayout(TUNNEL_TEXT, TRACK + 1);
  const x0 = Math.round((w - width * sc) / 2);
  const t0 = TUNNEL_IN + 0.05;

  g.save();
  if (reduced) {
    const a = clamp01((t - TUNNEL_IN) / 0.6) * clamp01((TUNNEL_OUT - t) / 0.5);
    g.globalAlpha = a;
    g.fillStyle = '#3a1208';
    for (const c of cells) drawDisplayGlyph(g, c.ch, x0 + c.x * sc + sc, an.y + sc, sc);
    g.fillStyle = PAL.lantern;
    for (const c of cells) drawDisplayGlyph(g, c.ch, x0 + c.x * sc, an.y, sc);
  } else {
    // whole word jolts a pixel down for a moment after each impact
    let jolt = 0;
    cells.forEach((_, i) => {
      const k = t - (t0 + i * STAMP_GAP + 0.08);
      if (k > 0 && k < 0.07) jolt = Math.max(jolt, sc > 1 ? 1 : 0);
    });
    cells.forEach((c, i) => {
      const age = t - (t0 + i * STAMP_GAP);
      if (age <= 0) return;
      const settle = easeOut(age / STAMP_SETTLE);
      const gs = sc * (1 + (1 - settle) * 0.55);
      const gw = c.w * gs;
      const gh = DISPLAY_H * gs;
      const cx = x0 + (c.x + c.w / 2) * sc;
      const gx = cx - gw / 2;
      const gy = an.y + DISPLAY_H * sc - gh + jolt;
      const ga = a0 * clamp01(age / 0.05);
      // ink bleed: a faint halo that is widest at impact and tightens
      const bleed = clamp01(1 - (age - 0.06) / 0.35);
      if (bleed > 0) {
        g.globalAlpha = ga * 0.35 * bleed;
        g.fillStyle = '#b8481e';
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) drawDisplayGlyph(g, c.ch, gx + dx, gy + dy, gs);
      }
      g.globalAlpha = ga;
      g.fillStyle = '#3a1208';
      drawDisplayGlyph(g, c.ch, gx + sc, gy + sc, gs);
      g.fillStyle = age < 0.1 ? '#fff2d0' : PAL.lantern;
      drawDisplayGlyph(g, c.ch, gx, gy, gs);
      // dust thrown off the baseline at impact
      const dustT = age - 0.1;
      if (dustT > 0 && dustT < 0.5) {
        const da = (1 - dustT / 0.5) * a0;
        for (let p = 0; p < 7; p++) {
          const dir = hash(i * 31 + p) - 0.5;
          const rise = hash(i * 17 + p + 9);
          const px = cx + dir * (gw * 0.4 + dustT * 70 * sc * 0.5);
          const py = an.y + DISPLAY_H * sc + 1 - rise * dustT * 22 * sc * 0.6;
          g.globalAlpha = da * (0.35 + 0.4 * hash(p + i));
          g.fillStyle = p % 3 === 0 ? '#c8a46a' : '#7a5a3a';
          g.fillRect(Math.round(px), Math.round(py), sc > 1 ? 2 : 1, sc > 1 ? 2 : 1);
        }
      }
    });
  }
  g.restore();
  const subA = clamp01((t - (t0 + cells.length * STAMP_GAP + 0.1)) / 0.5) * clamp01((TUNNEL_OUT - t) / 0.5);
  subCaption(g, TUNNEL_SUB, w / 2, an.y + DISPLAY_H * sc + 8, PAL.textDim, reduced ? clamp01((t - TUNNEL_IN - 0.4) / 0.6) * clamp01((TUNNEL_OUT - t) / 0.5) : subA);
}

/** Draws whichever caption is live at scene time `t` over the already-composited cutscene. */
export function drawDescentCaptions(g: G, w: number, L: SceneLayout, t: number, missionName: string, reduced: boolean): void {
  if (t >= DUSK_IN && t <= DUSK_OUT) drawDusk(g, w, L, t, missionName, reduced);
  if (t >= TUNNEL_IN && t <= TUNNEL_OUT) drawTunnel(g, w, L, t, reduced);
}
