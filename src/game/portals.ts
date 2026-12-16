import { farFrom, inTrapRoom, nearFixture, reachable, roomAt, type Avoid } from './extras';
import { shuffle } from './rng';
import { diggable } from './terrain';
import type { Portal, SimState, TunnelMap, Xform } from './types';

export const IDENTITY: Xform = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export function applyX(t: Xform, x: number, y: number): [number, number] {
  return [t.a * x + t.b * y + t.tx, t.c * x + t.d * y + t.ty];
}

/** The transform that applies `inner` first, then `outer`. */
export function composeX(outer: Xform, inner: Xform): Xform {
  return {
    a: outer.a * inner.a + outer.b * inner.c,
    b: outer.a * inner.b + outer.b * inner.d,
    c: outer.c * inner.a + outer.d * inner.c,
    d: outer.c * inner.b + outer.d * inner.d,
    tx: outer.a * inner.tx + outer.b * inner.ty + outer.tx,
    ty: outer.c * inner.tx + outer.d * inner.ty + outer.ty,
  };
}

/** Quarter turns that carry direction (ax, ay) onto (bx, by), or -1. */
function turnsBetween(ax: number, ay: number, bx: number, by: number): number {
  let x = ax;
  let y = ay;
  for (let k = 0; k < 4; k++) {
    if (x === bx && y === by) return k;
    [x, y] = [-y, x];
  }
  return -1;
}

function rotation(k: number): { a: number; b: number; c: number; d: number } {
  const [a, b, c, d] = [[1, 0, 0, 1], [0, -1, 1, 0], [-1, 0, 0, -1], [0, 1, -1, 0]][k % 4]!;
  return { a: a!, b: b!, c: c!, d: d! };
}

/** Maps the wall cell (wx, wy) onto the open cell (bx, by), turning direction `da` into `-db`. */
export function linkXform(wx: number, wy: number, da: readonly [number, number], bx: number, by: number, db: readonly [number, number]): { t: Xform; turn: number } | null {
  const k = turnsBetween(da[0], da[1], -db[0], -db[1]);
  if (k < 0) return null;
  const r = rotation(k);
  const ca = [wx + 0.5, wy + 0.5];
  const cb = [bx + 0.5, by + 0.5];
  return {
    t: { ...r, tx: cb[0]! - (r.a * ca[0]! + r.b * ca[1]!), ty: cb[1]! - (r.c * ca[0]! + r.d * ca[1]!) },
    turn: (k * Math.PI) / 2,
  };
}

interface DeadEnd {
  ax: number;
  ay: number;
  wx: number;
  wy: number;
  dx: number;
  dy: number;
  i: number;
}

/** A two-cell stub can be cut into solid rock from (cx, cy) heading (dx, dy), with its end wall still shut. */
function stubFits(m: TunnelMap, cx: number, cy: number, dx: number, dy: number, wallAt: (x: number, y: number) => boolean): boolean {
  const px = -dy;
  const py = dx;
  for (let n = 1; n <= 3; n++) {
    const x = cx + dx * n;
    const y = cy + dy * n;
    if (!wallAt(x, y) || m.doorGrid[y * m.width + x]! >= 0 || m.portalAt[y * m.width + x]! >= 0) return false;
    if (m.digs.some((d) => d.x === x && d.y === y)) return false;
    if (n < 3 && (!wallAt(x + px, y + py) || !wallAt(x - px, y - py))) return false;
    if (n === 3 && (!wallAt(x + px, y + py) || !wallAt(x - px, y - py) || !wallAt(x + dx, y + dy))) return false;
  }
  return !m.items.some((it) => Math.hypot(it.x - (cx + dx * 1.5 + 0.5), it.y - (cy + dy * 1.5 + 0.5)) < 1.6);
}

/**
 * Pairs of dead ends whose end walls are really mouths of each other's tunnels. Walking or looking into one
 * carries on down the other. Only dead ends are used, so the real map is never cut, only joined.
 */
