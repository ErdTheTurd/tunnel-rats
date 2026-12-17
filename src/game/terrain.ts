import { addItem, farFrom, inTrapRoom, nearFixture, reachable, roomAt, type Avoid } from './extras';
import { bfsDistances } from './levels';
import { count, waterCap } from './items';
import { shuffle } from './rng';
import type { Dig, ItemKind, Prop, Shaft, SimEvent, SimState, TunnelMap } from './types';

/** Dig ids at or above this are walls the shovel was put to, one per cell; the cell is the id minus this. */
export const GEN_DIG = 100000;
export const WALL_HARD = 14;
export const WALL_ODD = 15;
export const GEN_DIG_TIME = 7.5;
export const HARD_DIG_TIME = 9;
export const CEIL_DIG_TIME = 11;
export const WET_NOISE = 2.2;
const WALL_REACH = 1.12;
const LEVEL_PITCH = 0.3;
const UP_PITCH = 0.34;
const DOWN_PITCH = -0.34;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export interface TerrainHooks {
  push: (e: SimEvent) => void;
  say: (text: string, secs?: number) => void;
  noise: (x: number, y: number, r: number) => void;
}

export const cellOf = (m: TunnelMap, x: number, y: number): number => y * m.width + x;

const inside = (m: TunnelMap, x: number, y: number): boolean => x >= 0 && y >= 0 && x < m.width && y < m.height;
const isWall = (m: TunnelMap, x: number, y: number): boolean => !inside(m, x, y) || m.cells[y * m.width + x] === 'wall';

/** The dig record for a wall cell, made the first time the shovel meets it. */
export function ensureDig(m: TunnelMap, x: number, y: number): Dig {
  const id = GEN_DIG + cellOf(m, x, y);
  let d = m.digs.find((q) => q.id === id);
  if (!d) {
    d = { id, kind: 'wall', x, y, progress: 0, done: false, hitT: 9 };
    m.digs.push(d);
  }
  return d;
}

/** Whether the shovel can bite this wall at all: not the edge of the map, a hatch, a portal or the way out. */
export function diggable(m: TunnelMap, x: number, y: number): boolean {
  if (x < 1 || y < 1 || x >= m.width - 1 || y >= m.height - 1) return false;
  const i = cellOf(m, x, y);
  if (m.cells[i] !== 'wall') return false;
  if (m.portalAt[i]! >= 0) return false;
  const t = m.wallTex[i]!;
  if (t >= 5 && t <= 11) return false;
  for (const [dx, dy] of DIRS) if (m.cells[(y + dy) * m.width + x + dx] === 'exit') return false;
  if (m.trapRooms.some((tr) => {
    const r = m.rooms.find((q) => q.id === tr.room);
    return !!r && x >= r.x0 - 1 && x < r.x1 + 2 && y >= r.y0 - 1 && y < r.y1 + 2;
  })) return false;
  return true;
}

/** The wall cell right in front of the player, within arm's reach, with the player looking level. */
export function wallAhead(state: SimState): { x: number; y: number } | null {
  const { player: p, map } = state;
  if (Math.abs(p.pitch) > LEVEL_PITCH) return null;
  const dx = Math.cos(p.angle);
  const dy = Math.sin(p.angle);
  for (let s = 0.3; s <= WALL_REACH; s += 0.08) {
    const cx = Math.floor(p.x + dx * s);
    const cy = Math.floor(p.y + dy * s);
    if (!inside(map, cx, cy)) return null;
    if (map.cells[cellOf(map, cx, cy)] === 'wall') return { x: cx, y: cy };
  }
  return null;
}

export const wallIsHard = (m: TunnelMap, x: number, y: number): boolean => m.hard[cellOf(m, x, y)] === 1 && !(m.wet[cellOf(m, x, y)]! & 1);

export function setWet(m: TunnelMap, i: number, bit: 1 | 2): boolean {
  if (m.wet[i]! & bit) return false;
  m.wet[i] = m.wet[i]! | bit;
  m.wetLog.push(i * 4 + bit);
  return true;
}

