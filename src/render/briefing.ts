import { briefAt, type BriefFrame, type BriefShot } from '../game/cutscene';
import { missionDef } from '../game/missions';
import type { MissionObject, SimState } from '../game/types';
import { CHAR_W, drawText, drawTextOutlined, GLYPH_H, textWidth } from './font';
import { drawSubtitle } from './subtitles';
import { ART_H, ART_W, drawTutArt } from './tutorialArt';
import { TUT_BACK, TUT_NEXT, TUT_NO, TUT_SKIP, TUT_YES, tutTyped } from '../game/tutorial';
import type { HitRect } from './mapView';
import { wrapText } from './font';
import { PAL } from './palette';
import { layoutScene, SH, SW } from './sceneLayout';

/**
 * The general's briefing, drawn live: a hand-built pixel-art tent, a swinging lamp, a map board
 * with pins, and one gruff officer who talks, blinks, smokes and points. Everything is rectangles
 * and a few hand-set tables; nothing is loaded and nothing is generated.
 */


const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

// A small cast of colours, all pulled toward the same warm olive and umber.
const C = {
  ink: '#0d0805',
  can0: '#232818',
  can1: '#323a22',
  can2: '#445030',
  can3: '#59673c',
  bag0: '#4a3d27',
  bag1: '#6b5a3a',
  bag2: '#8a7549',
  bag3: '#a8915c',
  wood0: PAL.wood0,
  wood1: PAL.wood1,
  wood2: PAL.wood2,
  wood3: PAL.wood3,
  skin0: '#4e2a1b',
  skin1: '#7d4630',
  skin2: '#a96b49',
  skin3: '#cf9168',
  skin4: '#e3b088',
  hair0: '#4b4b44',
  hair1: '#77776c',
  hair2: '#a3a396',
  bone: '#d8cba9',
  steel0: '#1b1c1a',
  steel1: '#34362f',
  steel2: '#585c50',
  steel3: '#8c9082',
  paper0: '#8f7b4c',
  paper1: '#b09a62',
  paper2: '#c9b47a',
  paper3: '#dcca94',
  jungle0: '#4d5d2c',
  jungle1: '#6d7f3a',
  water0: '#53707a',
  water1: '#7a9ba3',
  pencil: '#8a2a1c',
  pencilLow: '#4c3340',
  pin: '#c0392b',
  pinHi: '#f0b8a0',
  green: '#4f9a3a',
  yellow: '#e0b030',
};

function rgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(v: number): number {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
}

/** Distant artillery as a pulse of light: three flashes across the briefing, each a quick double. */
function flashAt(t: number): number {
  let f = 0;
  for (const s of [3.3, 9.6, 16.2, 22.4, 28.1]) {
    const d = t - s;
    if (d >= 0 && d < 0.1) f = Math.max(f, 1);
    else if (d >= 0.18 && d < 0.5) f = Math.max(f, 0.6 * (1 - (d - 0.18) / 0.32));
  }
  return f;
}

interface Pen {
  g: CanvasRenderingContext2D;
  ox: number;
  oy: number;
}

function rect(p: Pen, x: number, y: number, w: number, h: number, c: string): void {
  p.g.fillStyle = c;
  p.g.fillRect(Math.round(x + p.ox), Math.round(y + p.oy), w, h);
}

function dot(p: Pen, x: number, y: number, c: string): void {
  rect(p, x, y, 1, 1, c);
}

function line(p: Pen, x0: number, y0: number, x1: number, y1: number, c: string, th = 1): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 0; i <= n; i++) {
    const t = n === 0 ? 0 : i / n;
    rect(p, Math.round(x0 + dx * t), Math.round(y0 + dy * t), th, th, c);
  }
}

/** Hand-dithered fill between two colours: density 0..1 through a Bayer cell. */
function dither(p: Pen, x: number, y: number, w: number, h: number, a: string, b: string, density: number): void {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const t = (BAYER4[(y + j) & 3]![(x + i) & 3]! + 0.5) / 16;
      dot(p, x + i, y + j, t < density ? b : a);
    }
  }
}

// ---------------------------------------------------------------- set dressing

function tentWall(p: Pen, x0: number, y0: number, x1: number, y1: number): void {
  rect(p, x0, y0, x1 - x0, y1 - y0, C.can1);
  const panel = 62;
  for (let px = x0 - 10; px < x1; px += panel) {
    const k = Math.floor((px + 400) / panel);
    // each panel sags and catches the lamp a little differently
    dither(p, px + 1, y0, 7, y1 - y0, C.can1, C.can0, 0.55);
    dither(p, px + 8, y0, 6, y1 - y0, C.can1, C.can0, 0.2);
    dither(p, px + panel - 12, y0, 10, y1 - y0, C.can1, C.can2, 0.25 + (k % 3) * 0.08);
    rect(p, px, y0, 1, y1 - y0, C.can0);
    for (let y = y0 + 1; y < y1; y += 3) dot(p, px + 2, y, C.can3);
    if (k % 3 === 0) {
      const py = y0 + 22 + (k % 5) * 6;
      rect(p, px + 22, py, 16, 12, C.can2);
      rect(p, px + 22, py, 16, 1, C.can3);
      for (let i = 0; i < 16; i += 2) {
        dot(p, px + 22 + i, py + 11, C.can0);
        dot(p, px + 22 + i, py, C.can0);
      }
      for (let j = 0; j < 12; j += 2) {
        dot(p, px + 22, py + j, C.can0);
        dot(p, px + 37, py + j, C.can0);
      }
    }
  }
  // water stain creeping down from the ridge
  for (let x = x0; x < x1; x += 3) {
    const d = 3 + Math.floor(hash2(x, 7) * 10);
    for (let j = 0; j < d; j++) if ((j + x) % 2 === 0) dot(p, x, y0 + j, C.can0);
  }
}

function sandbags(p: Pen, x0: number, x1: number, y: number, rows: number): void {
  const bw = 24;
  const bh = 10;
  for (let r = 0; r < rows; r++) {
    const yy = y - (rows - r) * (bh - 1);
    const off = r % 2 === 0 ? 0 : bw / 2;
    for (let x = x0 - off - bw; x < x1; x += bw) {
      const k = Math.floor(hash2(x + r * 31, r) * 3);
      const base = [C.bag1, C.bag2, C.bag1][k]!;
      rect(p, x + 1, yy + 1, bw - 2, bh - 2, base);
      rect(p, x + 2, yy, bw - 4, 1, C.bag3);
      rect(p, x, yy + 2, 1, bh - 4, C.bag0);
      rect(p, x + bw - 1, yy + 2, 1, bh - 4, C.bag0);
      rect(p, x + 2, yy + bh - 1, bw - 4, 1, C.bag0);
      dither(p, x + 2, yy + 5, bw - 4, 4, base, C.bag0, 0.28);
      for (let i = 0; i < 5; i++) {
        const hx = x + 3 + Math.floor(hash2(x + i, yy) * (bw - 6));
        dot(p, hx, yy + 2 + (i % 3), C.bag3);
      }
      // the tied neck of the bag
      rect(p, x + bw - 3, yy + 3, 2, 3, C.bag0);
    }
  }
}

function floorBoards(p: Pen, y0: number): void {
  rect(p, 0, y0, SW, SH - y0, C.wood0);
  for (let y = y0; y < SH; y += 7) {
    rect(p, 0, y, SW, 1, C.ink);
    const seam = Math.floor(hash2(y, 3) * 40);
    for (let x = -seam; x < SW; x += 70) rect(p, x, y, 1, 7, C.ink);
    dither(p, 0, y + 1, SW, 3, C.wood0, C.wood1, 0.4);
    for (let x = 0; x < SW; x += 9) if (hash2(x, y) > 0.8) dot(p, x, y + 2, C.wood2);
  }
  // mud tracked in
  for (let i = 0; i < 6; i++) {
    const x = 20 + i * 52;
    dither(p, x, y0 + 14 + (i % 3) * 9, 16, 4, C.wood0, C.skin0, 0.5);
  }
}

function drawLamp(p: Pen, x: number, y: number, topX: number, topY: number): void {
  line(p, topX, topY, x, y - 7, C.steel1, 1);
  rect(p, x - 3, y - 7, 7, 2, C.steel2);
  rect(p, x - 4, y - 5, 9, 1, C.steel1);
  rect(p, x - 5, y - 4, 11, 12, C.steel1);
  rect(p, x - 4, y - 3, 9, 10, '#f0d078');
  rect(p, x - 3, y - 2, 7, 8, '#fff0b0');
  rect(p, x - 5, y - 4, 1, 12, C.steel2);
  rect(p, x + 5, y - 4, 1, 12, C.steel0);
  rect(p, x, y - 3, 1, 10, C.steel1);
  rect(p, x - 5, y + 8, 11, 2, C.steel0);
  rect(p, x - 4, y + 7, 9, 1, C.steel2);
}

