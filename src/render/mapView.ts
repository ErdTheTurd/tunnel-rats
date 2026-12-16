import { MARK_KINDS, MARK_NAME, coverCount } from '../game/maps';
import { MAP_LEVEL, MAP_SHEET, MARK_PICK, PACK_CLOSE, PACK_USE } from '../game/sim';
import { count } from '../game/items';
import type { MarkKind, SimState } from '../game/types';
import { CHAR_W, drawText, textWidth, wrapText } from './font';
import { PAL } from './palette';

export interface HitRect {
  idx: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

const GLYPHS: Record<MarkKind, string[]> = {
  sign: ['#####', '#...#', '#.#.#', '#...#', '#####'],
  dead: ['#####', '..#..', '..#..', '..#..', '..#..'],
  fork: ['#...#', '.#.#.', '..#..', '..#..', '..#..'],
  trap: ['..#..', '..#..', '..#..', '.....', '..#..'],
  water: ['..#..', '.###.', '#####', '#####', '.###.'],
  exit: ['..#..', '.##..', '#####', '.##..', '..#..'],
  aid: ['..#..', '..#..', '#####', '..#..', '..#..'],
  door: ['#####', '#.#.#', '#####', '#.#.#', '#####'],
};
const INK: Record<MarkKind, string> = {
  sign: '#2a1a12',
  dead: '#2a1a12',
  fork: '#2a1a12',
  trap: '#a02a1a',
  water: '#2a4a6a',
  exit: '#2a5a28',
  aid: '#a02a1a',
  door: '#2a1a12',
};

function glyph(g: CanvasRenderingContext2D, kind: MarkKind, x: number, y: number, sc = 1): void {
  g.fillStyle = INK[kind];
  GLYPHS[kind].forEach((row, j) => {
    for (let i = 0; i < 5; i++) if (row[i] === '#') g.fillRect(x + i * sc, y + j * sc, sc, sc);
  });
}

function hand(g: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1, bottom: number): void {
  const sx = (px: number, pw: number): number => (dir > 0 ? x + px : x - px - pw);
  g.fillStyle = '#4a4a28';
  g.fillRect(sx(8, 30), y + 16, 30, bottom - y);
  g.fillStyle = '#34341c';
  g.fillRect(sx(8, 3), y + 16, 3, bottom - y);
  g.fillRect(sx(20, 2), y + 22, 2, bottom - y);
  g.fillStyle = '#c99a72';
  g.fillRect(sx(0, 22), y + 2, 22, 16);
  g.fillStyle = '#e0b48c';
  g.fillRect(sx(0, 22), y + 2, 22, 2);
  g.fillStyle = '#9a6a4a';
  g.fillRect(sx(0, 22), y + 16, 22, 2);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = '#c99a72';
    g.fillRect(sx(i * 5 + 1, 4), y - 5 + (i % 2), 4, 9);
    g.fillStyle = '#9a6a4a';
    g.fillRect(sx(i * 5 + 1, 4), y + 2, 4, 1);
  }
  g.fillStyle = '#c99a72';
  g.fillRect(sx(18, 7), y + 8, 7, 5);
}

