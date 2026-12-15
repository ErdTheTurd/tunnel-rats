import { PLAYER_RADIUS, STEP_HEIGHT } from './constants';
import { floorAt, isSolid } from './map';
import type { Door, SimState, TunnelMap } from './types';

/** Samples per cell on each axis. The player is 0.36 wide, so 4 is fine enough to see a blocked doorway. */
const RES = 4;
const STEP = 1 / RES;
/** Highest rise a jump clears. */
const JUMP_RISE = 0.34;
const DOOR_REACH = 1.25;
const ITEM_REACH = 0.9;
const PROP_REACH = 1.2;
const OBJECT_REACH = 1.25;

export interface ReachReport {
  /** Rooms nothing can reach, as "level:id". */
  rooms: string[];
  exit: boolean;
  /** Objectives that cannot be reached, as "kind@level:x,y". */
  objectives: string[];
  /** Doors that no reachable position can open, as "level:x,y". */
  doors: string[];
}

type Grid = Uint8Array;

/** True when the player's body fits at a point: clear of clay, closed hatches and solid props. */
export function bodyFits(map: TunnelMap, x: number, y: number): boolean {
  const r = PLAYER_RADIUS;
  if (isSolid(map, x, y) || isSolid(map, x - r, y) || isSolid(map, x + r, y) || isSolid(map, x, y - r) || isSolid(map, x, y + r)) return false;
  for (const p of map.props) {
    if (p.solidR <= 0) continue;
    if (Math.hypot(p.x - x, p.y - y) < p.solidR + r - 1e-6) return false;
  }
  return true;
}

const wallFit = new Map<string, Grid>();

function layoutKey(map: TunnelMap): string {
  let h = 2166136261;
  for (let i = 0; i < map.cells.length; i++) h = Math.imul(h ^ (map.cells[i] === 'wall' ? 1 : 2), 16777619);
  return `${map.level}:${h >>> 0}`;
}

/** Positions clear of clay with every hatch treated as open. The clay never changes, so this is built once per layout. */
function staticFit(map: TunnelMap): Grid {
  const key = layoutKey(map);
  const hit = wallFit.get(key);
  if (hit) return hit;
  const w = map.width * RES;
  const h = map.height * RES;
  const g = new Uint8Array(w * h);
  const r = PLAYER_RADIUS;
  const wall = (x: number, y: number): number => {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    return cx < 0 || cy < 0 || cx >= map.width || cy >= map.height || map.cells[cy * map.width + cx] === 'wall' ? 1 : 0;
  };
  for (let iy = 0; iy < h; iy++) {
    for (let ix = 0; ix < w; ix++) {
      const x = ix * STEP;
      const y = iy * STEP;
      if (!wall(x, y) && !wall(x - r, y) && !wall(x + r, y) && !wall(x, y - r) && !wall(x, y + r)) g[iy * w + ix] = 1;
    }
  }
  wallFit.set(key, g);
  return g;
}

/** Marks the sample points a solid prop takes away. */
function stampProps(map: TunnelMap, fit: Grid): void {
  const w = map.width * RES;
  for (const p of map.props) {
    if (p.solidR <= 0) continue;
    const reach = p.solidR + PLAYER_RADIUS;
    const x0 = Math.max(0, Math.floor((p.x - reach) * RES));
    const x1 = Math.min(w - 1, Math.ceil((p.x + reach) * RES));
    const y0 = Math.max(0, Math.floor((p.y - reach) * RES));
    const y1 = Math.min(map.height * RES - 1, Math.ceil((p.y + reach) * RES));
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) {
        if (Math.hypot(ix * STEP - p.x, iy * STEP - p.y) < reach - 1e-6) fit[iy * w + ix] = 0;
      }
    }
  }
}