// ---------------------------------------------------------------- the board

interface PinSpec {
  level: number;
  x: number;
  y: number;
  kind: 'obj' | 'exit' | 'entry';
  label: string;
}

const LABELS: Record<string, string> = {
  pow: 'POW',
  docs: 'DOCS',
  cache: 'CACHE',
  radio: 'RADIO',
  tags: 'KIA',
  ammostore: 'AMMO',
  mapcase: 'VC OFFR',
  ledger: 'HOSP',
  camera: 'FILM',
};

function objectPins(state: SimState): PinSpec[] {
  const ms = state.mission!;
  const pins: PinSpec[] = [];
  if (ms.id === 'officer_case') {
    for (const l of state.levels) {
      const e = l.enemies.find((q) => q.id === ms.carrierId);
      if (e) pins.push({ level: l.level, x: e.x, y: e.y, kind: 'obj', label: 'VC OFFR' });
    }
  } else if (ms.id === 'hospital_intel') {
    const o = ms.objects.find((q) => q.kind === 'ledger') ?? ms.objects[0]!;
    pins.push({ level: o.level, x: o.x, y: o.y, kind: 'obj', label: 'HOSP' });
  } else {
    let n = 0;
    for (const o of ms.objects as MissionObject[]) {
      if (o.kind === 'charge' || o.kind === 'medcrate') continue;
      n++;
      pins.push({ level: o.level, x: o.x, y: o.y, kind: 'obj', label: o.kind === 'marker' ? String(n) : (LABELS[o.kind] ?? 'OBJ') });
    }
  }
  for (const l of state.levels) {
    for (let i = 0; i < l.cells.length; i++) {
      if (l.cells[i] === 'exit') pins.push({ level: l.level, x: (i % l.width) + 0.5, y: Math.floor(i / l.width) + 0.5, kind: 'exit', label: 'EXIT' });
    }
  }
  const s0 = state.levels[0]!;
  pins.push({ level: 0, x: s0.spawnX, y: s0.spawnY, kind: 'entry', label: 'IN' });
  return pins;
}

interface BoardArt {
  canvas: HTMLCanvasElement;
  cs: number;
  ox: number;
  oy: number;
  w: number;
  h: number;
}

const boardCache = new Map<string, BoardArt>();

function contour(x: number, y: number): number {
  return Math.sin(x * 0.045 + 1.3) * Math.cos(y * 0.06) + 0.6 * Math.sin((x + y) * 0.03 + 2) + 0.35 * Math.sin(x * 0.11 - y * 0.08);
}

/** Paper, contour lines, jungle stipple, a river, the grid, then the tunnels as red pencil. */
function buildBoard(state: SimState, w: number, h: number, fine: boolean): BoardArt {
  const key = `${state.mission!.id}:${state.mission!.seed}:${w}x${h}`;
  const hit = boardCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  const p: Pen = { g, ox: 0, oy: 0 };
  const lvl0 = state.levels[0]!;
  const margin = fine ? 8 : 4;
  const cs = Math.max(2, Math.floor(Math.min((w - margin * 2) / lvl0.width, (h - margin * 2) / lvl0.height)));
  const ox = Math.floor((w - lvl0.width * cs) / 2);
  const oy = Math.floor((h - lvl0.height * cs) / 2);

  rect(p, 0, 0, w, h, C.paper1);
  const jx = state.mission!.seed % 97;
  const rv = [rgb(C.water0), rgb(C.water1)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hgt = contour(x + jx, y);
      const band = Math.floor(hgt * 3.2);
      const nb = Math.floor(contour(x + 1 + jx, y) * 3.2);
      const nd = Math.floor(contour(x + jx, y + 1) * 3.2);
      const edge = band !== nb || band !== nd;
      const wood = hgt > 0.55 && ((x * 7 + y * 13 + band * 5) % 5 < 2 || hash2(x, y) < 0.18);
      const edgeDist = Math.min(x, y, w - 1 - x, h - 1 - y);
      const stain = edgeDist < 7 && hash2(x, y) < (7 - edgeDist) * 0.09;
      if (stain) dot(p, x, y, C.paper0);
      else if (wood) dot(p, x, y, hash2(x * 3, y) < 0.5 ? C.jungle0 : C.jungle1);
      else if (edge) dot(p, x, y, C.paper0);
      else if (hash2(x, y * 7) < 0.04) dot(p, x, y, C.paper2);
    }
  }
  // a river wandering across the sheet
  for (let x = 0; x < w; x++) {
    const cy = h * 0.2 + Math.sin(x * 0.035 + 0.8) * h * 0.12 + x * 0.12;
    for (let j = -2; j <= 2; j++) {
      const c = Math.abs(j) === 2 ? rv[0]! : rv[1]!;
      g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      g.fillRect(x, Math.round(cy + j), 1, 1);
    }
  }
  // folds
  rect(p, Math.floor(w / 2), 0, 1, h, C.paper0);
  rect(p, Math.floor(w / 2) + 1, 0, 1, h, C.paper2);
  rect(p, 0, Math.floor(h / 2), w, 1, C.paper0);
  rect(p, 0, Math.floor(h / 2) + 1, w, 1, C.paper2);
  // grid
  const gridStep = fine ? 26 : 14;
  for (let x = gridStep; x < w; x += gridStep) for (let y = 0; y < h; y += 2) dot(p, x, y, C.paper0);
  for (let y = gridStep; y < h; y += gridStep) for (let x = 0; x < w; x += 2) dot(p, x, y, C.paper0);
  if (fine) {
    for (let i = 1; i * gridStep < w; i++) drawText(g, String(30 + i), i * gridStep + 2, 2, C.paper0, 1);
    for (let i = 1; i * gridStep < h; i++) drawText(g, String(60 + i), 2, i * gridStep + 3, C.paper0, 1);
  }

  // the tunnels: the lower level in dull blue pencil, the upper level in red
  const draw = (m: typeof lvl0, col: string, hatch: boolean) => {
    for (let y = 0; y < m.height; y++) {
      for (let x = 0; x < m.width; x++) {
        const c = m.cells[y * m.width + x];
        if (c === 'wall') continue;
        for (let j = 0; j < cs; j++) {
          for (let i = 0; i < cs; i++) {
            if (hatch && cs >= 4 && (i + j) % 3 === 2) continue;
            if (!hatch || cs < 4 || (i + j) % 3 !== 2) dot(p, ox + x * cs + i, oy + y * cs + j, col);
          }
        }
      }
    }
  };
  const lvl1 = state.levels[1];
  if (lvl1) {
    for (let y = 0; y < lvl1.height; y++) {
      for (let x = 0; x < lvl1.width; x++) {
        if (lvl1.cells[y * lvl1.width + x] === 'wall') continue;
        for (let j = 0; j < cs; j++) for (let i = 0; i < cs; i++) if ((i + j) % 2 === 0) dot(p, ox + x * cs + i, oy + y * cs + j, C.pencilLow);
      }
    }
  }
  draw(lvl0, C.pencil, true);
  // pencilled outline on the upper level
  for (let y = 0; y < lvl0.height; y++) {
    for (let x = 0; x < lvl0.width; x++) {
      if (lvl0.cells[y * lvl0.width + x] === 'wall') continue;
      const open = (dx: number, dy: number) => {
        const nx = x + dx;
        const ny = y + dy;
        return nx < 0 || ny < 0 || nx >= lvl0.width || ny >= lvl0.height || lvl0.cells[ny * lvl0.width + nx] === 'wall';
      };
      const x0 = ox + x * cs;
      const y0 = oy + y * cs;
      if (open(0, -1)) rect(p, x0, y0, cs, 1, '#5a1a10');
      if (open(0, 1)) rect(p, x0, y0 + cs - 1, cs, 1, '#5a1a10');
      if (open(-1, 0)) rect(p, x0, y0, 1, cs, '#5a1a10');
      if (open(1, 0)) rect(p, x0 + cs - 1, y0, 1, cs, '#5a1a10');
    }
  }

  // red yarn from the entry pin to each objective
  const pins = objectPins(state);
  const entry = pins.find((q) => q.kind === 'entry')!;
  for (const q of pins) {
    if (q.kind !== 'obj') continue;
    const x0 = ox + entry.x * cs;
    const y0 = oy + entry.y * cs;
    const x1 = ox + q.x * cs;
    const y1 = oy + q.y * cs;
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i < n; i += 1) {
      if (i % 4 === 3) continue;
      dot(p, Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), '#d8c8b0');
    }
  }

  // stamp, bottom corner
  if (fine) {
    const label = 'SECT 4  CONFIDENTIAL';
    const lw = textWidth(label, 1) + 6;
    rect(p, 6, h - 15, lw, 11, C.paper1);
    rect(p, 6, h - 15, lw, 1, C.pencil);
    rect(p, 6, h - 5, lw, 1, C.pencil);
    rect(p, 6, h - 15, 1, 11, C.pencil);
    rect(p, 6 + lw - 1, h - 15, 1, 11, C.pencil);
    drawText(g, label, 9, h - 13, C.pencil, 1);
  }

  const art: BoardArt = { canvas, cs, ox, oy, w, h };
  boardCache.set(key, art);
  return art;
}

