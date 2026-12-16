import { bfsDistances, makeEnemy } from './levels';
import { globalDistances } from './missions';
import { maxStanceAt } from './map';
import { pick, shuffle } from './rng';
import type { Dig, Enemy, ItemKind, MissionState, PickupItem, Room, Sign, SignKind, SimState, Trap, TunnelMap } from './types';

export interface Avoid {
  level: number;
  x: number;
  y: number;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export const WALL_LOOSE = 12;
export const WALL_CAVEIN = 13;

const at = (m: TunnelMap, x: number, y: number): string => (x < 0 || y < 0 || x >= m.width || y >= m.height ? 'wall' : m.cells[y * m.width + x]!);
const isOpen = (m: TunnelMap, x: number, y: number): boolean => at(m, x, y) !== 'wall';

export function roomAt(m: TunnelMap, x: number, y: number): Room | null {
  return m.rooms.find((r) => x >= r.x0 && x < r.x1 + 1 && y >= r.y0 && y < r.y1 + 1) ?? null;
}

export function nearFixture(m: TunnelMap, x: number, y: number, r: number): boolean {
  if (m.traps.some((t) => Math.abs(t.x - (x + 0.5)) <= r && Math.abs(t.y - (y + 0.5)) <= r)) return true;
  if (m.doors.some((d) => Math.abs(d.x - x) <= r && Math.abs(d.y - y) <= r)) return true;
  if (m.props.some((p) => p.solidR > 0 && Math.hypot(p.x - (x + 0.5), p.y - (y + 0.5)) < 0.9)) return true;
  if (m.trapRooms.some((t) => t.plate && Math.abs(t.plate.x - x) <= 2 && Math.abs(t.plate.y - y) <= 2)) return true;
  return false;
}

export function inTrapRoom(m: TunnelMap, x: number, y: number, pad: number): boolean {
  for (const tr of m.trapRooms) {
    const room = m.rooms.find((r) => r.id === tr.room);
    if (room && x >= room.x0 - pad && x < room.x1 + 1 + pad && y >= room.y0 - pad && y < room.y1 + 1 + pad) return true;
  }
  return false;
}

export function farFrom(avoid: Avoid[], level: number, x: number, y: number, r: number): boolean {
  return avoid.every((a) => a.level !== level || Math.hypot(a.x - x, a.y - y) > r);
}

/** Open cells of one level that the spawn can walk to, as cell indices. */
export function reachable(m: TunnelMap, from: Int16Array): number[] {
  const out: number[] = [];
  for (let i = 0; i < m.cells.length; i++) if (m.cells[i] === 'floor' && from[i]! >= 0) out.push(i);
  return out;
}

// ---------------------------------------------------------------- punji pits

export const PIT_COUNT = [5, 8] as const;

/**
 * Pits go in the dug tunnels, never in chambers, doorways or beside another trap. Each can be seen (a few off-colour
 * leaves), probed, crept over or cleared, and each can be hopped, so none of them closes a route.
 */
export function seedPits(state: SimState, rng: () => number, from: Int16Array[], avoid: Avoid[]): void {
  const want = PIT_COUNT[0] + Math.floor(rng() * (PIT_COUNT[1] - PIT_COUNT[0] + 1));
  const pool: { level: number; i: number }[] = [];
  for (const m of state.levels) {
    for (const i of reachable(m, from[m.level]!)) {
      const x = i % m.width;
      const y = (i / m.width) | 0;
      if (roomAt(m, x, y)) continue;
      if (nearFixture(m, x, y, 2)) continue;
      if (inTrapRoom(m, x, y, 2)) continue;
      if (!farFrom(avoid, m.level, x + 0.5, y + 0.5, 4.5)) continue;
      if (maxStanceAt(m, x + 0.5, y + 0.5) < 1) continue;
      const open = DIRS.filter(([dx, dy]) => isOpen(m, x + dx, y + dy)).length;
      if (open < 2) continue;
      pool.push({ level: m.level, i });
    }
  }
  const placed: { level: number; x: number; y: number }[] = [];
  for (const c of shuffle(rng, pool)) {
    if (placed.length >= want) break;
    const m = state.levels[c.level]!;
    const x = c.i % m.width;
    const y = (c.i / m.width) | 0;
    if (placed.some((p) => p.level === c.level && Math.hypot(p.x - x, p.y - y) < 4)) continue;
    placed.push({ level: c.level, x, y });
    const trap: Trap = {
      id: `pit${c.level}_${x}_${y}`,
      x: x + 0.5,
      y: y + 0.5,
      facing: 0,
      armed: true,
      noticed: false,
      kind: 'punji',
      axis: 'x',
      x0: x,
      y0: y,
      x1: x + 1,
      y1: y,
    };
    m.traps.push(trap);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const j = (y + dy) * m.width + x + dx;
        if (m.cells[j] !== 'floor') continue;
        m.ceilZ[j] = Math.max(m.ceilZ[j]!, m.floorZ[j]! + 0.9);
      }
    }
  }
}