/** Looking up with a clear shaft's worth of ceiling above: the cell overhead. */
export function ceilingAbove(state: SimState): { x: number; y: number } | null {
  const { player: p, map } = state;
  if (p.pitch < UP_PITCH) return null;
  const x = Math.floor(p.x);
  const y = Math.floor(p.y);
  if (map.cells[cellOf(map, x, y)] !== 'floor') return null;
  return { x, y };
}

export function shaftAt(m: TunnelMap, x: number, y: number): Shaft | null {
  return m.shafts.find((s) => s.x === x && s.y === y) ?? null;
}

export function canShaft(state: SimState, x: number, y: number): boolean {
  const m = state.map;
  if (m.level !== 0) return false;
  if (shaftAt(m, x, y)) return false;
  if (m.doorGrid[cellOf(m, x, y)]! >= 0) return false;
  if (inTrapRoom(m, x, y, 0)) return false;
  return true;
}

export function openShaft(m: TunnelMap, x: number, y: number, ladder = false): Shaft {
  let s = shaftAt(m, x, y);
  if (!s) {
    s = { x, y, ladder };
    m.shafts.push(s);
  } else if (ladder) s.ladder = true;
  return s;
}

/** The shaft overhead, if the player stands under one. */
export function shaftOverhead(state: SimState): Shaft | null {
  const { player: p, map } = state;
  for (const s of map.shafts) if (Math.hypot(s.x + 0.5 - p.x, s.y + 0.5 - p.y) < 0.62) return s;
  return null;
}

export function nearWell(state: SimState): boolean {
  const { player: p, map } = state;
  return map.props.some((q) => q.kind === 'well' && Math.hypot(q.x - p.x, q.y - p.y) < 1.7);
}

/** E at a well with a container that has room: fill it. */
export function fillAtWell(state: SimState, cap: number, h: TerrainHooks): boolean {
  if (cap <= 0 || !nearWell(state)) return false;
  const p = state.player;
  if (p.water >= cap) return false;
  p.water = cap;
  h.push({ type: 'fill' });
  h.say(`FILLED. ${cap} POURS.`, 2.6);
  return true;
}

/** T: pour on the surface the player faces: a wall ahead, the ceiling above, or the floor below. */
export function pour(state: SimState, h: TerrainHooks): boolean {
  const p = state.player;
  const m = state.map;
  if (state.mode !== 'playing' || p.downed) return false;
  if (p.water <= 0) {
    h.say(count(p, 'canteen') || count(p, 'bucket') ? 'EMPTY. FILL AT A WELL.' : 'NOTHING TO POUR.', 2.4);
    return false;
  }
  let cell = -1;
  let bit: 1 | 2 = 1;
  let what = '';
  const up = ceilingAbove(state);
  if (up) {
    cell = cellOf(m, up.x, up.y);
    bit = 2;
    what = 'CEILING';
  } else if (p.pitch < DOWN_PITCH) {
    cell = cellOf(m, Math.floor(p.x), Math.floor(p.y));
    what = 'FLOOR';
  } else {
    const w = wallAhead(state);
    if (w) {
      cell = cellOf(m, w.x, w.y);
      what = 'WALL';
      if (!diggable(m, w.x, w.y)) {
        h.say('NOTHING TO SOFTEN.', 2);
        return false;
      }
    }
  }
  if (cell < 0) {
    h.say('NOTHING TO POUR ON.', 2);
    return false;
  }
  p.water -= 1;
  p.pourT = 1.1;
  h.push({ type: 'pour' });
  h.noise(p.x, p.y, WET_NOISE);
  if (!setWet(m, cell, bit)) {
    h.say('ALREADY WET.', 2);
    return true;
  }
  h.say(what === 'WALL' && m.hard[cell] ? 'CLAY SOFTENS.' : `${what} WET.`, 2.6);
  return true;
}