function pinAt(p: Pen, x: number, y: number, kind: PinSpec['kind'], t: number, big: boolean, level: number): void {
  const col = kind === 'obj' ? C.pin : kind === 'exit' ? C.green : C.yellow;
  const r = big ? 4 : 2;
  // cast shadow, then the head, then the glint
  rect(p, x - r + 2, y - r + 3, r * 2 + 1, r * 2 + 1, 'rgba(0,0,0,0.35)');
  rect(p, x - r - 1, y - r - 1, r * 2 + 3, r * 2 + 3, C.ink);
  rect(p, x - r, y - r, r * 2 + 1, r * 2 + 1, col);
  rect(p, x - r, y - r, r * 2 + 1, 1, C.pinHi);
  rect(p, x - r, y - r, 1, r * 2 + 1, C.pinHi);
  rect(p, x + r, y - r + 1, 1, r * 2, '#000000');
  rect(p, x - r + 1, y + r, r * 2, 1, '#000000');
  if (level === 1) rect(p, x - 1, y - 1, 3, 3, C.ink);
  if (kind === 'obj') {
    const ring = 4 + Math.floor((t * 3) % 4) * (big ? 2 : 1);
    const a = 1 - ((t * 3) % 4) / 4;
    if (a > 0.1) {
      p.g.strokeStyle = `rgba(240,120,90,${(a * 0.7).toFixed(2)})`;
      p.g.lineWidth = 1;
      p.g.strokeRect(Math.round(x + p.ox - ring) + 0.5, Math.round(y + p.oy - ring) + 0.5, ring * 2, ring * 2);
    }
  }
}

interface BoardView {
  art: BoardArt;
  x: number;
  y: number;
  pins: { px: number; py: number; spec: PinSpec }[];
}

function drawBoard(p: Pen, state: SimState, x: number, y: number, w: number, h: number, t: number, fine: boolean, reduced: boolean): BoardView {
  // frame, with a lit top edge
  const fr = fine ? 5 : 3;
  rect(p, x - fr, y - fr, w + fr * 2, h + fr * 2, C.wood1);
  rect(p, x - fr, y - fr, w + fr * 2, 1, C.wood3);
  rect(p, x - fr, y - fr, 1, h + fr * 2, C.wood2);
  rect(p, x - fr, y + h + fr - 1, w + fr * 2, 1, C.wood0);
  rect(p, x + w + fr - 1, y - fr, 1, h + fr * 2, C.wood0);
  const art = buildBoard(state, w, h, fine);
  p.g.imageSmoothingEnabled = false;
  p.g.drawImage(art.canvas, Math.round(x + p.ox), Math.round(y + p.oy));
  const pins: BoardView['pins'] = [];
  for (const spec of objectPins(state)) {
    const px = x + art.ox + spec.x * art.cs;
    const py = y + art.oy + spec.y * art.cs;
    pins.push({ px, py, spec });
  }
  for (const q of pins) {
    pinAt(p, Math.round(q.px), Math.round(q.py), q.spec.kind, reduced ? 0.4 : t, fine, q.spec.level);
    if (fine) {
      const lbl = q.spec.label + (q.spec.level === 1 ? ' L2' : '');
      const lw = textWidth(lbl, 1);
      const lx = Math.min(x + w - lw - 6, Math.max(x + 6, q.px + 7));
      const ly = Math.min(y + h - 12, Math.max(y + 6, q.py - 4));
      rect(p, lx - 2, ly - 1, lw + 4, GLYPH_H + 2, 'rgba(24,14,8,0.72)');
      drawText(p.g, lbl, lx + p.ox, ly + p.oy, q.spec.kind === 'obj' ? '#ffd8b0' : q.spec.kind === 'exit' ? '#b8f0a0' : '#f8e090', 1);
    }
  }
  return { art, x, y, pins };
}

// ---------------------------------------------------------------- the general

interface Face {
  mouth: 0 | 1 | 2;
  blink: boolean;
  brow: number;
  eyeDx: number;
  bob: number;
  t: number;
}

function faceFor(frame: BriefFrame, reduced: boolean): Face {
  const t = frame.t;
  const speaking = frame.speaking;
  const syll = Math.floor(t * 9.5 + hash2(Math.floor(t * 2.3), frame.lineIdx) * 3);
  const open = (hash2(syll, frame.lineIdx + 5) * 3) | 0;
  const mouth: 0 | 1 | 2 = frame.amp >= 0 ? (frame.amp >= 5 ? 2 : frame.amp >= 2 ? 1 : 0) : speaking ? ((open === 0 ? 1 : open) as 1 | 2) : 0;
  const blink = t % 3.35 > 3.22 || (t % 7.1 > 6.97);
  const emphasis = speaking && Math.floor(t * 1.6) % 3 === 1;
  const eyeDx = [0, -1, 1, 0][frame.lineIdx % 4]!;
  return { mouth, blink, brow: emphasis ? 1 : 0, eyeDx, bob: !reduced && speaking ? (Math.floor(t * 8) % 2) : 0, t };
}

/** Half-widths down the head, every 6 rows, hand-set: broad brow, heavy square jaw. */
const HEAD_HALF = [21, 29, 33, 35, 36, 37, 37, 36, 35, 34, 33, 32, 30, 26, 19, 8];
const HEAD_ROWS = 90;

function halfWidth(row: number): number {
  const f = Math.max(0, Math.min(HEAD_HALF.length - 1.001, row / 6));
  const i = Math.floor(f);
  return HEAD_HALF[i]! + (HEAD_HALF[i + 1]! - HEAD_HALF[i]!) * (f - i);
}

interface Emissive {
  x: number;
  y: number;
  w: number;
  h: number;
  c: string;
}