// ---------------------------------------------------------------- digs

const FINDS: ItemKind[] = ['battery', 'bandage', 'ammo', 'matches', 'bandage', 'battery'];

function addDig(m: TunnelMap, kind: Dig['kind'], x: number, y: number, item?: ItemKind): Dig {
  const d: Dig = { id: m.digs.length, kind, x, y, progress: 0, done: false, hitT: 9, item };
  m.digs.push(d);
  return d;
}

let itemSeq = 5000;
export function addItem(m: TunnelMap, kind: ItemKind, x: number, y: number, id?: number): PickupItem {
  const it: PickupItem = { id: id ?? itemSeq++, kind, x, y, taken: false };
  m.items.push(it);
  return it;
}

/** Marked loose clay that opens a short cut, cave-ins with a stash behind them, and mounds with something under. */
export function seedDigs(state: SimState, rng: () => number, from: Int16Array[], avoid: Avoid[]): void {
  for (const m of state.levels) {
    m.digs = [];
    const w = m.width;
    // shortcuts: a wall cell between two open cells that are a long walk apart
    const cuts: { x: number; y: number; save: number; thick: number; dx: number; dy: number }[] = [];
    const cache = new Map<number, Int16Array>();
    const distFrom = (cx: number, cy: number): Int16Array => {
      const k = cy * w + cx;
      let d = cache.get(k);
      if (!d) {
        d = bfsDistances(m, cx, cy);
        cache.set(k, d);
      }
      return d;
    };
    for (let y = 2; y < m.height - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        if (m.cells[y * w + x] !== 'wall') continue;
        for (const [dx, dy] of DIRS) {
          const ax = x - dx;
          const ay = y - dy;
          if (!isOpen(m, ax, ay) || m.cells[ay * w + ax] !== 'floor') continue;
          const thick = isOpen(m, x + dx, y + dy) ? 1 : at(m, x + dx, y + dy) === 'wall' && isOpen(m, x + dx * 2, y + dy * 2) ? 2 : 0;
          if (!thick) continue;
          const bx = x + dx;
          const by = y + dy;
          const cx = x + dx * thick;
          const cy = y + dy * thick;
          if (m.cells[cy * w + cx] !== 'floor') continue;
          if (from[m.level]![ay * w + ax]! < 0 || from[m.level]![cy * w + cx]! < 0) continue;
          if (nearFixture(m, x, y, 1) || nearFixture(m, ax, ay, 1) || nearFixture(m, cx, cy, 1)) continue;
          if (inTrapRoom(m, x, y, 3) || inTrapRoom(m, cx, cy, 2)) continue;
          if (m.wallTex[y * w + x]! >= 5) continue;
          if (!farFrom(avoid, m.level, x + 0.5, y + 0.5, 3)) continue;
          // the sides of the cut must be clay so it reads as a wall, not a pillar between rooms
          let sides = true;
          for (let k = 0; k < thick && sides; k++) {
            if (isOpen(m, x + dx * k + dy, y + dy * k + dx) || isOpen(m, x + dx * k - dy, y + dy * k - dx)) sides = false;
          }
          if (!sides) continue;
          if (thick === 2 && (m.rooms.some((r) => bx >= r.x0 - 1 && bx < r.x1 + 1 && by >= r.y0 - 1 && by < r.y1 + 1))) continue;
          const walk = distFrom(ax, ay)[cy * w + cx]!;
          const save = walk < 0 ? 40 : walk - 2 - thick;
          if (save >= 7) cuts.push({ x, y, save, thick, dx, dy });
        }
      }
    }
    const chosen: { x: number; y: number }[] = [];
    for (const c of shuffle(rng, cuts).sort((a, b) => b.save - a.save).slice(0, 12)) {
      if (chosen.length >= 1 + Math.floor(rng() * 2)) break;
      if (chosen.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < 8)) continue;
      chosen.push(c);
      addDig(m, 'wall', c.x, c.y);
      m.wallTex[c.y * w + c.x] = WALL_LOOSE;
      if (c.thick === 2) {
        const bi = (c.y + c.dy) * w + c.x + c.dx;
        const f = m.floorZ[(c.y - c.dy) * w + c.x - c.dx]!;
        m.cells[bi] = 'floor';
        m.floorZ[bi] = f;
        m.ceilZ[bi] = f + 0.56;
        m.wallTex[bi] = 0;
      }
    }

    // cave-ins with a pocket behind: a one-cell stash sealed in solid clay
    const pockets: { fx: number; fy: number; dx: number; dy: number }[] = [];
    for (let y = 3; y < m.height - 3; y++) {
      for (let x = 3; x < w - 3; x++) {
        if (m.cells[y * w + x] !== 'floor' || from[m.level]![y * w + x]! < 0) continue;
        if (nearFixture(m, x, y, 1) || roomAt(m, x, y)) continue;
        for (const [dx, dy] of DIRS) {
          const wx = x + dx;
          const wy = y + dy;
          const px = x + dx * 2;
          const py = y + dy * 2;
          if (at(m, wx, wy) !== 'wall' || at(m, px, py) !== 'wall') continue;
          let sealed = true;
          for (let oy = -1; oy <= 1 && sealed; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
              const cx = px + ox;
              const cy = py + oy;
              if (cx === wx && cy === wy) continue;
              if (cx === px && cy === py) continue;
              if (at(m, cx, cy) !== 'wall') sealed = false;
            }
          }
          for (const [sx, sy] of [[dy, dx], [-dy, -dx]] as const) if (at(m, wx + sx, wy + sy) !== 'wall') sealed = false;
          if (px + dx * 1 < 1 || py + dy * 1 < 1 || px + dx >= w - 1 || py + dy >= m.height - 1) sealed = false;
          if (sealed && !inTrapRoom(m, px, py, 3) && !m.rooms.some((r) => px >= r.x0 - 2 && px < r.x1 + 3 && py >= r.y0 - 2 && py < r.y1 + 3)) {
            pockets.push({ fx: x, fy: y, dx, dy });
          }
        }
      }
    }
    for (const p of shuffle(rng, pockets).slice(0, 4)) {
      if (m.digs.filter((d) => d.kind === 'cavein').length >= 1 + (rng() < 0.4 ? 1 : 0)) break;
      const wx = p.fx + p.dx;
      const wy = p.fy + p.dy;
      const px = wx + p.dx;
      const py = wy + p.dy;
      if (m.digs.some((d) => Math.hypot(d.x - wx, d.y - wy) < 6)) continue;
      const pi = py * w + px;
      m.cells[pi] = 'floor';
      const f = m.floorZ[p.fy * w + p.fx]!;
      m.floorZ[pi] = f;
      m.ceilZ[pi] = f + 0.56;
      m.wallTex[wy * w + wx] = WALL_CAVEIN;
      addDig(m, 'cavein', wx, wy);
      const stash = shuffle(rng, FINDS).slice(0, 2);
      stash.forEach((k, n) => addItem(m, k, px + 0.3 + n * 0.4, py + 0.5));
    }

    // mounds
    const spots = shuffle(
      rng,
      reachable(m, from[m.level]!).filter((i) => {
        const x = i % w;
        const y = (i / w) | 0;
        return !nearFixture(m, x, y, 1) && maxStanceAt(m, x + 0.5, y + 0.5) >= 1 && farFrom(avoid, m.level, x + 0.5, y + 0.5, 6) && !inTrapRoom(m, x, y, 1) && !m.items.some((it) => Math.hypot(it.x - x - 0.5, it.y - y - 0.5) < 1.5);
      }),
    );
    const mounds = 1 + Math.floor(rng() * 2);
    for (const i of spots) {
      if (m.digs.filter((d) => d.kind === 'buried').length >= mounds) break;
      const x = i % w;
      const y = (i / w) | 0;
      if (m.digs.some((d) => Math.hypot(d.x - x, d.y - y) < 5)) continue;
      addDig(m, 'buried', x, y, pick(rng, FINDS));
    }
  }
}