export function seedPortals(state: SimState, rng: () => number, from: Int16Array[], avoid: Avoid[]): void {
  for (const m of state.levels) {
    m.portals = [];
    m.portalAt.fill(-1);
    const w = m.width;
    const ends: DeadEnd[] = [];
    const wallAt = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < m.height && m.cells[y * w + x] === 'wall';
    for (const i of reachable(m, from[m.level]!)) {
      const cx = i % w;
      const cy = (i / w) | 0;
      if (from[m.level]![i]! < 6) continue;
      if (roomAt(m, cx, cy) || nearFixture(m, cx, cy, 2) || inTrapRoom(m, cx, cy, 2)) continue;
      if (!farFrom(avoid, m.level, cx + 0.5, cy + 0.5, 4)) continue;
      if (m.cells[i] !== 'floor' || m.doorGrid[i]! >= 0) continue;
      for (const [dx, dy] of DIRS) {
        const ax = cx + dx * 2;
        const ay = cy + dy * 2;
        const wx = cx + dx * 3;
        const wy = cy + dy * 3;
        if (!stubFits(m, cx, cy, dx, dy, wallAt) || !diggable(m, wx, wy)) continue;
        if (m.secrets[wy * w + wx] || m.hard[wy * w + wx]) continue;
        if (m.digs.some((d) => Math.abs(d.x - wx) <= 2 && Math.abs(d.y - wy) <= 2)) continue;
        ends.push({ ax, ay, wx, wy, dx, dy, i });
      }
    }
    const pool = shuffle(rng, ends);
    const wantPairs = 2;
    for (let n = 0; n < wantPairs; n++) {
      const a = pool.shift();
      if (!a) break;
      const k = pool.findIndex((b) => {
        if (Math.hypot(a.ax - b.ax, a.ay - b.ay) < 6) return false;
        if (Math.abs(m.floorZ[a.i]! - m.floorZ[b.i]!) > 0.18 || Math.abs(m.ceilZ[a.i]! - m.ceilZ[b.i]!) > 0.3) return false;
        return from[m.level]![a.i]! !== from[m.level]![b.i]!;
      });
      if (k < 0) continue;
      const b = pool.splice(k, 1)[0]!;
      if (!stubFits(m, a.i % w, (a.i / w) | 0, a.dx, a.dy, wallAt) || !stubFits(m, b.i % w, (b.i / w) | 0, b.dx, b.dy, wallAt)) continue;
      const ab = linkXform(a.wx, a.wy, [a.dx, a.dy], b.ax, b.ay, [b.dx, b.dy]);
      const ba = linkXform(b.wx, b.wy, [b.dx, b.dy], a.ax, a.ay, [a.dx, a.dy]);
      if (!ab || !ba) continue;
      const pa: Portal = { x: a.wx, y: a.wy, t: ab.t, turn: ab.turn };
      const pb: Portal = { x: b.wx, y: b.wy, t: ba.t, turn: ba.turn };
      for (const e of [a, b]) {
        const c = e.i;
        for (const n of [1, 2]) {
          const j = ((e.ay - e.dy * (2 - n)) * w) + (e.ax - e.dx * (2 - n));
          m.cells[j] = 'floor';
          m.floorZ[j] = m.floorZ[c]!;
          m.ceilZ[j] = m.ceilZ[c]!;
          m.wallTex[j] = 0;
        }
      }
      m.portals.push(pa, pb);
      m.portalAt[a.wy * w + a.wx] = m.portals.length - 2;
      m.portalAt[b.wy * w + b.wx] = m.portals.length - 1;
    }
  }
}

/** Pairs of open cells the portals join (the dead end and the cell it opens onto), for route checks. */
export function portalEdges(m: TunnelMap): [number, number][] {
  const out: [number, number][] = [];
  for (const p of m.portals) {
    const [cx, cy] = applyX(p.t, p.x + 0.5, p.y + 0.5);
    const to = Math.floor(cy) * m.width + Math.floor(cx);
    for (const [dx, dy] of DIRS) {
      const j = (p.y + dy) * m.width + p.x + dx;
      if (m.cells[j] !== 'wall') out.push([j, to]);
    }
  }
  return out;
}

/** Walks the plain map plus the portal joins, from a cell: which cells can be reached. */
export function reachWithPortals(m: TunnelMap, sx: number, sy: number): Uint8Array {
  const seen = new Uint8Array(m.width * m.height);
  const edges = new Map<number, number[]>();
  for (const [a, b] of portalEdges(m)) {
    edges.set(a, [...(edges.get(a) ?? []), b]);
    edges.set(b, [...(edges.get(b) ?? []), a]);
  }
  const q = [sy * m.width + sx];
  seen[q[0]!] = 1;
  for (let h = 0; h < q.length; h++) {
    const i = q[h]!;
    const x = i % m.width;
    const y = (i / m.width) | 0;
    const next: number[] = [...(edges.get(i) ?? [])];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= m.width || ny >= m.height) continue;
      if (m.cells[ny * m.width + nx] !== 'wall') next.push(ny * m.width + nx);
    }
    for (const j of next) {
      if (seen[j]) continue;
      seen[j] = 1;
      q.push(j);
    }
  }
  return seen;
}