function generalBust(p: Pen, cx: number, top: number, f: Face, emis: Emissive[]): void {
  const drop = f.mouth === 2 ? 5 : f.mouth === 1 ? 2 : 0;
  const mouthRow = 70;
  const y0 = top + f.bob;

  // shoulders and jacket
  const sh = y0 + HEAD_ROWS + 14;
  for (let j = 0; j < 80; j++) {
    const spread = 54 + j * 1.5;
    const x0 = Math.round(cx - spread);
    const w = Math.round(spread * 2);
    rect(p, x0, sh + j, w, 1, j % 6 === 0 ? C.can2 : C.can1);
  }
  dither(p, cx - 120, sh + 14, 60, 60, C.can1, C.can0, 0.5);
  dither(p, cx + 56, sh + 8, 60, 60, C.can1, C.can2, 0.28);
  // neck
  for (let j = -4; j < 28; j++) {
    const w = 25 + Math.max(0, j) * 0.6;
    rect(p, Math.round(cx - w), y0 + HEAD_ROWS - 2 + j + drop, Math.round(w * 2), 1, j < 6 ? C.skin1 : C.skin1);
  }
  dither(p, cx - 26, y0 + HEAD_ROWS + 1 + drop, 18, 20, C.skin1, C.skin0, 0.45);
  dither(p, cx + 16, y0 + HEAD_ROWS + 6 + drop, 10, 16, C.skin1, C.skin2, 0.2);
  rect(p, cx - 3, y0 + HEAD_ROWS + 8 + drop, 1, 12, C.skin0);
  rect(p, cx + 6, y0 + HEAD_ROWS + 6 + drop, 1, 12, C.skin0);
  // collar: a shirt of faded white inside two olive lapels, then the dog tags
  for (let j = 0; j < 26; j++) {
    const w = 18 + j * 0.8;
    rect(p, Math.round(cx - w), sh - 4 + j, 4, 1, C.can3);
    rect(p, Math.round(cx + w - 4), sh - 4 + j, 4, 1, C.can3);
  }
  for (let j = 0; j < 22; j++) {
    const w = Math.max(0, 14 - j * 0.45);
    rect(p, Math.round(cx - w), sh - 3 + j, Math.round(w * 2), 1, j < 3 ? C.bone : '#6e6a54');
  }
  line(p, cx - 12, sh - 4, cx - 2, sh + 22, C.steel2, 1);
  line(p, cx + 12, sh - 4, cx + 2, sh + 22, C.steel2, 1);
  rect(p, cx - 6, sh + 22, 6, 9, C.steel2);
  rect(p, cx - 6, sh + 22, 6, 1, C.steel3);
  rect(p, cx + 1, sh + 24, 6, 9, C.steel1);
  rect(p, cx + 1, sh + 24, 6, 1, C.steel2);
  // rank bars on the shoulder strap
  rect(p, cx - 96, sh + 20, 20, 8, C.can0);
  rect(p, cx - 92, sh + 22, 5, 4, C.steel3);
  rect(p, cx - 85, sh + 22, 5, 4, C.steel3);
  rect(p, cx - 91, sh + 22, 1, 1, C.steel1);
  rect(p, cx - 84, sh + 22, 1, 1, C.steel1);

  // ears first, so the head overlaps them
  for (const s of [-1, 1]) {
    const ex = cx + s * 38;
    rect(p, ex - (s < 0 ? 3 : 0), y0 + 38, 4, 14, C.skin1);
    rect(p, ex - (s < 0 ? 2 : 0) + (s < 0 ? 0 : 1), y0 + 41, 2, 7, C.skin0);
    rect(p, ex - (s < 0 ? 3 : 0), y0 + 38, 4, 1, C.skin2);
  }

  // the head, row by row
  for (let r = 0; r < HEAD_ROWS; r++) {
    const src = r < mouthRow ? r : Math.min(HEAD_ROWS - 1, r - drop < mouthRow ? mouthRow : r - drop);
    const hw = Math.round(halfWidth(r < mouthRow ? r : src));
    const yy = y0 + r + (r >= mouthRow ? drop : 0);
    rect(p, cx - hw, yy, hw * 2, 1, C.skin2);
    // shading: the left side takes the key light, the right falls toward umber
    const shadeL = Math.max(0, Math.round(hw * 0.2));
    const shadeR = Math.round(hw * 0.5);
    rect(p, cx + hw - shadeR, yy, shadeR, 1, C.skin1);
    dither(p, cx + hw - shadeR - 4, yy, 4, 1, C.skin2, C.skin1, 0.5);
    rect(p, cx + hw - 3, yy, 3, 1, C.skin0);
    rect(p, cx - hw, yy, 1, 1, C.skin1);
    if (r > 8 && r < 60) rect(p, cx - hw + 1, yy, shadeL > 4 ? 3 : 2, 1, C.skin3);
  }
  // forehead highlights and cheekbones
  rect(p, cx - 20, y0 + 17, 22, 2, C.skin3);
  rect(p, cx - 14, y0 + 16, 12, 1, C.skin4);
  rect(p, cx - 33, y0 + 48, 14, 2, C.skin3);
  dither(p, cx - 34, y0 + 46, 16, 8, C.skin2, C.skin3, 0.4);
  // crew cut, stippled and thin at the temples
  for (let r = 0; r < 20; r++) {
    const hw = Math.round(halfWidth(r));
    const reach = r < 11 ? hw : Math.max(0, hw - (r - 10) * 3);
    for (let x = -hw; x <= hw; x++) {
      if (Math.abs(x) > reach && r > 10) continue;
      const edge = r > 12 && Math.abs(x) < hw - 6;
      if (edge) continue;
      const k = hash2(x + 100, r);
      const col = k < 0.38 ? C.hair0 : k < 0.75 ? C.hair1 : C.hair2;
      const hairline = 12 + Math.round(hash2(Math.floor(x / 3), 9) * 3);
      if (r < hairline || Math.abs(x) > hw - 5) dot(p, cx + x, y0 + r, col);
    }
  }
  for (const s of [-1, 1]) for (let r = 14; r < 34; r++) {
    const hw = Math.round(halfWidth(r));
    for (let x = hw - 4; x <= hw; x++) if (hash2(x * s + 50, r) < 0.7) dot(p, cx + s * x, y0 + r, hash2(x, r) < 0.5 ? C.hair0 : C.hair1);
  }

  // brows, heavy and angled into a scowl
  const bl = f.brow ? 2 : 0;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 24; i++) {
      const bx = cx + s * (6 + i);
      const by = y0 + 31 - bl + Math.round((24 - i) * 0.18) - (i > 18 ? 1 : 0);
      rect(p, bx, by, 1, 4, i % 3 === 0 ? C.hair0 : C.hair1);
      dot(p, bx, by - 1, C.hair2);
    }
  }
  rect(p, cx - 3, y0 + 34, 1, 5, C.skin1);
  rect(p, cx + 2, y0 + 34, 1, 5, C.skin1);
  // eyes
  for (const s of [-1, 1]) {
    const ex = cx + s * 17;
    const ey = y0 + 38;
    if (f.blink) {
      rect(p, ex - 7, ey + 1, 14, 2, C.skin0);
      rect(p, ex - 7, ey, 14, 1, C.skin1);
    } else {
      rect(p, ex - 7, ey, 14, 5, C.skin0);
      rect(p, ex - 6, ey + 1, 12, 3, C.bone);
      rect(p, ex - 2 + f.eyeDx, ey + 1, 4, 3, '#2a1a10');
      dot(p, ex - 2 + f.eyeDx, ey + 1, '#6a4a30');
      rect(p, ex - 7, ey - 1, 14, 2, C.skin1);
      rect(p, ex - 6, ey + 2 - 2, 12, 1, C.skin0);
      rect(p, ex - 6, ey + 5, 12, 1, C.skin1);
    }
    dither(p, ex - 7, ey + 6, 14, 4, C.skin2, C.skin0, 0.35);
    rect(p, ex - 7, ey + 9, 14, 1, C.skin1);
  }
  // nose
  rect(p, cx - 3, y0 + 40, 7, 20, C.skin2);
  rect(p, cx - 3, y0 + 40, 2, 20, C.skin3);
  rect(p, cx + 3, y0 + 42, 2, 18, C.skin1);
  rect(p, cx - 7, y0 + 58, 15, 5, C.skin2);
  rect(p, cx - 6, y0 + 62, 13, 2, C.skin1);
  rect(p, cx - 5, y0 + 61, 3, 2, C.ink);
  rect(p, cx + 2, y0 + 61, 3, 2, C.ink);
  rect(p, cx - 7, y0 + 58, 2, 3, C.skin1);
  rect(p, cx - 1, y0 + 63, 3, 3, C.skin1);
  // laugh lines
  for (const s of [-1, 1]) for (let i = 0; i < 14; i++) dot(p, cx + s * (10 + Math.round(i * 0.7)), y0 + 58 + i, C.skin1);

  // scar, left cheek, healed white with two stitch marks
  line(p, cx - 27, y0 + 44, cx - 15, y0 + 63, C.skin4, 1);
  line(p, cx - 26, y0 + 44, cx - 14, y0 + 63, C.skin3, 1);
  for (const k of [0.25, 0.55, 0.8]) {
    const sx = Math.round(cx - 27 + 12 * k);
    const sy = Math.round(y0 + 44 + 19 * k);
    rect(p, sx - 2, sy, 5, 1, C.skin4);
  }

  // mouth
  const my = y0 + mouthRow + 1;
  rect(p, cx - 15, my - 6, 30, 3, C.skin1);
  if (f.mouth === 0) {
    rect(p, cx - 13, my - 2, 26, 3, C.skin0);
    rect(p, cx - 15, my - 1, 3, 3, C.skin0);
    rect(p, cx + 12, my - 1, 3, 3, C.skin0);
    rect(p, cx - 11, my + 1, 22, 1, '#7a4030');
    rect(p, cx - 9, my + 2, 18, 3, C.skin1);
  } else {
    const gap = f.mouth === 1 ? 4 : 9;
    rect(p, cx - 13, my - 2, 26, 3, '#6e3426');
    rect(p, cx - 12, my + 1, 24, gap, '#240c0a');
    rect(p, cx - 11, my + 1, 22, 2, C.bone);
    for (let i = 0; i < 22; i += 4) dot(p, cx - 11 + i, my + 2, '#b8a888');
    if (f.mouth === 2) {
      rect(p, cx - 8, my + gap - 2, 16, 3, '#8a3a2c');
      rect(p, cx - 11, my + gap, 22, 2, C.bone);
    }
    rect(p, cx - 13, my + gap + 1, 26, 2, '#7a4030');
  }
  // jaw and stubble
  for (let r = 50; r < HEAD_ROWS; r++) {
    const rr = r >= mouthRow ? r + drop : r;
    const hw = Math.round(halfWidth(r < mouthRow ? r : r - drop < mouthRow ? mouthRow : r - drop));
    for (let x = -hw + 2; x < hw - 1; x++) {
      const near = (my - y0) < rr && Math.abs(x) < 12 && rr < mouthRow + 8 + drop;
      if (near || (r < 68 && Math.abs(x) < 10)) continue;
      const d = (r - 48) / 40 + Math.abs(x) / 70;
      if (hash2(x + 40, r) < 0.1 + d * 0.38 && !(rr > HEAD_ROWS + drop - 4)) dot(p, cx + x, y0 + rr, hash2(x, r + 3) < 0.5 ? C.skin0 : C.hair0);
    }
  }
  rect(p, cx - 2, y0 + HEAD_ROWS - 8 + drop, 4, 2, C.skin1);

  // cigar, wet at the end, with a live coal
  const cy = my + 2 + Math.round(drop * 0.6);
  for (let i = 0; i < 38; i++) {
    const x = cx + 8 + i;
    const y = cy - Math.round(i * 0.12);
    rect(p, x, y, 1, 5, i % 7 === 0 ? '#4a3016' : i < 5 ? '#6a4a26' : '#7e5a30');
    dot(p, x, y, '#9a7240');
    dot(p, x, y + 4, '#3a2410');
  }
  rect(p, cx + 8, cy - 1, 2, 7, '#6a4a26');
  const tipX = cx + 46;
  const tipY = cy - Math.round(38 * 0.12);
  rect(p, tipX, tipY, 3, 5, '#a8a49c');
  emis.push({ x: tipX + 2, y: tipY, w: 3, h: 5, c: '#ff8a30' });
  emis.push({ x: tipX + 3, y: tipY + 1, w: 1, h: 3, c: '#ffe0a0' });
}