/** A tap with a tool or a knuckle on the wall ahead: a dull knock, or a hollow one. */
export function tapWall(state: SimState, h: TerrainHooks): boolean {
  const w = wallAhead(state);
  if (!w) return false;
  const m = state.map;
  const hollow = m.secrets[cellOf(m, w.x, w.y)] === 1;
  state.player.tapT = 0.5;
  h.push({ type: 'tap', hollow });
  h.say(hollow ? 'HOLLOW.' : 'SOLID.', 1.8);
  h.noise(state.player.x, state.player.y, hollow ? 1.6 : 1.2);
  return true;
}

export function placeLadder(state: SimState, s: Shaft, h: TerrainHooks): boolean {
  const p = state.player;
  if (s.ladder) return false;
  if (!count(p, 'ladder')) {
    h.say('HOLE ABOVE. NEED LADDER.', 2.8);
    return true;
  }
  const n = count(p, 'ladder') - 1;
  if (n <= 0) delete p.inv.ladder;
  else p.inv.ladder = n;
  s.ladder = true;
  h.push({ type: 'craft' });
  h.say('LADDER SET.', 2.4);
  return true;
}

// ---------------------------------------------------------------- seeding

function carve(m: TunnelMap, x: number, y: number, floor: number): void {
  const i = cellOf(m, x, y);
  m.cells[i] = 'floor';
  m.floorZ[i] = floor;
  m.ceilZ[i] = floor + 0.56;
  m.wallTex[i] = 0;
}

const CACHE: ItemKind[][] = [
  ['lamp', 'battery', 'bandage'],
  ['map', 'charcoal', 'bulb'],
  ['bulb', 'ammo', 'canteen'],
  ['bandage', 'ladder', 'bulb'],
  ['matches', 'map', 'cloth'],
  ['blade', 'powder', 'rope'],
  ['casing', 'glass', 'scrap'],
  ['medkit', 'haft', 'scrap'],
];

/**
 * Hard clay, secret passages and chambers, odd soil, and a hole or two to the surface. Everything here is cut
 * from solid clay, so no route is ever closed and nothing needs finding to finish a mission.
 */