// ---------------------------------------------------------------- gear on the floor

/** A shovel on most runs, a brush on about half: put where a crawler can reach them, in the side chambers. */
export function seedTools(state: SimState, rng: () => number, from: Int16Array[], avoid: Avoid[], force?: { shovel?: boolean; brush?: boolean }): void {
  const want: ItemKind[] = [];
  if (force?.shovel ?? rng() < 0.85) want.push('shovel');
  if (force?.brush ?? rng() < 0.5) want.push('brush');
  const homes: Record<string, number> = { sleeping: 3, kitchen: 3, storeroom: 3, aid: 2, ammo: 1, well: 2, shrine: 2, lantern: 2, junction: 1, collapse: 2 };
  const pool: { level: number; x: number; y: number; w: number }[] = [];
  for (const m of state.levels) {
    for (const i of reachable(m, from[m.level]!)) {
      const x = i % m.width;
      const y = (i / m.width) | 0;
      const room = roomAt(m, x, y);
      if (!room || !homes[room.kind]) continue;
      if (from[m.level]![i]! < 8) continue;
      if (nearFixture(m, x, y, 1) || inTrapRoom(m, x, y, 0)) continue;
      if (!farFrom(avoid, m.level, x + 0.5, y + 0.5, 3)) continue;
      if (m.items.some((it) => Math.hypot(it.x - x - 0.5, it.y - y - 0.5) < 1.2)) continue;
      pool.push({ level: m.level, x: x + 0.5, y: y + 0.5, w: homes[room.kind]! });
    }
  }
  const bag = shuffle(rng, pool.flatMap((c) => Array<typeof c>(c.w).fill(c)));
  for (const kind of want) {
    const s = bag.find((c) => !state.levels.some((m) => m.items.some((it) => (it.kind === 'shovel' || it.kind === 'brush') && m.level === c.level && Math.hypot(it.x - c.x, it.y - c.y) < 8)));
    if (!s) continue;
    addItem(state.levels[s.level]!, kind, s.x, s.y);
  }
}