/** Wisps rise from the cigar, thinning as they climb. Drawn after the light pass. */
function smoke(p: Pen, x: number, y: number, t: number, height: number, drift: number, reduced: boolean): void {
  for (let i = 0; i < 9; i++) {
    const age = reduced ? i / 9 : (t * 0.22 + i / 9) % 1;
    const sx = x + Math.sin(age * 5 + i * 1.7) * drift * age + age * 6;
    const sy = y - age * height;
    const a = (1 - age) * 0.5;
    const w = 2 + Math.floor(age * 5);
    for (let j = 0; j < w; j++) {
      if (hash2(i * 17 + j, Math.floor(age * 12)) < 0.6) {
        p.g.fillStyle = `rgba(190,184,168,${a.toFixed(2)})`;
        p.g.fillRect(Math.round(sx + j - w / 2 + p.ox), Math.round(sy + p.oy), 1, 1 + (j % 2));
      }
    }
  }
}

// ---------------------------------------------------------------- full-length figure

function generalFull(p: Pen, x: number, base: number, f: Face, pointTo: { x: number; y: number } | null, emis: Emissive[], frame: BriefFrame): void {
  const y0 = base - 62 + f.bob;
  // boots and trousers
  rect(p, x - 9, base - 12, 7, 12, C.can0);
  rect(p, x + 2, base - 12, 7, 12, C.can0);
  rect(p, x - 10, base - 4, 9, 4, C.ink);
  rect(p, x + 2, base - 4, 9, 4, C.ink);
  rect(p, x - 9, base - 30, 18, 20, C.can1);
  rect(p, x - 1, base - 30, 1, 20, C.can0);
  dither(p, x + 3, base - 30, 6, 20, C.can1, C.can0, 0.5);
  // belt, holster
  rect(p, x - 10, base - 32, 20, 3, C.wood1);
  rect(p, x - 2, base - 32, 4, 3, C.steel2);
  rect(p, x - 14, base - 32, 5, 11, C.wood0);
  rect(p, x - 14, base - 33, 5, 2, C.wood2);
  // jacket
  rect(p, x - 11, y0 + 19, 22, 14, C.can2);
  rect(p, x - 11, y0 + 19, 22, 1, C.can3);
  dither(p, x + 3, y0 + 20, 8, 13, C.can2, C.can1, 0.45);
  rect(p, x - 1, y0 + 20, 1, 12, C.can1);
  rect(p, x - 8, y0 + 24, 5, 4, C.can1);
  rect(p, x + 3, y0 + 24, 5, 4, C.can1);
  rect(p, x - 5, y0 + 18, 10, 3, C.bone);
  // neck and head
  rect(p, x - 3, y0 + 14, 6, 5, C.skin1);
  rect(p, x - 7, y0 + 2, 14, 13, C.skin2);
  rect(p, x + 2, y0 + 2, 5, 13, C.skin1);
  rect(p, x - 7, y0 + 2, 1, 11, C.skin3);
  rect(p, x - 8, y0 - 1, 16, 4, C.hair1);
  rect(p, x - 7, y0 - 2, 14, 2, C.hair2);
  rect(p, x - 8, y0 + 3, 2, 4, C.hair0);
  rect(p, x - 6, y0 + 5, 5, 1, C.hair0);
  rect(p, x + 1, y0 + 5, 5, 1, C.hair0);
  if (f.blink) {
    rect(p, x - 5, y0 + 7, 3, 1, C.skin0);
    rect(p, x + 2, y0 + 7, 3, 1, C.skin0);
  } else {
    rect(p, x - 5, y0 + 7, 3, 2, C.bone);
    rect(p, x + 2, y0 + 7, 3, 2, C.bone);
    rect(p, x - 4 + f.eyeDx, y0 + 7, 1, 2, C.ink);
    rect(p, x + 3 + f.eyeDx, y0 + 7, 1, 2, C.ink);
  }
  rect(p, x - 1, y0 + 8, 2, 3, C.skin1);
  const open = f.mouth === 0 ? 0 : f.mouth;
  rect(p, x - 4, y0 + 11, 8, 1, C.skin0);
  if (open) rect(p, x - 3, y0 + 12, 6, open + 1, '#240c0a');
  rect(p, x - 6, y0 + 12 + open, 12, 1, C.skin1);
  // cigar pointing a little left
  rect(p, x - 11, y0 + 11, 7, 2, '#7e5a30');
  emis.push({ x: x - 12, y: y0 + 11, w: 2, h: 2, c: '#ff8a30' });
  // arms
  const sx = x - 11;
  const sy = y0 + 21;
  if (pointTo) {
    const hx = sx - 14 + Math.round(Math.sin(frame.t * 5) * (frame.speaking ? 1 : 0));
    const hy = sy - 4;
    line(p, sx, sy, sx - 8, sy + 6, C.can2, 4);
    line(p, sx - 8, sy + 6, hx, hy, C.can2, 3);
    rect(p, hx - 2, hy - 2, 4, 4, C.skin2);
    // the pointer: a length of dowel from the hand to the board
    line(p, hx - 1, hy, pointTo.x, pointTo.y, C.wood3, 1);
    line(p, hx - 1, hy + 1, pointTo.x, pointTo.y + 1, C.wood1, 1);
    rect(p, pointTo.x - 1, pointTo.y - 1, 2, 2, C.steel3);
  } else {
    rect(p, sx - 3, sy, 4, 18, C.can2);
    rect(p, sx - 3, sy + 17, 4, 4, C.skin2);
  }
  rect(p, x + 10, y0 + 21, 4, 17, C.can2);
  rect(p, x + 10, y0 + 21, 1, 17, C.can3);
  rect(p, x + 10, y0 + 38, 4, 4, C.skin1);
}