export function seedTerrain(state: SimState, rng: () => number, from: Int16Array[], avoid: Avoid[]): void {
  for (const m of state.levels) {
    const w = m.width;
    const protectedCells = new Set<number>();
    const guard = (x: number, y: number): void => {
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) protectedCells.add(cellOf(m, x + ox, y + oy));
    };
    for (const d of m.digs) guard(d.x, d.y);
    for (const r of m.rooms) {
      for (let y = r.y0 - 1; y <= r.y1 + 1; y++) for (let x = r.x0 - 1; x <= r.x1 + 1; x++) if (inside(m, x, y)) protectedCells.add(cellOf(m, x, y));
    }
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
    const free = (x: number, y: number): boolean => inside(m, x, y) && !protectedCells.has(cellOf(m, x, y)) && diggable(m, x, y);
    const open = (i: number): boolean => m.cells[i] === 'floor' && from[m.level]![i]! >= 0;

    // --- a passage that cuts across, sealed at both ends ---
    const lines: { fx: number; fy: number; dx: number; dy: number; len: number; save: number }[] = [];
    for (let y = 3; y < m.height - 3; y++) {
      for (let x = 3; x < w - 3; x++) {
        if (!open(cellOf(m, x, y)) || roomAt(m, x, y) || nearFixture(m, x, y, 1)) continue;
        for (const [dx, dy] of DIRS) {
          for (let len = 3; len <= 5; len++) {
            const ex = x + dx * (len + 1);
            const ey = y + dy * (len + 1);
            if (!inside(m, ex, ey) || !open(cellOf(m, ex, ey)) || roomAt(m, ex, ey) || nearFixture(m, ex, ey, 1)) continue;
            let ok = true;
            for (let k = 1; k <= len && ok; k++) {
              const cx = x + dx * k;
              const cy = y + dy * k;
              if (!free(cx, cy) || m.secrets[cellOf(m, cx, cy)]) ok = false;
              else if (k > 1 && k < len && (!isWall(m, cx + dy, cy + dx) || !isWall(m, cx - dy, cy - dx))) ok = false;
              else if (k === 1 && !isWall(m, cx + dy, cy + dx) && !isWall(m, cx - dy, cy - dx)) ok = false;
            }
            if (!ok) continue;
            if (!farFrom(avoid, m.level, x + 0.5, y + 0.5, 3) || !farFrom(avoid, m.level, ex + 0.5, ey + 0.5, 3)) continue;
            const walk = distFrom(x, y)[cellOf(m, ex, ey)]!;
            const save = walk < 0 ? 60 : walk - len - 1;
            if (save >= 14) lines.push({ fx: x, fy: y, dx, dy, len, save });
          }
        }
      }
    }
    const passages = m.level === 1 ? 1 : 2;
    const used: { x: number; y: number }[] = [];
    for (const c of shuffle(rng, lines).sort((a, b) => b.save - a.save + (rng() - 0.5) * 18).slice(0, 30)) {
      if (used.length >= passages) break;
      if (used.some((u) => Math.hypot(u.x - c.fx, u.y - c.fy) < 10)) continue;
      used.push({ x: c.fx, y: c.fy });
      const f = m.floorZ[cellOf(m, c.fx, c.fy)]!;
      for (let k = 1; k <= c.len; k++) {
        const cx = c.fx + c.dx * k;
        const cy = c.fy + c.dy * k;
        guard(cx, cy);
        if (k === 1 || k === c.len) {
          m.secrets[cellOf(m, cx, cy)] = 1;
          m.wallTex[cellOf(m, cx, cy)] = WALL_ODD;
        } else carve(m, cx, cy, f);
      }
    }

    // --- a sealed chamber off a tunnel, with a cache in it ---
    const rooms: { fx: number; fy: number; dx: number; dy: number }[] = [];
    for (let y = 4; y < m.height - 5; y++) {
      for (let x = 4; x < w - 5; x++) {
        if (!open(cellOf(m, x, y)) || roomAt(m, x, y) || nearFixture(m, x, y, 1)) continue;
        for (const [dx, dy] of DIRS) {
          if (!free(x + dx, y + dy)) continue;
          let ok = true;
          for (let k = 1; k <= 4 && ok; k++) {
            for (let l = -1; l <= 2 && ok; l++) {
              const cx = x + dx * k + dy * l;
              const cy = y + dy * k + dx * l;
              if (!inside(m, cx, cy) || cx < 2 || cy < 2 || cx >= w - 2 || cy >= m.height - 2 || !isWall(m, cx, cy) || protectedCells.has(cellOf(m, cx, cy))) ok = false;
            }
          }
          if (ok && farFrom(avoid, m.level, x + 0.5, y + 0.5, 4)) rooms.push({ fx: x, fy: y, dx, dy });
        }
      }
    }
    const chambers = used.length ? 1 : 2;
    let made = 0;
    for (const c of shuffle(rng, rooms)) {
      if (made >= chambers) break;
      if (used.some((u) => Math.hypot(u.x - c.fx, u.y - c.fy) < 7)) continue;
      used.push({ x: c.fx, y: c.fy });
      made++;
      const f = m.floorZ[cellOf(m, c.fx, c.fy)]!;
      const sx = c.fx + c.dx;
      const sy = c.fy + c.dy;
      m.secrets[cellOf(m, sx, sy)] = 1;
      m.wallTex[cellOf(m, sx, sy)] = WALL_ODD;
      const cells: [number, number][] = [];
      for (let k = 2; k <= 3; k++) for (let l = 0; l <= 1; l++) cells.push([c.fx + c.dx * k + c.dy * l, c.fy + c.dy * k + c.dx * l]);
      for (const [cx, cy] of cells) {
        carve(m, cx, cy, f);
        guard(cx, cy);
      }
      guard(sx, sy);
      const loot = CACHE[Math.floor(rng() * CACHE.length)]!;
      loot.forEach((kind, n) => {
        const [cx, cy] = cells[(n + 1) % cells.length]!;
        addItem(m, kind, cx + 0.3 + (n % 2) * 0.4, cy + 0.5);
      });
    }

    // --- soil that looks a little off, and is not always hollow ---
    const edge: number[] = [];
    for (let y = 2; y < m.height - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        if (!free(x, y) || m.secrets[cellOf(m, x, y)] || m.wallTex[cellOf(m, x, y)]! > 4) continue;
        if (DIRS.some(([dx, dy]) => m.cells[(y + dy) * w + x + dx] === 'floor')) edge.push(cellOf(m, x, y));
      }
    }
    for (const i of shuffle(rng, edge).slice(0, 8)) m.wallTex[i] = WALL_ODD;

    // --- baked laterite in patches ---
    for (const i of edge) {
      if (m.wallTex[i] === WALL_ODD || m.secrets[i]) continue;
      const x = i % w;
      const y = (i / w) | 0;
      const bx = Math.floor(x / 3);
      const by = Math.floor(y / 3);
      let hsh = Math.imul(bx * 73856093 ^ by * 19349663 ^ (m.level + 7) * 83492791, 2654435761) >>> 0;
      hsh = (hsh ^ (hsh >>> 15)) >>> 0;
      if ((hsh % 1000) / 1000 < 0.17) {
        m.hard[i] = 1;
        m.wallTex[i] = WALL_HARD;
      }
    }
    // the ceiling: hard laterite nearly everywhere, soft pockets here and there
    for (let i = 0; i < m.cells.length; i++) {
      if (m.cells[i] !== 'floor') continue;
      const x = i % w;
      const y = (i / w) | 0;
      const bx = Math.floor(x / 4);
      const by = Math.floor(y / 4);
      let hsh = Math.imul(bx * 15485863 ^ by * 32452843 ^ (m.level + 3) * 49979687, 2246822519) >>> 0;
      hsh = (hsh ^ (hsh >>> 13)) >>> 0;
      m.hardCeil[i] = (hsh % 1000) / 1000 < 0.75 ? 1 : 0;
    }
  }

  // --- holes that already go up ---
  const top = state.levels[0]!;
  const spots = shuffle(
    rng,
    reachable(top, from[0]!).filter((i) => {
      const x = i % top.width;
      const y = (i / top.width) | 0;
      return from[0]![i]! >= 12 && !nearFixture(top, x, y, 2) && !inTrapRoom(top, x, y, 1) && farFrom(avoid, 0, x + 0.5, y + 0.5, 6) && top.doorGrid[i]! < 0 && top.cells[i] === 'floor';
    }),
  );
  for (const i of spots) {
    if (top.shafts.length >= 2) break;
    const x = i % top.width;
    const y = (i / top.width) | 0;
    if (top.shafts.some((s) => Math.hypot(s.x - x, s.y - y) < 14)) continue;
    openShaft(top, x, y, false);
  }
}