// ---------------------------------------------------------------- signs

export interface SignText {
  mark: string;
  hint: string;
}

/** Plain marks as a tunnel crew would paint them, with a short translation. */
export const SIGN_TEXT: Record<SignKind, SignText> = {
  exit: { mark: 'LOI RA', hint: 'WAY OUT' },
  objective: { mark: 'MUC TIEU', hint: 'TARGET THIS WAY' },
  trap: { mark: 'BAY', hint: 'TRAP AHEAD' },
  water: { mark: 'NUOC', hint: 'WATER' },
  store: { mark: 'KHO', hint: 'STORE ROOM' },
  aid: { mark: 'THUOC', hint: 'MEDICINE' },
};

function stepToward(levels: TunnelMap[], dist: Int16Array[], level: number, x: number, y: number): number | null {
  const m = levels[level]!;
  const here = dist[level]![y * m.width + x]!;
  if (here <= 0) return null;
  let best: [number, number] | null = null;
  let bd = here;
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (!isOpen(m, nx, ny)) continue;
    const d = dist[level]![ny * m.width + nx]!;
    if (d >= 0 && d < bd) {
      bd = d;
      best = [dx, dy];
    }
  }
  return best ? Math.atan2(best[1], best[0]) : null;
}

/** Boards on straight tunnel walls: more of them than one brush can clean, so the player picks which to read. */
export function seedSigns(state: SimState, rng: () => number, from: Int16Array[], avoid: Avoid[]): void {
  const { levels } = state;
  for (const m of levels) m.signs = [];
  const ms = state.mission;
  const exitCell = (() => {
    for (const m of levels) for (let i = 0; i < m.cells.length; i++) if (m.cells[i] === 'exit') return { level: m.level, x: i % m.width, y: (i / m.width) | 0 };
    return null;
  })();
  const toExit = exitCell ? globalDistances(levels, exitCell.level, exitCell.x, exitCell.y) : null;
  let toGoal: Int16Array[] | null = null;
  const first = ms?.objects.find((o) => !o.done);
  if (first) toGoal = globalDistances(levels, first.level, Math.floor(first.x), Math.floor(first.y));
  else {
    const hq = levels[1]?.rooms.find((r) => r.id === 'conference');
    if (hq) toGoal = globalDistances(levels, 1, Math.floor((hq.x0 + hq.x1) / 2), Math.floor((hq.y0 + hq.y1) / 2));
  }

  interface Spot {
    level: number;
    cx: number;
    cy: number;
    wx: number;
    wy: number;
  }
  const spots: Spot[] = [];
  for (const m of levels) {
    for (const i of reachable(m, from[m.level]!)) {
      const cx = i % m.width;
      const cy = (i / m.width) | 0;
      if (nearFixture(m, cx, cy, 1) || inTrapRoom(m, cx, cy, 0)) continue;
      if (m.items.some((it) => Math.hypot(it.x - cx - 0.5, it.y - cy - 0.5) < 0.9)) continue;
      const walls = DIRS.filter(([dx, dy]) => !isOpen(m, cx + dx, cy + dy));
      if (walls.length !== 1) continue;
      const [dx, dy] = walls[0]!;
      const wi = (cy + dy) * m.width + cx + dx;
      if (m.wallTex[wi]! >= 5 || m.digs.some((d) => d.x === cx + dx && d.y === cy + dy)) continue;
      spots.push({ level: m.level, cx, cy, wx: dx, wy: dy });
    }
  }
  const taken: Spot[] = [];
  const spaced = (s: Spot, gap: number): boolean => taken.every((t) => t.level !== s.level || Math.hypot(t.cx - s.cx, t.cy - s.cy) >= gap);
  const nearOf = (s: Spot): number => from[s.level]![s.cy * levels[s.level]!.width + s.cx]!;
  const add = (s: Spot, kind: SignKind): void => {
    const m = levels[s.level]!;
    let dir: number | null = null;
    if (kind === 'exit' && toExit) dir = stepToward(levels, toExit, s.level, s.cx, s.cy);
    if (kind === 'objective' && toGoal) dir = stepToward(levels, toGoal, s.level, s.cx, s.cy);
    if ((kind === 'exit' || kind === 'objective') && dir === null) return;
    taken.push(s);
    const sign: Sign = { id: m.signs.length, kind, x: s.cx + 0.5 + s.wx * 0.43, y: s.cy + 0.5 + s.wy * 0.43, dir, dirt: 1, read: false };
    m.signs.push(sign);
  };

  const byLevel = (level: number): Spot[] => shuffle(rng, spots.filter((s) => s.level === level && farFrom(avoid, level, s.cx + 0.5, s.cy + 0.5, 4) && nearOf(s) >= 3));
  // arrows toward the way out and toward the objective, spread over both levels
  for (const level of [0, 1]) {
    for (const s of byLevel(level)) {
      if (taken.filter((t) => t.level === level).length >= 2 + level) break;
      if (spaced(s, 7)) add(s, taken.length % 2 ? 'objective' : 'exit');
    }
  }
  for (const s of shuffle(rng, spots)) {
    if (taken.length >= 8) break;
    if (spaced(s, 7) && farFrom(avoid, s.level, s.cx + 0.5, s.cy + 0.5, 4)) add(s, taken.length % 2 ? 'exit' : 'objective');
  }
  // honest warnings: a few steps before a real pit or trap in the dug tunnels
  let warned = 0;
  for (const m of levels) {
    for (const t of m.traps) {
      if (warned >= 2 || (t.kind !== 'punji' && t.kind !== 'collapse') || !t.armed) continue;
      const near = shuffle(rng, spots.filter((s) => s.level === m.level && Math.hypot(s.cx + 0.5 - t.x, s.cy + 0.5 - t.y) >= 2 && Math.hypot(s.cx + 0.5 - t.x, s.cy + 0.5 - t.y) <= 3.6)).find((s) => spaced(s, 3));
      if (near) {
        add(near, 'trap');
        warned++;
      }
    }
  }
  // and the odd label on a chamber
  const labels: [SignKind, string[]][] = [
    ['water', ['well', 'cistern']],
    ['store', ['store', 'supply', 'ammo']],
    ['aid', ['aid']],
  ];
  for (const [kind, roomIds] of labels) {
    for (const m of levels) {
      const room = m.rooms.find((r) => roomIds.includes(r.id) || roomIds.includes(r.kind));
      if (!room) continue;
      const s = shuffle(
        rng,
        spots.filter((p) => p.level === m.level && p.cx >= room.x0 - 3 && p.cx <= room.x1 + 3 && p.cy >= room.y0 - 3 && p.cy <= room.y1 + 3),
      ).find((p) => spaced(p, 3));
      if (s) {
        add(s, kind);
        break;
      }
    }
  }
}