function radioman(p: Pen, x: number, base: number, t: number, emis: Emissive[], reduced: boolean): void {
  // seen from behind, headset on, hunched over the set
  const y0 = base - 40;
  rect(p, x - 14, y0 + 14, 28, 26, C.can1);
  rect(p, x - 14, y0 + 14, 28, 1, C.can2);
  dither(p, x + 2, y0 + 16, 12, 24, C.can1, C.can0, 0.55);
  rect(p, x - 6, y0 + 8, 12, 8, C.skin1);
  rect(p, x - 8, y0, 16, 12, C.hair0);
  rect(p, x - 8, y0 - 2, 16, 4, C.can0);
  rect(p, x - 9, y0 + 2, 18, 3, C.steel1);
  rect(p, x - 11, y0 + 3, 4, 7, C.steel0);
  rect(p, x + 7, y0 + 3, 4, 7, C.steel0);
  void t;
  void emis;
  void reduced;
  // stool
  rect(p, x - 10, y0 + 40, 20, 2, C.wood2);
  rect(p, x - 8, y0 + 42, 2, 10, C.wood1);
  rect(p, x + 6, y0 + 42, 2, 10, C.wood1);
}

function radioSet(p: Pen, x: number, y: number, t: number, emis: Emissive[], reduced: boolean): void {
  rect(p, x, y, 46, 30, C.can0);
  rect(p, x, y, 46, 1, C.can2);
  rect(p, x + 1, y + 1, 44, 28, C.steel1);
  rect(p, x + 3, y + 4, 22, 12, C.steel0);
  // dial scale with a needle that sits a little off true
  for (let i = 0; i < 20; i += 3) rect(p, x + 4 + i, y + 6, 1, 3, C.bone);
  rect(p, x + 4 + (reduced ? 9 : 6 + Math.round(Math.sin(t * 0.5) * 4)), y + 5, 1, 9, '#e04a30');
  for (const i of [0, 1, 2]) {
    rect(p, x + 29 + i * 5, y + 5, 4, 4, C.steel3);
    rect(p, x + 30 + i * 5, y + 6, 2, 2, C.steel1);
  }
  for (let i = 0; i < 6; i++) rect(p, x + 4 + i * 6, y + 20, 4, 4, C.steel2);
  const blink = reduced ? 1 : Math.floor(t * 2) % 2;
  emis.push({ x: x + 40, y: y + 20, w: 3, h: 3, c: blink ? '#ff5a30' : '#7a2a18' });
  emis.push({ x: x + 36, y: y + 20, w: 3, h: 3, c: '#50d060' });
  line(p, x + 40, y, x + 62, y - 62, C.steel2, 1);
  line(p, x + 20, y, x + 14, y - 40, C.steel1, 1);
}

// ---------------------------------------------------------------- the three shots

interface Lamp {
  x: number;
  y: number;
  rx: number;
  ry: number;
  amb: number;
  topX: number;
}

function lampFor(shot: BriefShot, t: number, reduced: boolean): Lamp {
  const sw = reduced ? 0 : Math.sin(t * 1.25);
  const lift = reduced ? 0 : (1 - Math.cos(t * 1.25)) * 1.5;
  if (shot === 'close') return { x: 232 + sw * 26, y: 24 + lift, rx: 220, ry: 190, amb: 0.3, topX: 232 };
  if (shot === 'map') return { x: 60 + sw * 22, y: 16 + lift, rx: 300, ry: 230, amb: 0.36, topX: 60 };
  return { x: 160 + sw * 30, y: 18 + lift, rx: 230, ry: 180, amb: 0.3, topX: 160 };
}