/** True when the body at this point overlaps a hatch that is still shut. */
function shutHatch(map: TunnelMap, x: number, y: number): boolean {
  const r = PLAYER_RADIUS;
  for (const [dx, dy] of [[0, 0], [-r, 0], [r, 0], [0, -r], [0, r]] as const) {
    const di = map.doorGrid[Math.floor(y + dy) * map.width + Math.floor(x + dx)]!;
    if (di >= 0) {
      const d = map.doors[di]!;
      if (d.kind === 'hatch' && d.open < 0.98) return true;
    }
  }
  return false;
}

function canStep(map: TunnelMap, x: number, y: number, nx: number, ny: number): boolean {
  if (Math.floor(x) === Math.floor(nx) && Math.floor(y) === Math.floor(ny)) return true;
  const rise = floorAt(map, nx, ny) - floorAt(map, x, y);
  return rise <= STEP_HEIGHT + JUMP_RISE;
}

interface Knowledge {
  /** Hatches that have been opened, per level, by door id. */
  opened: Set<string>;
  bar: boolean;
}

function floodLevel(map: TunnelMap, fit: Grid, seeds: [number, number][], seen: Grid): void {
  const w = map.width * RES;
  const h = map.height * RES;
  const q: number[] = [];
  for (const [sx, sy] of seeds) {
    const ix = Math.round(sx * RES);
    const iy = Math.round(sy * RES);
    const i = iy * w + ix;
    if (!seen[i] && fit[i] && !shutHatch(map, ix * STEP, iy * STEP)) {
      seen[i] = 1;
      q.push(i);
    }
  }
  for (let head = 0; head < q.length; head++) {
    const i = q[head]!;
    const ix = i % w;
    const iy = (i / w) | 0;
    const x = ix * STEP;
    const y = iy * STEP;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const jx = ix + dx;
      const jy = iy + dy;
      if (jx < 0 || jy < 0 || jx >= w || jy >= h) continue;
      const j = jy * w + jx;
      if (seen[j]) continue;
      const nx = jx * STEP;
      const ny = jy * STEP;
      if (!fit[j] || shutHatch(map, nx, ny) || !canStep(map, x, y, nx, ny)) continue;
      seen[j] = 1;
      q.push(j);
    }
  }
}

function anyNear(map: TunnelMap, seen: Grid, cx: number, cy: number, r: number): boolean {
  const w = map.width * RES;
  const x0 = Math.max(0, Math.floor((cx - r) * RES));
  const x1 = Math.min(w - 1, Math.ceil((cx + r) * RES));
  const y0 = Math.max(0, Math.floor((cy - r) * RES));
  const y1 = Math.min(map.height * RES - 1, Math.ceil((cy + r) * RES));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (seen[y * w + x] && Math.hypot(x * STEP - cx, y * STEP - cy) <= r) return true;
    }
  }
  return false;
}

/**
 * Plays the level the way a player can: walk, open every unlocked hatch within reach, take keys and bars that
 * can be walked to, pry barred hatches once a bar is in hand, climb trapdoors, and repeat until nothing new opens.
 * It works on copies of the door state, so the sim is left alone. The trap rooms are modelled by `escapes`.
 */