// ---------------------------------------------------------------- more enemies

let nextExtraId = 400;

/** Posts a sleeper in a side chamber and an ambusher in a spider hole beside a tunnel, plus another patrol or two. */
export function seedExtraEnemies(state: SimState, rng: () => number, from: Int16Array[], start: Avoid, extraPatrols: number): void {
  const { levels } = state;
  const made: Enemy[] = [];
  const far = (m: TunnelMap, x: number, y: number, r: number): boolean =>
    (m.level !== start.level || Math.hypot(start.x - x, start.y - y) > r) && !m.enemies.some((e) => Math.hypot(e.x - x, e.y - y) < 4);

  // sleepers: rooms off the main walk, away from the spawn
  const sleeperRooms = ['sleeping', 'kitchen', 'storeroom', 'aid', 'cell', 'shrine', 'lantern'];
  const lair: { m: TunnelMap; x: number; y: number }[] = [];
  for (const m of levels) {
    for (const room of m.rooms) {
      if (!sleeperRooms.includes(room.kind)) continue;
      if (inTrapRoom(m, room.x0, room.y0, 1)) continue;
      for (let y = room.y0; y <= room.y1; y++) {
        for (let x = room.x0; x <= room.x1; x++) {
          const i = y * m.width + x;
          if (m.cells[i] !== 'floor' || from[m.level]![i]! < 14) continue;
          if (nearFixture(m, x, y, 1) || m.trapRooms.length && inTrapRoom(m, x, y, 1)) continue;
          if (!far(m, x + 0.5, y + 0.5, 14)) continue;
          lair.push({ m, x: x + 0.5, y: y + 0.5 });
        }
      }
    }
  }
  for (const c of shuffle(rng, lair)) {
    if (made.filter((e) => e.role === 'sleeper').length >= 1 + (rng() < 0.6 ? 1 : 0)) break;
    if (made.some((e) => Math.hypot(e.x - c.x, e.y - c.y) < 8)) continue;
    const e = makeEnemy(c.m, nextExtraId++, c.x, c.y);
    e.role = 'sleeper';
    e.state = 'sleep';
    e.variant = 5;
    e.home = { x: c.x, y: c.y };
    e.patrol = [{ x: c.x, y: c.y }];
    e.hp = 2;
    made.push(e);
    c.m.enemies.push(e);
  }

  // ambushers: a one-cell hole in the tunnel wall with a lid of leaves over it
  const holes: { m: TunnelMap; x: number; y: number; fx: number; fy: number }[] = [];
  for (const m of levels) {
    for (let y = 3; y < m.height - 3; y++) {
      for (let x = 3; x < m.width - 3; x++) {
        if (m.cells[y * m.width + x] !== 'floor' || from[m.level]![y * m.width + x]! < 12) continue;
        if (roomAt(m, x, y) || nearFixture(m, x, y, 2) || m.items.some((it) => Math.hypot(it.x - x - 0.5, it.y - y - 0.5) < 1.5)) continue;
        for (const [dx, dy] of DIRS) {
          const hx = x + dx;
          const hy = y + dy;
          if (at(m, hx, hy) !== 'wall') continue;
          const pocketOk = DIRS.every(([ox, oy]) => (hx + ox === x && hy + oy === y) || at(m, hx + ox, hy + oy) === 'wall');
          const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([ox, oy]) => at(m, hx + ox!, hy + oy!) === 'wall' || hx + ox! === x || hy + oy! === y);
          if (!pocketOk || !diag) continue;
          if (m.digs.some((d) => Math.abs(d.x - hx) <= 2 && Math.abs(d.y - hy) <= 2)) continue;
          if (!far(m, hx + 0.5, hy + 0.5, 16)) continue;
          holes.push({ m, x: hx, y: hy, fx: x, fy: y });
        }
      }
    }
  }
  for (const h of shuffle(rng, holes)) {
    if (made.filter((e) => e.role === 'ambusher').length >= 1 + (rng() < 0.5 ? 1 : 0)) break;
    if (made.some((e) => e.role === 'ambusher' && Math.hypot(e.x - h.x, e.y - h.y) < 14)) continue;
    const m = h.m;
    const i = h.y * m.width + h.x;
    m.cells[i] = 'floor';
    const f = m.floorZ[h.fy * m.width + h.fx]!;
    m.floorZ[i] = f;
    m.ceilZ[i] = f + 0.62;
    const e = makeEnemy(m, nextExtraId++, h.x + 0.5, h.y + 0.5);
    e.role = 'ambusher';
    e.state = 'hidden';
    e.variant = 6;
    e.home = { x: h.x + 0.5, y: h.y + 0.5 };
    e.facing = Math.atan2(h.fy - h.y, h.fx - h.x);
    e.patrol = [{ x: h.x + 0.5, y: h.y + 0.5 }];
    e.hp = 2;
    made.push(e);
    m.enemies.push(e);
  }

  // more patrols in the long tunnels
  for (let n = 0; n < extraPatrols; n++) {
    const m = levels[n % levels.length]!;
    const cells = reachable(m, from[m.level]!).filter((i) => {
      const x = i % m.width;
      const y = (i / m.width) | 0;
      return from[m.level]![i]! >= 12 && far(m, x + 0.5, y + 0.5, 14) && !nearFixture(m, x, y, 1);
    });
    if (!cells.length) continue;
    const i = pick(rng, cells);
    const e = makeEnemy(m, nextExtraId++, (i % m.width) + 0.5, ((i / m.width) | 0) + 0.5);
    e.role = 'patrol';
    e.variant = 7;
    made.push(e);
    m.enemies.push(e);
  }
}

export function resetExtraIds(): void {
  nextExtraId = 400;
  itemSeq = 5000;
}

export type { MissionState };