function lightPass(g: CanvasRenderingContext2D, lamp: Lamp, t: number, flash: number, dim: number, reduced: boolean): void {
  const img = g.getImageData(0, 0, SW, SH);
  const d = img.data;
  const flicker = reduced ? 1 : 0.94 + 0.06 * hash2(Math.floor(t * 11), 3);
  const amb = lamp.amb + flash * 0.1;
  for (let y = 0; y < SH; y++) {
    const dy = (y - lamp.y) / lamp.ry;
    for (let x = 0; x < SW; x++) {
      const dx = (x - lamp.x) / lamp.rx;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const fall = Math.max(0, 1 - dist);
      const lit = amb + (1 - amb) * fall * fall * 1.05 * flicker;
      const th = (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
      const q = Math.min(1, Math.floor(lit * 12 + th) / 12) * dim;
      const i = (y * SW + x) * 4;
      // warm in the light, cold and green in the shadows
      const warm = Math.min(1, q * 1.25);
      d[i] = Math.min(255, d[i]! * q * (1 + 0.22 * warm));
      d[i + 1] = Math.min(255, d[i + 1]! * q * (1 + 0.04 * warm) + (1 - q) * 3);
      d[i + 2] = Math.min(255, d[i + 2]! * q * (1 - 0.2 * warm) + (1 - q) * 7);
    }
  }
  g.putImageData(img, 0, 0);
}

function lampGlow(g: CanvasRenderingContext2D, lamp: Lamp, reduced: boolean): void {
  // a stepped halo around the bulb, not a smooth gradient
  const rings: [number, number][] = [
    [26, 0.05],
    [18, 0.08],
    [11, 0.12],
  ];
  for (const [r, a] of rings) {
    g.fillStyle = `rgba(255,214,120,${a})`;
    g.fillRect(Math.round(lamp.x - r), Math.round(lamp.y - r * 0.6), r * 2, Math.round(r * 1.5));
  }
  void reduced;
}

/** Where the general sits in the drill room, left of the slate. */
export const TUT_BUST_X = 92;

export class Briefing {
  private tutor = false;
  private scene: HTMLCanvasElement;
  private sg: CanvasRenderingContext2D;

  constructor() {
    this.scene = document.createElement('canvas');
    this.scene.width = SW;
    this.scene.height = SH;
    this.sg = this.scene.getContext('2d', { willReadFrequently: true })!;
    this.sg.imageSmoothingEnabled = false;
  }

  private drawShot(state: SimState, frame: BriefFrame, reduced: boolean): { focusX: number } {
    const g = this.sg;
    const t = frame.t;
    const shot = frame.shot;
    const drift = reduced ? 0 : Math.round(Math.sin(frame.shotT * 0.5) * 2 + Math.min(frame.shotT, 8) * (shot === 'wide' ? 0.35 : -0.25));
    const p: Pen = { g, ox: drift, oy: shot === 'wide' ? -18 : 0 };
    const emis: Emissive[] = [];
    const face = faceFor(frame, reduced);
    const flash = reduced ? 0 : flashAt(t);
    const lamp = lampFor(shot, t, reduced);
    g.fillStyle = C.ink;
    g.fillRect(0, 0, SW, SH);
    let focusX = 160;

    if (shot === 'close') {
      tentWall(p, -20, 0, SW + 20, 150);
      sandbags(p, -30, SW + 30, 164, 2);
      rect(p, -30, 150, SW + 60, 50, C.bag0);
      sandbags(p, -30, SW + 30, 214, 5);
      if (this.tutor) {
        // the drill room: a hung helmet and a crate, the general off to the left of the slate
        rect(p, 8, 18, 26, 4, C.wood2);
        rect(p, 11, 22, 20, 14, C.can2);
        rect(p, 9, 20, 24, 6, C.can1);
        dither(p, 11, 26, 20, 10, C.can2, C.can0, 0.45);
        rect(p, 250, 122, 56, 30, C.wood1);
        rect(p, 250, 122, 56, 1, C.wood3);
        rect(p, 250, 136, 56, 1, C.wood0);
        hangLamp(p, lamp);
        generalBust(p, TUT_BUST_X - drift * 0.4, 36, face, emis);
        focusX = 120;
      } else {
        // the map board, a sliver of it, left
        rect(p, -6, 28, 74, 96, C.wood1);
        rect(p, -6, 28, 74, 1, C.wood3);
        rect(p, -2, 33, 66, 86, C.paper1);
        dither(p, -2, 33, 66, 86, C.paper1, C.paper0, 0.2);
        for (let i = 0; i < 4; i++) {
          pinAt(p, 10 + i * 13, 52 + ((i * 29) % 46), i === 2 ? 'obj' : 'exit', t, false, 0);
        }
        line(p, 10, 52, 36, 98, '#d8c8b0', 1);
        // radio set and a hung helmet, right
        radioSet(p, 262, 96, t, emis, reduced);
        rect(p, 280, 18, 26, 4, C.wood2);
        rect(p, 283, 22, 20, 14, C.can2);
        rect(p, 281, 20, 24, 6, C.can1);
        dither(p, 283, 26, 20, 10, C.can2, C.can0, 0.45);
        hangLamp(p, lamp);
        generalBust(p, 160 - drift * 0.4, 36, face, emis);
        focusX = 175;
      }
    } else if (shot === 'map') {
      rect(p, 0, 0, SW, SH, C.can1);
      tentWall(p, -20, 0, SW + 20, 28);
      const bh = 196;
      const probe = drawBoard({ g: this.probeCtx(), ox: 0, oy: 0 }, state, 18, 0, 284, bh, t, true, reduced);
      const goal = this.targetOf(probe, frame);
      const want = Math.max(0, Math.min(bh - 112, goal.y - 64));
      const k = reduced ? 1 : smooth(frame.shotT / 1.8);
      const pan = Math.round(want * k);
      p.oy = 26 - pan;
      const view = drawBoard(p, state, 18, 0, 284, bh, t, true, reduced);
      this.pointer(p, view, frame, emis, reduced);
      hangLamp(p, lamp);
      focusX = 160;
    } else {
      tentWall(p, -20, 0, SW + 20, 126);
      rect(p, 0, 0, SW, 3, C.can0);
      // tent ridge pole and the open flap onto the night
      rect(p, 8, 28, 52, 94, '#05080a');
      const sky = flash > 0 ? ['#2a3a40', '#46585c', '#6a7a76'] : ['#06090b', '#0a1214', '#0e1a1a'];
      for (let j = 0; j < 4; j++) rect(p, 10, 30 + j * 12, 48, 12, sky[Math.min(2, j)]!);
      dither(p, 10, 42, 48, 4, sky[0]!, sky[1]!, 0.5);
      for (let x = 10; x < 58; x += 5) {
        const th = 14 + Math.floor(hash2(x, 40) * 12);
        rect(p, x, 100 - th, 4, th, flash > 0 ? '#101a14' : '#04070a');
        rect(p, x - 2, 100 - th + 5, 8, 3, flash > 0 ? '#101a14' : '#04070a');
      }
      rect(p, 8, 28, 4, 94, C.can0);
      for (let i = 0; i < 30; i++) rect(p, 8 + Math.floor(i * 0.9), 28 + i * 3, 3, 3, C.can2);
      rect(p, 56, 28, 4, 94, C.can0);
      sandbags(p, -30, SW + 30, 150, 3);
      rect(p, 0, 148, SW, 4, C.bag0);
      floorBoards(p, 146);
      // map table with the board standing on it
      rect(p, 86, 120, 160, 6, C.wood2);
      rect(p, 86, 120, 160, 1, C.wood3);
      rect(p, 86, 126, 160, 2, C.wood0);
      rect(p, 92, 128, 5, 26, C.wood1);
      rect(p, 236, 128, 5, 26, C.wood1);
      rect(p, 100, 130, 130, 1, C.wood0);
      const bw = 118;
      const bh = 76;
      const bx = 107;
      const by = 40;
      rect(p, bx + 20, by + bh + 5, 4, 8, C.wood1);
      rect(p, bx + bw - 24, by + bh + 5, 4, 8, C.wood1);
      const view = drawBoard(p, state, bx, by, bw, bh, t, false, reduced);
      // table clutter: a tin mug, a pencil, a folded map
      rect(p, 214, 112, 8, 8, C.steel2);
      rect(p, 214, 112, 8, 1, C.steel3);
      rect(p, 216, 113, 4, 2, '#2a1a10');
      rect(p, 128, 117, 24, 3, C.paper2);
      rect(p, 128, 117, 24, 1, C.paper3);
      rect(p, 62, 124, 50, 26, C.wood1);
      rect(p, 62, 124, 50, 1, C.wood3);
      rect(p, 64, 150, 4, 6, C.wood0);
      rect(p, 106, 150, 4, 6, C.wood0);
      radioSet(p, 64, 96, t, emis, reduced);
      radioman(p, 88, 163, t, emis, reduced);
      hangLamp(p, lamp);
      const tgt = this.targetOf(view, frame);
      generalFull(p, 268, 164, face, frame.lineIdx >= 1 ? { x: Math.round(tgt.x), y: Math.round(tgt.y) } : null, emis, frame);
      focusX = 190;
    }

    lightPass(g, lamp, t, flash, frame.shotT < 0.1 ? 0.55 : 1, reduced);

    // everything that gives off its own light goes on after the lamp
    for (const e of emis) {
      g.fillStyle = e.c;
      g.fillRect(Math.round(e.x + p.ox), Math.round(e.y + p.oy), e.w, e.h);
    }
    lampGlow(g, lamp, reduced);
    if (shot === 'close') {
      smoke(p, (this.tutor ? TUT_BUST_X : 160) + 46 + 2, 36 + 70 + 3, t, 70, 9, reduced);
    } else if (shot === 'wide') {
      smoke(p, 270 - 12, 162 - 62 + 11, t, 36, 5, reduced);
    }
    return { focusX };
  }

  private probe: CanvasRenderingContext2D | null = null;
  private probeCtx(): CanvasRenderingContext2D {
    if (!this.probe) {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 1;
      this.probe = c.getContext('2d')!;
    }
    return this.probe;
  }

  private targetOf(view: BoardView, frame: BriefFrame): { x: number; y: number } {
    const objs = view.pins.filter((q) => q.spec.kind === 'obj');
    const n = Math.max(1, objs.length);
    const pick = objs[Math.floor(frame.shotT / 1.5 + frame.lineIdx) % n] ?? view.pins[0]!;
    return { x: pick.px, y: pick.py };
  }

  private pointer(board: Pen, view: BoardView, frame: BriefFrame, emis: Emissive[], reduced: boolean): void {
    const p: Pen = { g: board.g, ox: board.ox, oy: 0 };
    const t0 = this.targetOf(view, frame);
    const tgt = { x: t0.x, y: t0.y + board.oy };
    const k = reduced ? 1 : smooth(frame.shotT / 1.3);
    const rest = { x: 330, y: 200 };
    const tap = frame.speaking && !reduced ? Math.abs(Math.sin(frame.t * 3.1)) * 3 : 0;
    const tx = rest.x + (tgt.x + 3 - rest.x) * k;
    const ty = rest.y + (tgt.y + 3 - rest.y) * k - tap;
    // dowel, sleeve, hand
    line(p, 296, 184, Math.round(tx), Math.round(ty), C.wood1, 3);
    line(p, 296, 183, Math.round(tx), Math.round(ty) - 1, C.wood3, 1);
    rect(p, Math.round(tx) - 1, Math.round(ty) - 1, 3, 3, C.steel3);
    for (let j = 0; j < 40; j++) {
      const w = 34 + j;
      rect(p, 296 - Math.round(w * 0.35), 176 + j, Math.round(w * 0.6) + 40, 1, j % 5 === 0 ? C.can3 : C.can2);
    }
    rect(p, 282, 170, 22, 14, C.skin2);
    rect(p, 282, 170, 22, 2, C.skin3);
    rect(p, 282, 182, 22, 2, C.skin1);
    for (let i = 0; i < 4; i++) rect(p, 281 + i * 5, 168, 4, 4, C.skin2);
    rect(p, 281, 167, 20, 1, C.skin1);
    // the cigar between two fingers
    rect(p, 270, 176, 14, 3, '#7e5a30');
    emis.push({ x: 268, y: 176, w: 3, h: 3, c: '#ff8a30' });
  }

  private art: HTMLCanvasElement | null = null;

  /** The drill: the general in the tent, a pencil sketch on a slate beside him, his line typed below. */
  renderTutorial(g: CanvasRenderingContext2D, w: number, h: number, state: SimState, rects: HitRect[], touch: boolean, reduced: boolean): void {
    const tut = state.tut;
    if (!tut) return;
    const asking = tut.phase === 'ask';
    const page = tut.pages[tut.page]!;
    const typed = asking ? 0 : tutTyped(tut);
    const text = asking ? 'Short drill on how to play this version.' : page.text;
    const shown = asking ? Math.min(text.length, Math.floor(tut.t * 40)) : typed;
    const frame: BriefFrame = {
      t: tut.t + (asking ? 0 : tut.page * 3.7),
      shot: 'close',
      lineIdx: asking ? 0 : tut.page,
      typed: text.slice(0, shown),
      full: text,
      speaking: shown < text.length,
      fade: Math.min(1, tut.t / 0.4),
      shotT: tut.t,
      lineT: tut.pageT,
      amp: -1,
    };
    this.tutor = true;
    const { focusX } = this.drawShot(state, frame, reduced);
    this.tutor = false;

    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    const L = layoutScene(w, h, focusX);
    g.imageSmoothingEnabled = false;
    g.drawImage(this.scene, L.sx, L.sy, L.srcW, L.srcH, L.dx, L.dy, L.dw, L.dh);
    const sc = w >= 380 ? 2 : 1;
    const sh = PAL.textShadow;
    const pad = 6 * sc;
    const maxChars = Math.max(16, Math.floor((w - pad * 2) / (CHAR_W * sc)));
    const lines = wrapText(frame.full, maxChars);
    const lh = (GLYPH_H + 5) * sc;
    const btnH = 14 * sc;
    const boxH = lines.length * lh + 9 * sc + 8 * sc + (asking ? 0 : btnH + 4 * sc);
    const boxY = h - boxH - 2;

    if (!asking) {
      if (!this.art) {
        this.art = document.createElement('canvas');
        this.art.width = ART_W;
        this.art.height = ART_H;
      }
      const ag = this.art.getContext('2d')!;
      ag.imageSmoothingEnabled = false;
      drawTutArt(ag, page.art, reduced ? 0 : tut.pageT);
      const k = L.portrait ? Math.max(1, Math.min(2, Math.floor((w - 8) / ART_W))) : Math.max(1, Math.round(L.k));
      const aw = ART_W * k;
      const ah = ART_H * k;
      const ax = L.portrait ? Math.floor((w - aw) / 2) : Math.min(w - aw - 6, L.dx + Math.round((172 - L.sx) * L.k));
      const ay = L.portrait ? Math.max(2, Math.min(boxY - ah - 14, L.dy + L.dh + 2)) : Math.max(14, Math.min(boxY - ah - 4, L.dy + Math.round(26 * L.k)));
      g.fillStyle = '#2a1a10';
      g.fillRect(ax - 2, ay - 2, aw + 4, ah + 4);
      g.drawImage(this.art, ax, ay, aw, ah);
      drawText(g, page.head, ax, ay - 11, PAL.amber, 1, sh);
    }

    // the general's line
    g.fillStyle = 'rgba(6,4,3,0.82)';
    g.fillRect(0, boxY, w, boxH);
    g.fillStyle = 'rgba(138,70,39,0.9)';
    g.fillRect(0, boxY, w, 1);
    const tagY = boxY + 4 * sc;
    g.fillStyle = PAL.amber;
    g.fillRect(pad, tagY + 1, 2 * sc, (GLYPH_H - 2) * sc);
    drawText(g, 'GENERAL', pad + 4 * sc, tagY, PAL.amber, 1, sh);
    if (!asking) {
      const n = `${tut.page + 1}/${tut.pages.length}`;
      drawText(g, n, w - pad - textWidth(n, 1), tagY, PAL.textDim, 1, sh);
    }
    let left = frame.typed.length;
    let cx = pad;
    let cy = tagY + 9 * sc;
    lines.forEach((ln, i) => {
      const part = ln.slice(0, Math.max(0, Math.min(ln.length, left)));
      const y = tagY + 9 * sc + i * lh;
      if (part.length) {
        drawTextOutlined(g, part, pad, y, PAL.text, sc, sh);
        cx = pad + textWidth(part, sc) + 2 * sc;
        cy = y;
      }
      left -= ln.length + 1;
    });
    if (frame.speaking || Math.floor(tut.t * 2) % 2 === 0) {
      g.fillStyle = PAL.amber;
      g.globalAlpha = 0.8;
      g.fillRect(cx, cy + (GLYPH_H - 2) * sc, 4 * sc, 2 * sc);
      g.globalAlpha = 1;
    }

    const btn = (label: string, x: number, y: number, bw: number, bh: number, id: number, on: boolean): void => {
      g.fillStyle = on ? '#8a4a1a' : '#4a2c18';
      g.fillRect(x, y, bw, bh);
      g.fillStyle = on ? '#e0a850' : '#7a5a38';
      g.fillRect(x, y, bw, 1);
      g.fillRect(x, y + bh - 1, bw, 1);
      g.fillRect(x, y, 1, bh);
      g.fillRect(x + bw - 1, y, 1, bh);
      drawText(g, label, x + Math.floor((bw - textWidth(label, sc)) / 2), y + Math.floor((bh - GLYPH_H * sc) / 2), on ? '#fbe8c0' : PAL.text, sc, sh);
      rects.push({ idx: id, x, y, w: bw, h: bh });
    };

    if (asking) {
      const bw = 78 * sc;
      const bh = 16 * sc;
      const qw = Math.min(w - 12, 200 * sc);
      const qh = 24 * sc + bh + 14 * sc;
      const qx = Math.floor((w - qw) / 2);
      const qy = Math.max(4, boxY - qh - 8);
      g.fillStyle = 'rgba(10,6,4,0.9)';
      g.fillRect(qx, qy, qw, qh);
      g.fillStyle = PAL.amber;
      g.fillRect(qx, qy, qw, 1);
      g.fillRect(qx, qy + qh - 1, qw, 1);
      g.fillRect(qx, qy, 1, qh);
      g.fillRect(qx + qw - 1, qy, 1, qh);
      const q = 'WATCH TUTORIAL?';
      const qs = textWidth(q, sc * 2) > qw - 8 ? sc : sc * 2;
      drawTextOutlined(g, q, Math.floor((w - textWidth(q, qs)) / 2), qy + 6 * sc, PAL.lantern, qs, sh);
      const gap = 8 * sc;
      const bx = Math.floor((w - (bw * 2 + gap)) / 2);
      btn('YES', bx, qy + 24 * sc, bw, bh, TUT_YES, tut.sel === 0);
      btn('NO (SKIP)', bx + bw + gap, qy + 24 * sc, bw, bh, TUT_NO, tut.sel === 1);
      const hint = touch ? 'TAP A BUTTON' : 'Y / N  OR  A D THEN ENTER';
      drawText(g, hint, Math.floor((w - textWidth(hint, 1)) / 2), qy + qh - 9 * sc, PAL.textDim, 1, sh);
    } else {
      const by = boxY + boxH - btnH - 3 * sc;
      const last = tut.page >= tut.pages.length - 1;
      const bw = 60 * sc;
      btn('BACK', pad, by, bw, btnH, TUT_BACK, tut.page > 0);
      btn('SKIP ALL', Math.floor((w - bw) / 2), by, bw, btnH, TUT_SKIP, true);
      btn(last ? 'DONE' : 'NEXT', w - pad - bw, by, bw, btnH, TUT_NEXT, true);
    }
  }

  render(g: CanvasRenderingContext2D, w: number, h: number, state: SimState, touch: boolean, reduced: boolean): void {
    const id = state.mission!.id;
    const frame = briefAt(id, state.sceneT);
    const { focusX } = this.drawShot(state, frame, reduced);

    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    const L = layoutScene(w, h, focusX);
    const { portrait, dx, dy, dw, dh, bar } = L;
    g.imageSmoothingEnabled = false;
    g.drawImage(this.scene, L.sx, L.sy, L.srcW, L.srcH, dx, dy, dw, dh);
    g.fillStyle = '#000';
    if (bar > 0) {
      g.fillRect(0, dy, w, bar);
      g.fillRect(0, dy + dh - bar, w, bar);
    }

    const sc = w >= 380 ? 2 : 1;
    const sh = PAL.textShadow;
    // slate: where we are, and who is speaking
    const def = missionDef(state.mission!.id);
    const ty = portrait ? Math.max(2, dy - 22) : 1;
    drawText(g, `${def.unit}  ${def.dtg}`, 6, ty, PAL.textDim, 1, sh);
    drawText(g, `OBJ: ${def.name}  GRID ${def.grid}`, 6, ty + 9, PAL.text, 1, sh);

    drawSubtitle(g, frame, { w, portrait, dy, dh, bar, sc });

    const skip = touch ? 'TAP: SKIP' : 'ANY KEY: SKIP';
    if (state.sceneT > 0.8) drawText(g, skip, w - textWidth(skip, 1) - 6, h - 12, PAL.textDim, 1, sh);

    if (frame.fade < 1) {
      g.fillStyle = `rgba(0,0,0,${(1 - frame.fade).toFixed(2)})`;
      g.fillRect(0, 0, w, h);
    }
  }
}

function hangLamp(p: Pen, lamp: Lamp): void {
  drawLamp(p, Math.round(lamp.x), Math.round(lamp.y), Math.round(lamp.topX), -4);
}