/** The held sheet, first person: dimmed tunnel behind it, a creased parchment, ink walls, marks and a legend strip. */
export function drawMapSheet(g: CanvasRenderingContext2D, w: number, h: number, state: SimState, now: number, rects: HitRect[], touch: boolean): void {
  const p = state.player;
  const sheet = p.sheets[Math.max(0, Math.min(p.sheets.length - 1, state.mapSel))];
  g.fillStyle = 'rgba(6,3,2,0.7)';
  g.fillRect(0, 0, w, h);
  if (!sheet) return;
  const level = Math.max(0, Math.min(state.levels.length - 1, state.mapLevel));
  const m = state.levels[level]!;
  const footH = 38;
  const sx0 = 5;
  const sy0 = 4;
  const sw = w - 10;
  const sh = h - footH - sy0;
  g.fillStyle = '#6b5030';
  g.fillRect(sx0 - 1, sy0 - 1, sw + 2, sh + 2);
  g.fillStyle = '#b8985a';
  g.fillRect(sx0, sy0, sw, sh);
  for (let i = 0; i < 90; i++) {
    const hx = (Math.sin(i * 91.7) * 43758.5453) % 1;
    const hy = (Math.sin(i * 17.3 + 5) * 24634.6345) % 1;
    g.fillStyle = i % 3 ? '#b09050' : '#c4a468';
    g.fillRect(sx0 + Math.abs(hx) * (sw - 2), sy0 + Math.abs(hy) * (sh - 2), 2 + (i % 4), 1);
  }
  g.fillStyle = '#9a7c44';
  g.fillRect(sx0, sy0 + Math.floor(sh / 2), sw, 1);
  g.fillRect(sx0 + Math.floor(sw / 2), sy0, 1, sh);

  const head = `MAP ${state.mapSel + 1}/${p.sheets.length}  LEVEL ${level + 1}${sheet.live ? '  LIVE' : ''}  ${Math.round((coverCount(sheet) / Math.max(1, state.levels.reduce((a, l) => a + l.width * l.height, 0))) * 100)}%`;
  drawText(g, head, sx0 + 4, sy0 + 3, '#2a1a12', 1, null);
  rects.push({ idx: MAP_LEVEL, x: sx0, y: sy0, w: sw, h: 12 });

  const topY = sy0 + 14;
  const cs = Math.max(1, Math.min(Math.floor((sw - 8) / m.width), Math.floor((sh - 18) / m.height)));
  const ox = sx0 + Math.floor((sw - m.width * cs) / 2);
  const oy = topY + Math.floor((sh - 16 - m.height * cs) / 2);
  const cov = sheet.cover[level]!;
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      const i = y * m.width + x;
      if (!cov[i]) continue;
      const k = m.cells[i];
      let c: string;
      if (k === 'wall') c = (m.wallTex[i] ?? 0) === 15 ? '#4a3220' : '#5a3c24';
      else if (k === 'exit') c = '#7aa060';
      else if (m.doorGrid[i]! >= 0) c = '#a8642c';
      else c = '#e8d8a8';
      g.fillStyle = c;
      g.fillRect(ox + x * cs, oy + y * cs, cs, cs);
    }
  }
  for (const s of m.shafts) {
    if (!cov[s.y * m.width + s.x]) continue;
    g.fillStyle = '#fffbe0';
    g.fillRect(ox + s.x * cs, oy + s.y * cs, Math.max(2, cs), Math.max(2, cs));
  }
  for (const mk of sheet.marks) {
    if (mk.level !== level) continue;
    const gs = cs >= 6 ? 1 : 1;
    glyph(g, mk.kind, Math.round(ox + mk.x * cs - 2 * gs), Math.round(oy + mk.y * cs - 2 * gs), gs);
  }
  if (level === state.map.level) {
    const blink = Math.floor(now / 350) % 2 === 0;
    const cx = ox + p.x * cs;
    const cy = oy + p.y * cs;
    g.fillStyle = blink ? '#d83a1a' : '#8a2412';
    g.fillRect(Math.round(cx) - 1, Math.round(cy) - 1, 3, 3);
    g.fillStyle = '#2a1a12';
    g.fillRect(Math.round(cx + Math.cos(p.angle) * 3), Math.round(cy + Math.sin(p.angle) * 3), 1, 1);
    g.fillRect(Math.round(cx + Math.cos(p.angle) * 5), Math.round(cy + Math.sin(p.angle) * 5), 1, 1);
  }
  rects.push({ idx: MAP_SHEET, x: sx0, y: topY, w: sw, h: sh - 14 });

  // close
  const cx0 = sx0 + sw - 14;
  g.fillStyle = '#6a3a1a';
  g.fillRect(cx0, sy0 + 2, 11, 10);
  drawText(g, 'X', cx0 + 3, sy0 + 3, '#fbe8c0', 1, null);
  rects.push({ idx: PACK_CLOSE, x: cx0 - 3, y: sy0, w: 17, h: 14 });

  // legend strip
  const ly = h - footH + 2;
  const slot = 13;
  const lx = Math.floor((w - slot * MARK_KINDS.length) / 2) - 24;
  g.fillStyle = 'rgba(16,9,6,0.82)';
  g.fillRect(0, ly - 2, w, footH);
  MARK_KINDS.forEach((k, i) => {
    const x = lx + i * slot;
    const sel = i === state.markSel;
    g.fillStyle = sel ? '#e8d8a8' : '#b8985a';
    g.fillRect(x, ly, 11, 11);
    if (sel) {
      g.fillStyle = '#d8a850';
      g.fillRect(x - 1, ly - 1, 13, 1);
      g.fillRect(x - 1, ly + 11, 13, 1);
      g.fillRect(x - 1, ly - 1, 1, 13);
      g.fillRect(x + 11, ly - 1, 1, 13);
    }
    glyph(g, k, x + 3, ly + 3);
    rects.push({ idx: MARK_PICK + i, x, y: ly, w: 11, h: 11 });
  });
  const bx = lx + slot * MARK_KINDS.length + 4;
  const have = count(p, 'charcoal') > 0;
  const label = have ? 'MARK' : 'NO PENCIL';
  const bw = textWidth(label, 1) + 12;
  g.fillStyle = have ? '#6a3a1a' : '#3a2a20';
  g.fillRect(bx, ly, bw, 11);
  drawText(g, label, bx + 6, ly + 2, have ? '#fbe8c0' : PAL.textDim, 1, PAL.textShadow);
  rects.push({ idx: PACK_USE, x: bx, y: ly, w: bw, h: 13 });
  const name = MARK_NAME[MARK_KINDS[state.markSel]!];
  drawText(g, name, Math.floor((w - textWidth(name, 1)) / 2), ly + 14, PAL.lantern, 1, PAL.textShadow);
  const say = state.message && state.messageT > 0;
  const hint = say ? state.message! : touch ? 'TAP MARK TO PLACE' : 'A D TYPE  E MARK  G ERASE  W S LEVEL  Q NEXT  N CLOSE';
  const hl = wrapText(hint, Math.floor((w - 90) / CHAR_W))[0] ?? '';
  drawText(g, hl, Math.floor((w - textWidth(hl, 1)) / 2), ly + 25, say ? PAL.amber : PAL.textDim, 1, PAL.textShadow);

  hand(g, 4, sy0 + sh - 14, 1, h);
  hand(g, w - 4, sy0 + sh - 14, -1, h);
}