export function analyseReach(state: SimState, from?: { level: number; x: number; y: number }): { seen: Grid[]; report: ReachReport } {
  const levels = state.levels;
  const savedOpen = levels.map((m) => m.doors.map((d) => d.open));
  const jammed = (m: TunnelMap, d: Door): boolean => m.trapRooms.some((t) => t.door === d.id && t.state === 'sprung');
  for (const m of levels) for (const d of m.doors) if (d.kind === 'hatch') d.open = d.slam && !jammed(m, d) ? 1 : 0;
  const k: Knowledge = { opened: new Set(), bar: false };
  const key = (m: TunnelMap, d: Door): string => `${m.level}:${d.id}`;
  const w = (m: TunnelMap): number => m.width * RES;
  const taken = new Set<string>();
  const start = state.levels[0]!;
  const origin = from ?? { level: 0, x: start.spawnX, y: start.spawnY };
  let seen: Grid[] = [];
  const fits = levels.map((m) => {
    const f = staticFit(m).slice();
    stampProps(m, f);
    return f;
  });
  const spawn: [number, number, number] = [origin.level, origin.x, origin.y];
  const extraSeeds: [number, number, number][] = [];

  for (let pass = 0; pass < 40; pass++) {
    seen = levels.map((m) => new Uint8Array(w(m) * m.height * RES));
    const seeds: [number, number][][] = levels.map(() => []);
    seeds[spawn[0]]!.push([spawn[1], spawn[2]]);
    for (const [l, x, y] of extraSeeds) seeds[l]!.push([x, y]);
    for (let l = 0; l < levels.length; l++) floodLevel(levels[l]!, fits[l]!, seeds[l]!, seen[l]!);
    let changed = false;
    for (const m of levels) {
      const g = seen[m.level]!;
      for (const it of m.items) {
        if (taken.has(`${m.level}:${it.id}`)) continue;
        if (!anyNear(m, g, it.x, it.y, ITEM_REACH)) continue;
        taken.add(`${m.level}:${it.id}`);
        if (it.kind === 'bar' || it.kind === 'key') k.bar = true;
      }
      for (const d of m.doors) {
        const c = { x: d.x + 0.5, y: d.y + 0.5 };
        if (d.kind === 'hatch') {
          if (d.slam || k.opened.has(key(m, d))) continue;
          if (!anyNear(m, g, c.x, c.y, DOOR_REACH)) continue;
          if (d.locked && !k.bar) continue;
          k.opened.add(key(m, d));
          d.open = 1;
          changed = true;
        } else if (d.link && !k.opened.has(key(m, d))) {
          if (!anyNear(m, g, c.x, c.y, 0.9)) continue;
          k.opened.add(key(m, d));
          const pair = levels[d.link.level]!.doors[d.link.door]!;
          extraSeeds.push([d.link.level, pair.x + 0.5, pair.y + 0.5]);
          changed = true;
        }
      }
    }
    for (const c of state.chains) {
      if (c.opened || !c.reward.length) continue;
      const [tl, ti] = c.target;
      const tp = levels[tl]!.props[ti]!;
      if (anyNear(levels[tl]!, seen[tl]!, tp.x, tp.y, PROP_REACH) && (c.reward.includes('key') ? !k.bar : false)) {
        k.bar = true;
        changed = true;
      }
    }
    if (!changed) break;
  }

  const report: ReachReport = { rooms: [], exit: false, objectives: [], doors: [] };
  for (const m of levels) {
    const g = seen[m.level]!;
    for (const r of m.rooms) {
      let ok = false;
      for (let y = r.y0; y <= r.y1 && !ok; y++) {
        for (let x = r.x0; x <= r.x1 && !ok; x++) if (anyNear(m, g, x + 0.5, y + 0.5, 0.2)) ok = true;
      }
      if (!ok) report.rooms.push(`${m.level}:${r.id}`);
    }
    for (let i = 0; i < m.cells.length; i++) {
      if (m.cells[i] !== 'exit') continue;
      if (anyNear(m, g, (i % m.width) + 0.5, ((i / m.width) | 0) + 0.5, 0.45)) report.exit = true;
    }
    for (const d of m.doors) {
      if (d.kind !== 'hatch' || d.slam) continue;
      if (!k.opened.has(key(m, d))) report.doors.push(`${m.level}:${d.x},${d.y}`);
    }
  }
  for (const o of state.mission?.objects ?? []) {
    const m = levels[o.level]!;
    if (!anyNear(m, seen[o.level]!, o.x, o.y, OBJECT_REACH)) report.objectives.push(`${o.kind}@${o.level}:${o.x.toFixed(1)},${o.y.toFixed(1)}`);
  }
  levels.forEach((m, l) => m.doors.forEach((d, i) => (d.open = savedOpen[l]![i]!)));
  return { seen, report };
}
