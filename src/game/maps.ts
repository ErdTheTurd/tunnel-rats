import { bfsDistances } from './levels';
import { mulberry32 } from './rng';
import type { MapSheet, MarkKind, PlayerState, SimState, TunnelMap } from './types';

export const MARK_KINDS: MarkKind[] = ['sign', 'dead', 'fork', 'trap', 'water', 'exit', 'aid', 'door'];
export const MARK_NAME: Record<MarkKind, string> = {
  sign: 'SIGN',
  dead: 'DEAD END',
  fork: 'JUNCTION',
  trap: 'TRAP',
  water: 'WATER',
  exit: 'EXIT',
  aid: 'AID',
  door: 'DOOR',
};
export const MARK_LIMIT = 60;
const MARK_MIN_GAP = 0.9;

let sheetSeq = 1;

export function emptySheet(levels: TunnelMap[], live: boolean): MapSheet {
  return { id: sheetSeq++, cover: levels.map((m) => new Uint8Array(m.width * m.height)), marks: [], live };
}

/** Puts a sheet in the pack and keeps the item count in step with it. */
export function addSheet(p: PlayerState, sheet: MapSheet): void {
  p.sheets.push(sheet);
  p.inv.map = p.sheets.length;
}

export function dropSheet(p: PlayerState, index: number): void {
  p.sheets.splice(index, 1);
  if (p.sheets.length) p.inv.map = p.sheets.length;
  else delete p.inv.map;
}

export function coverCount(s: MapSheet): number {
  let n = 0;
  for (const c of s.cover) for (let i = 0; i < c.length; i++) if (c[i]) n++;
  return n;
}

export function resetSeen(state: SimState): void {
  state.player.seen = state.levels.map((m) => new Uint8Array(m.width * m.height));
}

function coverCell(sheet: MapSheet, level: number, i: number): void {
  sheet.cover[level]![i] = 1;
}

/** A found map: the part of the tunnels around two spots, as whoever drew it knew them. */
export function foundSheet(state: SimState, salt: number): MapSheet {
  const rng = mulberry32((state.runSeed ^ (salt * 2654435761)) >>> 0);
  const sheet = emptySheet(state.levels, false);
  for (const m of state.levels) {
    const floors: number[] = [];
    for (let i = 0; i < m.cells.length; i++) if (m.cells[i] === 'floor') floors.push(i);
    if (!floors.length) continue;
    const spots = m.level === 0 ? 2 : 1;
    for (let k = 0; k < spots; k++) {
      const c = floors[Math.floor(rng() * floors.length)]!;
      revealAround(m, sheet.cover[m.level]!, c % m.width, (c / m.width) | 0, 11 + Math.floor(rng() * 5));
    }
  }
  const exit = state.levels.flatMap((m) => m.cells.map((c, i) => ({ c, i, m }))).find((q) => q.c === 'exit');
  if (exit && rng() < 0.5) {
    const m = exit.m;
    revealAround(m, sheet.cover[m.level]!, exit.i % m.width, (exit.i / m.width) | 0, 6);
  }
  return sheet;
}

/** Marks every cell within a walk of n steps of (x, y), and the clay beside them. */
export function revealAround(m: TunnelMap, cover: Uint8Array, x: number, y: number, n: number): void {
  const d = bfsDistances(m, x, y, n);
  const w = m.width;
  for (let i = 0; i < d.length; i++) {
    if (d[i]! < 0) continue;
    const cx = i % w;
    const cy = (i / w) | 0;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < m.height) cover[ny * w + nx] = 1;
      }
    }
  }
}

export function mergeSheets(a: MapSheet, b: MapSheet): MapSheet {
  const out: MapSheet = {
    id: sheetSeq++,
    cover: a.cover.map((c, l) => {
      const o = new Uint8Array(c.length);
      const bc = b.cover[l]!;
      for (let i = 0; i < o.length; i++) o[i] = c[i] || bc[i] ? 1 : 0;
      return o;
    }),
    marks: [...a.marks],
    live: a.live || b.live,
  };
  for (const mk of b.marks) {
    if (!out.marks.some((q) => q.level === mk.level && q.kind === mk.kind && Math.hypot(q.x - mk.x, q.y - mk.y) < MARK_MIN_GAP)) out.marks.push(mk);
  }
  return out;
}

/** Merges two sheets in the pack: the held one with the next. The result replaces both. */
export function combineSheets(p: PlayerState, first: number): boolean {
  if (p.sheets.length < 2) return false;
  const i = Math.max(0, Math.min(p.sheets.length - 1, first));
  const j = (i + 1) % p.sheets.length;
  const merged = mergeSheets(p.sheets[i]!, p.sheets[j]!);
  const keep = p.sheets.filter((_, k) => k !== i && k !== j);
  p.sheets = keep;
  p.sheets.splice(Math.min(i, j), 0, merged);
  p.inv.map = p.sheets.length;
  return true;
}

/** Records what the player can see, so a made map can fill in as they go. */
export function updateSeen(state: SimState): void {
  const p = state.player;
  const m = state.map;
  const seen = p.seen[m.level];
  if (!seen) return;
  const w = m.width;
  const live = p.sheets.filter((s) => s.live);
  const mark = (cx: number, cy: number): void => {
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= m.height) continue;
        const i = ny * w + nx;
        if (seen[i]) continue;
        seen[i] = 1;
        for (const s of live) coverCell(s, m.level, i);
      }
    }
  };
  const px = Math.floor(p.x);
  const py = Math.floor(p.y);
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (m.cells[(py + oy) * w + px + ox] !== 'wall') mark(px + ox, py + oy);
  mark(px, py);
  // Sight down the beam: what the torch lights is what goes on the sheet.
  const reach = p.flashlightOn ? 6 + p.lightLevel : 2;
  for (const off of [0, -0.3, 0.3]) {
    const a = p.angle + off;
    const dx = Math.cos(a) * 0.4;
    const dy = Math.sin(a) * 0.4;
    let x = p.x;
    let y = p.y;
    for (let s = 0; s < reach / 0.4; s++) {
      x += dx;
      y += dy;
      const cx = Math.floor(x);
      const cy = Math.floor(y);
      if (cx < 0 || cy < 0 || cx >= w || cy >= m.height) break;
      if (m.cells[cy * w + cx] === 'wall') {
        mark(cx, cy);
        break;
      }
      mark(cx, cy);
    }
  }
}

/** Pencils a mark at the player's feet on a sheet. Returns a short line, or null if the sheet is full. */
export function placeMark(state: SimState, sheet: MapSheet, kind: MarkKind): string {
  const p = state.player;
  const level = state.map.level;
  const near = sheet.marks.findIndex((q) => q.level === level && Math.hypot(q.x - p.x, q.y - p.y) < MARK_MIN_GAP);
  if (near >= 0) sheet.marks.splice(near, 1);
  if (sheet.marks.length >= MARK_LIMIT) return 'SHEET IS FULL.';
  sheet.marks.push({ level, x: Math.round(p.x * 4) / 4, y: Math.round(p.y * 4) / 4, kind });
  const m = state.map;
  const i = Math.floor(p.y) * m.width + Math.floor(p.x);
  sheet.cover[level]![i] = 1;
  return `MARKED ${MARK_NAME[kind]}.`;
}

export function eraseMark(state: SimState, sheet: MapSheet): boolean {
  const p = state.player;
  const level = state.map.level;
  let best = -1;
  let bd = 1.6;
  sheet.marks.forEach((q, i) => {
    if (q.level !== level) return;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  if (best < 0) return false;
  sheet.marks.splice(best, 1);
  return true;
}