// ---------------------------------------------------------------- loose gear

const HOMES: Record<string, number> = { sleeping: 3, kitchen: 4, storeroom: 4, aid: 2, ammo: 1, well: 2, shrine: 2, lantern: 2, junction: 1, collapse: 2, cistern: 2, officer: 2, radio: 1 };

/** What a run has lying about: parts for the pack's crafting page, spare light, maps, a grease pencil. */
export function seedSupplies(state: SimState, rng: () => number, from: Int16Array[], avoid: Avoid[]): void {
  const pool: { level: number; x: number; y: number; w: number; room: boolean }[] = [];
  for (const m of state.levels) {
    for (const i of reachable(m, from[m.level]!)) {
      const x = i % m.width;
      const y = (i / m.width) | 0;
      if (from[m.level]![i]! < 4) continue;
      if (nearFixture(m, x, y, 1) || inTrapRoom(m, x, y, 0)) continue;
      if (!farFrom(avoid, m.level, x + 0.5, y + 0.5, 2.5)) continue;
      if (m.items.some((it) => Math.hypot(it.x - x - 0.5, it.y - y - 0.5) < 1.1)) continue;
      if (m.signs.some((s) => Math.hypot(s.x - x - 0.5, s.y - y - 0.5) < 2.2) || m.digs.some((d) => Math.hypot(d.x - x, d.y - y) < 2)) continue;
      const room = roomAt(m, x, y);
      pool.push({ level: m.level, x: x + 0.5, y: y + 0.5, w: room ? HOMES[room.kind] ?? 1 : 1, room: !!room });
    }
  }
  const bag = shuffle(rng, pool.flatMap((c) => Array<typeof c>(c.w).fill(c)));
  const taken: { level: number; x: number; y: number }[] = [];
  const put = (kind: ItemKind, n: number, minGap = 2.4): void => {
    for (let k = 0; k < n; k++) {
      const s = bag.find((c) => !taken.some((t) => t.level === c.level && Math.hypot(t.x - c.x, t.y - c.y) < minGap));
      if (!s) return;
      taken.push(s);
      addItem(state.levels[s.level]!, kind, s.x + (rng() - 0.5) * 0.3, s.y + (rng() - 0.5) * 0.3);
    }
  };
  put('bamboo', 5);
  put('vine', 3);
  put('cloth', 5);
  put('stick', 4);
  put('parchment', 6, 1.8);
  put('fuel', 2);
  put('bristles', 2);
  put('wire', 3);
  put('bulb', 3, 6);
  put('lamp', 1, 6);
  if (rng() < 0.7) put('canteen', 1);
  if (rng() < 0.4) put('bucket', 1);
  if (rng() < 0.5) put('ladder', 1);
  if (rng() < 0.5) put('torch', 1);

  // Desks and crates that came up empty hold the paper goods.
  const slots: { m: TunnelMap; p: Prop }[] = [];
  for (const m of state.levels) for (const p of m.props) if (p.use && p.use.kind === 'search' && !p.use.loot) slots.push({ m, p });
  const desks = shuffle(rng, slots.filter((s) => s.p.kind === 'desk'));
  const others = shuffle(rng, slots.filter((s) => s.p.kind !== 'desk'));
  const give = (s: { p: Prop } | undefined, kind: ItemKind): boolean => {
    if (!s) return false;
    s.p.use!.loot = { kind, n: 1 };
    return true;
  };
  const wants: ItemKind[] = ['charcoal', 'map', 'map', 'parchment', 'charcoal'];
  for (const kind of wants) {
    const s = desks.pop() ?? others.pop();
    if (!give(s, kind)) put(kind, 1);
  }
  for (const kind of ['cloth', 'bamboo', 'vine', 'bristles', 'stick'] as ItemKind[]) give(others.pop(), kind);

  // Salvage and components. Scrap and rope lie about; the pieces that take a chain of crafts to make
  // (casing, blade, haft, powder, glass, medkits) are much scarcer than the things they build.
  put('scrap', 7);
  put('rope', 3);
  put('glass', 2, 6);
  put('haft', 1, 6);
  if (rng() < 0.6) put('powder', 1, 6);
  if (rng() < 0.5) put('casing', 1, 6);
  if (rng() < 0.4) put('blade', 1, 6);
  if (rng() < 0.5) put('medkit', 1, 6);
  if (rng() < 0.5) give(others.pop(), 'scrap');
  if (rng() < 0.3) give(others.pop(), 'powder');
}

/** The prompt for the nearest ladder, shaft or well action, or null. */
export function terrainPrompt(state: SimState): { key: string; text: string } | null {
  const p = state.player;
  if (p.climbDir !== 0 || state.mode !== 'playing') return null;
  const s = shaftOverhead(state);
  if (s) {
    if (s.ladder) return { key: 'E', text: 'CLIMB LADDER' };
    return { key: 'E', text: count(p, 'ladder') ? 'SET LADDER' : 'HOLE. NEED LADDER' };
  }
  const cap = waterCap(p);
  if (cap > 0 && nearWell(state) && p.water < cap) return { key: 'E', text: 'FILL WATER' };
  return null;
}
