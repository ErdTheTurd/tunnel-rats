import { seedChains } from './chains';
import { seedTrapRooms } from './traproom';
import { seedFurniture } from './furniture';
import { seedPortals } from './portals';
import { seedSupplies, seedTerrain } from './terrain';
import { resetExtraIds, seedDigs, seedExtraEnemies, seedPits, seedSigns, seedTools } from './extras';
import { PISTOL_AMMO_START } from './constants';
import { bfsDistances, findPath, makeEnemy } from './levels';
import { give, take } from './items';
import { floorAt, isSolid, maxStanceAt } from './map';
import { hashString, mulberry32, pick, shuffle } from './rng';
import type { Enemy, ItemKind, MissionId, MissionObject, MissionObjectKind, MissionState, SimEvent, SimState, TunnelMap } from './types';

export interface MissionDef {
  id: MissionId;
  /** Order line for the HUD plate and the briefing slate, e.g. "RECOVER POW". */
  name: string;
  /** Unit abbreviation as it would sit on the order. */
  unit: string;
  /** Map grid reference for the objective area. */
  grid: string;
  /** Date and time group, 1960s US Army style. */
  dtg: string;
  /** What the general says. Four lines, in order. */
  brief: [string, string, string, string];
  /** Debrief line on the mission-complete screen. */
  debrief: string;
  /** Hunters on the map for this mission. */
  enemies: number;
  /** Where the objective may be, by level. */
  levels: number[];
  /** Hunters posted close to the objective. */
  guards: number;
}

export const MISSIONS: MissionDef[] = [
  {
    id: 'rescue_pow',
    name: 'RECOVER POW',
    unit: '1/27 INF',
    grid: 'XT 4627',
    dtg: '27 NOV 67  1840H',
    brief: [
      'At ease. Specialist Jimmy Hollis went missing nine days ago. Our scouts say the Cong are holding him down in the tunnels.',
      'Find his chamber on the board. Cut him loose and bring him back to the exit. He will be weak, so keep him close.',
      'Hunters walk those passages. Every sound you make carries. Crawl slow, and do not leave him behind.',
      'Hollis has a mother in Ohio. Bring him home, son.',
    ],
    debrief: 'POW RECOVERED. SP4 HOLLIS TO 12TH EVAC.',
    enemies: 5,
    levels: [1],
    guards: 1,
  },
  {
    id: 'intel_docs',
    name: 'SEIZE ENEMY DOCUMENTS',
    unit: '2/27 INF',
    grid: 'XT 5133',
    dtg: '03 DEC 67  0615H',
    brief: [
      'A courier team crosses this sector every week. We believe a regional officer keeps his orders in a tin box down there.',
      'Find his chamber on the board. Take every paper in that box. We do not need the man, we need the paper.',
      'Expect guards close to it. Light draws them. So does noise, and so does a boot on gravel.',
      'Get that tin to the exit and we may shorten this war by a month.',
    ],
    debrief: 'DOCUMENTS TO S-2, 25TH INF DIV.',
    enemies: 5,
    levels: [0, 1],
    guards: 2,
  },
  {
    id: 'destroy_cache',
    name: 'DESTROY SUPPLY CACHE',
    unit: '2/14 INF',
    grid: 'XT 4219',
    dtg: '09 DEC 67  1450H',
    brief: [
      'Rice, rifles, medicine. Everything they fight with comes out of holes like this one.',
      'A supply cache is marked on the board. You carry a satchel charge. Plant it on the stack and set the fuse.',
      'The fuse is short. Stay close to it and you will not be coming home. Put distance behind you before it goes.',
      'Then walk out the way you came. Make it count.',
    ],
    debrief: 'CACHE DESTROYED. NO CASUALTIES.',
    enemies: 4,
    levels: [0, 1],
    guards: 1,
  },
  {
    id: 'radio_codebook',
    name: 'SECURE ENEMY CODEBOOK',
    unit: '3/22 INF',
    grid: 'XT 5340',
    dtg: '14 JAN 68  2205H',
    brief: [
      'Charlie talks to his commanders on a hand-cranked set somewhere in that warren.',
      'Find the radio room on the board. Do not break the set. Lift the codebook from the table and leave the rest.',
      'A man sleeps close by. A light in his eyes will wake him, and so will a loose step.',
      'Bring me those cipher pages and the whole division reads their mail.',
    ],
    debrief: 'CODEBOOK TO DIV G-2.',
    enemies: 4,
    levels: [0, 1],
    guards: 1,
  },
  {
    id: 'map_network',
    name: 'SURVEY TUNNEL SYSTEM',
    unit: '65 ENGR BN',
    grid: 'XT 4838',
    dtg: '19 FEB 68  0900H',
    brief: [
      'Nobody has ever drawn this place. My maps show jungle and a question mark.',
      'Four survey points are marked on the board. Reach each one and chalk the wall. Two on the upper level, two below.',
      'Remember the turns. The way out is a long way from the way in. Trust your ears.',
      'Come back with the whole picture, soldier, and I will see it printed.',
    ],
    debrief: 'SURVEY COMPLETE. 4 POINTS PLOTTED.',
    enemies: 3,
    levels: [0, 1],
    guards: 0,
  },
  {
    id: 'dog_tags',
    name: 'RECOVER KIA (REYES D)',
    unit: '1/27 INF',
    grid: 'XT 4431',
    dtg: '22 MAR 68  1130H',
    brief: [
      'Corporal Danny Reyes went in with a recon squad last month. Only one man came back.',
      'His body lies in the tunnels, here on the board. I want his tags. His family deserves to know.',
      'Do not linger. Where one of ours fell, something was waiting.',
      'Bring them out, and bring yourself out too.',
    ],
    debrief: 'TAGS RECOVERED. CPL REYES D. TO GRAVES REG.',
    enemies: 5,
    levels: [0, 1],
    guards: 1,
  },
  {
    id: 'ammo_store',
    name: 'DESTROY AMMO STORE',
    unit: '2/14 INF',
    grid: 'XT 5026',
    dtg: '06 APR 68  1715H',
    brief: [
      'Their rockets and mortar shells are stacked in a dugout under that ridge. Enough to level a firebase.',
      'Plant your satchel among the crates. The timer runs long, but it does not stop.',
      'Once it is set you have one job. Reach the exit before it blows. That whole sector will come down.',
      'I would not dawdle if I were you.',
    ],
    debrief: 'AMMO STORE DESTROYED.',
    enemies: 4,
    levels: [1],
    guards: 1,
  },
  {
    id: 'officer_case',
    name: 'SEIZE VC MAP CASE',
    unit: '3/22 INF',
    grid: 'XT 4729',
    dtg: '18 APR 68  0540H',
    brief: [
      'A Viet Cong colonel moves through that sector with a leather case chained to his belt. Maps, schedules, supply routes.',
      'You will know him by the peaked cap. He is the only man down there who wears one.',
      'I have given you extra rounds. Use them carefully. A shot carries through every passage.',
      'Take the case from him and bring it to me.',
    ],
    debrief: 'MAP CASE TO S-2.',
    enemies: 5,
    levels: [0, 1],
    guards: 0,
  },
  {
    id: 'hospital_intel',
    name: 'LOCATE VC HOSPITAL',
    unit: '2/27 INF',
    grid: 'XT 5237',
    dtg: '30 APR 68  1325H',
    brief: [
      'Under the jungle there is a field hospital. Surgeons, beds, drugs. We do not know where.',
      'Find the chamber on the board. Take the ledger and mark two supply crates so we know what they have.',
      'Wounded men sleep there. Make no noise you can avoid.',
      'What you find tells us how long they can keep fighting.',
    ],
    debrief: 'LEDGER TO S-2. HOSPITAL LOCATED.',
    enemies: 5,
    levels: [1],
    guards: 1,
  },
  {
    id: 'recon_film',
    name: 'RECOVER RECON FILM',
    unit: '1/27 INF',
    grid: 'XT 4935',
    dtg: '11 MAY 68  1010H',
    brief: [
      'A recon pilot ditched his camera in the tunnels before he was taken. Three weeks of film.',
      'It is somewhere on the board. Find the camera and take it. Do not open the back. Light ruins the film.',
      'Keep your torch low when you can. Dark is your friend down there.',
      'Those pictures show where their guns are. Get them home.',
    ],
    debrief: 'FILM TO PHOTO INTERP. UNDAMAGED.',
    enemies: 4,
    levels: [1],
    guards: 1,
  },
];

export const MISSION_IDS: MissionId[] = MISSIONS.map((m) => m.id);

export function missionDef(id: MissionId): MissionDef {
  return MISSIONS.find((m) => m.id === id)!;
}

/** One mission per run, never the same one twice in a row. */
export function drawMission(rng: () => number, last: MissionId | null): MissionId {
  const pool = MISSION_IDS.filter((id) => id !== last);
  return pick(rng, pool);
}

export interface MissionHooks {
  push: (e: SimEvent) => void;
  say: (text: string, t?: number) => void;
  noise: (x: number, y: number, r: number) => void;
  hurt: (amount: number, cause: string) => void;
  die: (cause: string) => void;
}

const INTERACT_REACH = 1.25;
const FUSE_CACHE = 14;

const dist = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);

/** Walking distance from a cell, crossing between levels through the linked trapdoors. */
export function globalDistances(levels: TunnelMap[], level: number, cx: number, cy: number): Int16Array[] {
  const out = levels.map((m) => new Int16Array(m.width * m.height).fill(-1));
  const q: [number, number][] = [[level, cy * levels[level]!.width + cx]];
  out[level]![q[0]![1]] = 0;
  for (let h = 0; h < q.length; h++) {
    const [l, i] = q[h]!;
    const m = levels[l]!;
    const d = out[l]![i]!;
    const x = i % m.width;
    const y = (i / m.width) | 0;
    const next: [number, number][] = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= m.width || ny >= m.height) continue;
      const j = ny * m.width + nx;
      if (m.cells[j] !== 'wall') next.push([l, j]);
    }
    const door = m.doors[m.doorGrid[i]!];
    if (door?.link) {
      const pair = levels[door.link.level]!.doors[door.link.door]!;
      next.push([door.link.level, pair.y * levels[door.link.level]!.width + pair.x]);
    }
    for (const [nl, nj] of next) {
      if (out[nl]![nj]! !== -1) continue;
      out[nl]![nj] = d + 1;
      q.push([nl, nj]);
    }
  }
  return out;
}

interface Spot {
  level: number;
  x: number;
  y: number;
  d: number;
}

function nearTrapOrDoor(m: TunnelMap, x: number, y: number, r: number): boolean {
  for (const t of m.traps) if (Math.abs(t.x - (x + 0.5)) <= r && Math.abs(t.y - (y + 0.5)) <= r) return true;
  for (const d of m.doors) if (Math.abs(d.x - x) <= 1 && Math.abs(d.y - y) <= 1) return true;
  return false;
}

/** Open chamber cells reachable from the start, away from traps and hatches. */
function candidates(levels: TunnelMap[], dists: Int16Array[], levelsAllowed: number[], minD: number, stance = 2): Spot[] {
  const out: Spot[] = [];
  for (const l of levelsAllowed) {
    const m = levels[l]!;
    for (let y = 1; y < m.height - 1; y++) {
      for (let x = 1; x < m.width - 1; x++) {
        const i = y * m.width + x;
        if (m.cells[i] !== 'floor') continue;
        const d = dists[l]![i]!;
        if (d < minD) continue;
        if (maxStanceAt(m, x + 0.5, y + 0.5) < stance) continue;
        if (nearTrapOrDoor(m, x, y, 1.6)) continue;
        if (m.props.some((p) => p.solidR > 0 && dist(p.x, p.y, x + 0.5, y + 0.5) < 0.9)) continue;
        out.push({ level: l, x: x + 0.5, y: y + 0.5, d });
      }
    }
  }
  return out;
}

function openDirection(m: TunnelMap, x: number, y: number): number {
  let best = 0;
  let bestLen = -1;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 - Math.PI;
    let len = 0;
    while (len < 9 && !isSolid(m, x + Math.cos(a) * (len + 0.5), y + Math.sin(a) * (len + 0.5))) len++;
    if (len > bestLen) {
      bestLen = len;
      best = a;
    }
  }
  return best;
}

function farEnough(chosen: Spot[], s: Spot, sep: number): boolean {
  return chosen.every((c) => c.level !== s.level || dist(c.x, c.y, s.x, s.y) >= sep);
}

function chooseSpot(rng: () => number, pool: Spot[], chosen: Spot[], sep: number): Spot | null {
  const ok = pool.filter((s) => farEnough(chosen, s, sep));
  if (!ok.length) return null;
  // Favour the far end of the pool so the objective is a trek, not a corner away.
  const sorted = ok.slice().sort((a, b) => b.d - a.d);
  const top = sorted.slice(0, Math.max(6, Math.floor(sorted.length * 0.6)));
  return pick(rng, top);
}

function levelExit(levels: TunnelMap[]): { level: number; x: number; y: number } {
  for (const m of levels) {
    for (let i = 0; i < m.cells.length; i++) {
      if (m.cells[i] === 'exit') return { level: m.level, x: i % m.width, y: (i / m.width) | 0 };
    }
  }
  return { level: 0, x: 0, y: 0 };
}

function newMissionState(id: MissionId, seed: number): MissionState {
  return {
    id,
    seed,
    objects: [],
    complete: false,
    progress: 0,
    total: 1,
    fuse: null,
    fuseLen: 0,
    pow: null,
    carrierId: null,
    flash: 0,
    clock: 0,
  };
}

function addObject(ms: MissionState, kind: MissionObjectKind, level: number, x: number, y: number): MissionObject {
  const o: MissionObject = { id: ms.objects.length, kind, level, x, y, done: false };
  ms.objects.push(o);
  return o;
}

/**
 * Applies a mission to a fresh set of levels: where you start, where the objective
 * sits, how many hunters there are and which traps survive. All of it comes from the seed.
 */
export function setupMission(state: SimState, id: MissionId, seed: number): MissionState {
  const def = missionDef(id);
  const rng = mulberry32((seed ^ hashString(id)) >>> 0);
  const levels = state.levels;
  const ms = newMissionState(id, seed);
  state.mission = ms;

  // --- where you come down the shaft ---
  const m0 = levels[0]!;
  const home = globalDistances(levels, 0, Math.floor(m0.spawnX), Math.floor(m0.spawnY));
  const enemyCells = levels.flatMap((m) => m.enemies.map((e) => ({ m, e })));
  void home;
  const entryPick = m0.entries.length ? pick(rng, m0.entries) : { x: m0.spawnX, y: m0.spawnY };
  const start = { level: 0, x: entryPick.x, y: entryPick.y, d: 0 };
  m0.spawnX = start.x;
  m0.spawnY = start.y;
  m0.spawnAngle = openDirection(m0, start.x, start.y);
  const fromStart = globalDistances(levels, 0, Math.floor(start.x), Math.floor(start.y));

  // --- the objective ---
  const exit = levelExit(levels);
  const spots: Spot[] = [];
  const place = (kind: MissionObjectKind, lvls: number[], minD: number, sep = 8, stance = 2): Spot => {
    let pool = candidates(levels, fromStart, lvls, minD, stance);
    if (!pool.length) pool = candidates(levels, fromStart, lvls, Math.floor(minD / 2), 1);
    if (!pool.length) pool = candidates(levels, fromStart, [0, 1], 6, 1);
    const s = chooseSpot(rng, pool, spots, sep) ?? pool[0]!;
    spots.push(s);
    addObject(ms, kind, s.level, s.x, s.y);
    return s;
  };
  let anchor: Spot | null = null;

  /** Put the object inside one of the named rooms, away from traps and hatches. */
  const placeIn = (kind: MissionObjectKind, homes: [number, string][], stance = 2, sep = 3): Spot => {
    const allowed = homes.filter(([l]) => def.levels.includes(l));
    for (const [level, roomId] of shuffle(rng, allowed.length ? allowed : homes)) {
      const room = levels[level]!.rooms.find((r) => r.id === roomId);
      if (!room) continue;
      const pool = candidates(levels, fromStart, [level], 0, stance).filter(
        (c) => c.x > room.x0 && c.x < room.x1 + 1 && c.y > room.y0 && c.y < room.y1 + 1 && !levels[level]!.items.some((it) => dist(it.x, it.y, c.x, c.y) < 1),
      );
      const s = chooseSpot(rng, pool, spots, sep);
      if (!s) continue;
      spots.push(s);
      addObject(ms, kind, s.level, s.x, s.y);
      return s;
    }
    return place(kind, def.levels, 12, sep, stance);
  };

  switch (id) {
    case 'rescue_pow':
      anchor = placeIn('pow', [[1, 'cells']]);
      ms.total = 1;
      break;
    case 'intel_docs':
      anchor = placeIn('docs', [[1, 'conference'], [1, 'officer']]);
      break;
    case 'destroy_cache':
      anchor = placeIn('cache', [[0, 'store'], [1, 'supply']]);
      ms.fuseLen = FUSE_CACHE;
      break;
    case 'radio_codebook':
      anchor = placeIn('radio', [[1, 'radio']]);
      break;
    case 'map_network':
      ms.total = 4;
      for (const home of shuffle(rng, [[0, 'junction'], [0, 'shrine'], [0, 'well'], [0, 'kitchen'], [1, 'conference'], [1, 'aid'], [1, 'lantern'], [1, 'cistern']] as [number, string][]).slice(0, 4)) {
        placeIn('marker', [home], 1);
      }
      break;
    case 'dog_tags':
      anchor = placeIn('tags', [[0, 'collapse'], [1, 'collapse']], 1);
      break;
    case 'ammo_store': {
      anchor = placeIn('ammostore', [[1, 'ammo']]);
      const toExit = bfsDistances(levels[1]!, Math.floor(anchor.x), Math.floor(anchor.y))[exit.y * levels[1]!.width + exit.x]!;
      ms.fuseLen = Math.min(120, Math.ceil(Math.max(0, toExit) / 0.8 + 14));
      break;
    }
    case 'officer_case':
      ms.total = 1;
      break;
    case 'hospital_intel': {
      anchor = placeIn('ledger', [[1, 'aid']]);
      ms.total = 3;
      const pool = candidates(levels, fromStart, [1], 0, 1).filter(
        (s) => dist(s.x, s.y, anchor!.x, anchor!.y) > 1.2 && dist(s.x, s.y, anchor!.x, anchor!.y) < 3.2,
      );
      for (const s of shuffle(rng, pool).slice(0, 2)) addObject(ms, 'medcrate', 1, s.x, s.y);
      while (ms.objects.filter((o) => o.kind === 'medcrate').length < 2) {
        addObject(ms, 'medcrate', 1, anchor.x + (ms.objects.length % 2 ? 1.0 : -1.0), anchor.y + 0.1);
      }
      break;
    }
    case 'recon_film':
      anchor = placeIn('camera', [[0, 'shrine'], [1, 'cistern'], [0, 'well']], 1);
      break;
  }

  seedFurniture(levels, mulberry32((seed ^ hashString(id) ^ 0xf00d) >>> 0), id, [{ level: 0, x: start.x, y: start.y }]);
  seedChains(state, mulberry32((seed ^ hashString(id) ^ 0xc4a1) >>> 0), id, [{ level: 0, x: start.x, y: start.y }]);
  seedTrapRooms(state, mulberry32((seed ^ hashString(id) ^ 0x7a9b) >>> 0), [{ level: 0, x: start.x, y: start.y }]);

  // --- who is down there ---
  const keep = shuffle(rng, enemyCells.map((c) => c.e));
  for (const m of levels) m.enemies = [];
  const target = def.enemies;
  let nextId = 100;
  const add = (e: Enemy, level: number): void => {
    levels[level]!.enemies.push(e);
  };
  const remaining = (): number => levels.reduce((n, m) => n + m.enemies.length, 0);
  const placed = new Set<Enemy>();
  if (anchor) {
    // The nearest authored beats are the guards on the objective; the room itself decides who they are.
    const a = anchor;
    const near = keep
      .map((e) => ({ e, lvl: enemyCells.find((c) => c.e === e)!.m.level }))
      .filter((c) => c.lvl === a.level)
      .map((c) => ({ ...c, d: dist(c.e.x, c.e.y, a.x, a.y) }))
      .sort((p, q) => p.d - q.d);
    for (const c of near.slice(0, def.guards)) {
      add(c.e, c.lvl);
      placed.add(c.e);
    }
    const m = levels[a.level]!;
    const dd = bfsDistances(m, Math.floor(a.x), Math.floor(a.y), 7);
    const ring: number[] = [];
    for (let i = 0; i < dd.length; i++) if (dd[i]! >= 3 && dd[i]! <= 6 && m.cells[i] === 'floor') ring.push(i);
    for (let g = placed.size; g < def.guards && ring.length; g++) {
      const c = ring.splice(Math.floor(rng() * ring.length), 1)[0]!;
      add(makeEnemy(m, nextId++, (c % m.width) + 0.5, ((c / m.width) | 0) + 0.5), a.level);
    }
  }
  if (id === 'officer_case') {
    const hq = keep.find((e) => levels[1]!.rooms.some((r) => r.id === 'conference' && e.x >= r.x0 && e.x < r.x1 + 1 && e.y >= r.y0 && e.y < r.y1 + 1) || (e.patrol[1] && e.patrol[1].x >= 22 && e.patrol[1].x < 32 && e.patrol[1].y >= 3 && e.patrol[1].y < 8));
    if (hq) {
      add(hq, enemyCells.find((c) => c.e === hq)!.m.level);
      placed.add(hq);
    }
  }
  for (const e of keep) {
    if (remaining() >= target) break;
    if (placed.has(e)) continue;
    const lvl = enemyCells.find((c) => c.e === e)!.m.level;
    if (dist(e.x, e.y, start.x, start.y) < 12 && lvl === 0) continue;
    add(e, lvl);
  }
  const farPool = candidates(levels, fromStart, [0, 1], 16, 1);
  while (remaining() < target && farPool.length) {
    const s = farPool.splice(Math.floor(rng() * farPool.length), 1)[0]!;
    add(makeEnemy(levels[s.level]!, nextId++, s.x, s.y), s.level);
  }
  if (id === 'officer_case') {
    const all = levels.flatMap((m) => m.enemies);
    const inHq = all.filter((e) => levels[1]!.enemies.includes(e) && levels[1]!.rooms.some((r) => (r.id === 'conference' || r.id === 'officer') && e.x >= r.x0 && e.x < r.x1 + 1 && e.y >= r.y0 && e.y < r.y1 + 1));
    const officer = inHq.length ? pick(rng, inHq) : pick(rng, all);
    officer.variant = 4;
    officer.hp = 3;
    officer.officer = true;
    ms.carrierId = officer.id;
  }

  // --- traps that survived the night ---
  for (const m of levels) {
    m.traps = m.traps.filter((t) => {
      const nearObj = ms.objects.some((o) => o.level === m.level && dist(o.x, o.y, t.x, t.y) < 2.5);
      const nearStart = m.level === 0 && dist(start.x, start.y, t.x, t.y) < 3;
      return nearObj || nearStart || rng() > 0.2;
    });
  }

  // --- pits, digs, signs, gear and the quiet ones ---
  resetExtraIds();
  const salted = (salt: number): (() => number) => mulberry32((seed ^ hashString(id) ^ salt) >>> 0);
  const avoid = [{ level: 0, x: start.x, y: start.y }, { level: exit.level, x: exit.x + 0.5, y: exit.y + 0.5 }, ...ms.objects.map((o) => ({ level: o.level, x: o.x, y: o.y }))];
  seedPits(state, salted(0x91a1), fromStart, avoid);
  seedDigs(state, salted(0x5d16), fromStart, avoid);
  seedTools(state, salted(0x700f), fromStart, avoid);
  seedSigns(state, salted(0x51c9), fromStart, avoid);
  seedExtraEnemies(state, salted(0xe4e1), fromStart, { level: 0, x: start.x, y: start.y }, 1 + Math.floor(salted(0xe4e2)() * 2));

  // --- terrain, supplies, and the two switches ---
  seedTerrain(state, salted(0x7e44), fromStart, avoid);
  seedSupplies(state, salted(0x5b91), fromStart, avoid);
  if (!state.options.enemies) {
    const officer = levels.flatMap((m) => m.enemies).find((e) => e.officer);
    if (officer && ms.carrierId !== null) {
      const lvl = levels.findIndex((m) => m.enemies.includes(officer));
      addObject(ms, 'mapcase', lvl, officer.x, officer.y);
      ms.carrierId = null;
    }
    for (const m of levels) m.enemies = [];
  }
  if (state.options.layout === 'twisted') seedPortals(state, salted(0x907a), fromStart, avoid);

  // --- kit ---
  const p = state.player;
  p.x = start.x;
  p.y = start.y;
  p.angle = m0.spawnAngle;
  p.z = floorAt(m0, p.x, p.y);
  p.ammo = id === 'officer_case' ? PISTOL_AMMO_START + 6 : PISTOL_AMMO_START;
  if (id === 'destroy_cache' || id === 'ammo_store') give(p, 'charge');
  return ms;
}

export function objectiveHud(state: SimState): { title: string; line: string; extra: string } {
  const ms = state.mission;
  if (!ms) return { title: 'ESCAPE', line: 'GO TO EXIT', extra: '' };
  const def = missionDef(ms.id);
  const left = (n: number): string => `${Math.max(0, Math.ceil(n))}S`;
  let line = '';
  let extra = '';
  const exitLine = 'GO TO EXIT';
  switch (ms.id) {
    case 'rescue_pow':
      line = ms.pow ? 'ESCORT POW TO EXIT' : 'LOCATE AND FREE POW';
      break;
    case 'intel_docs':
      line = ms.complete ? 'DOCUMENTS TO EXIT' : 'FIND DOCUMENTS';
      break;
    case 'destroy_cache':
      if (ms.complete) line = exitLine;
      else if (ms.fuse !== null) {
        line = 'GET CLEAR OF CACHE';
        extra = `FUSE ${left(ms.fuse)}`;
      } else line = 'SET CHARGE ON CACHE';
      break;
    case 'radio_codebook':
      line = ms.complete ? 'CODEBOOK TO EXIT' : 'FIND RADIO. TAKE CODEBOOK';
      break;
    case 'map_network':
      line = ms.complete ? exitLine : 'MARK SURVEY POINTS';
      extra = `MARKED ${ms.progress}/${ms.total}`;
      break;
    case 'dog_tags':
      line = ms.complete ? 'TAGS TO EXIT' : 'FIND CPL REYES. TAKE TAGS';
      break;
    case 'ammo_store':
      if (ms.fuse !== null) {
        line = 'EXIT BEFORE DETONATION';
        extra = `FUSE ${left(ms.fuse)}`;
      } else line = ms.complete ? exitLine : 'SET CHARGE IN AMMO STORE';
      break;
    case 'officer_case':
      line = ms.complete ? 'MAP CASE TO EXIT' : ms.objects.some((o) => o.kind === 'mapcase') ? 'TAKE MAP CASE' : 'FIND VC OFFICER';
      break;
    case 'hospital_intel':
      line = ms.complete ? exitLine : 'GET LEDGER. LOG SUPPLIES';
      extra = `FOUND ${ms.progress}/${ms.total}`;
      break;
    case 'recon_film':
      line = ms.complete ? 'FILM TO EXIT' : 'FIND CAMERA';
      break;
  }
  return { title: def.name, line, extra };
}

function levelOf(state: SimState): number {
  return state.map.level;
}

function nearestObject(state: SimState, reach: number): MissionObject | null {
  const ms = state.mission;
  if (!ms) return null;
  const p = state.player;
  let best: MissionObject | null = null;
  let bd = reach;
  for (const o of ms.objects) {
    if (o.done || o.level !== levelOf(state) || o.kind === 'charge') continue;
    const d = dist(p.x, p.y, o.x, o.y);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

const TAKEN_AS: Partial<Record<MissionObjectKind, ItemKind>> = {
  docs: 'intel',
  radio: 'codebook',
  tags: 'tags',
  mapcase: 'mapcase',
  ledger: 'ledger',
  camera: 'camera',
};

const PROMPTS: Record<string, string> = {
  pow: 'FREE POW',
  cache: 'SET CHARGE',
  ammostore: 'SET CHARGE',
  marker: 'MARK POINT',
  docs: 'TAKE DOCUMENTS',
  radio: 'TAKE CODEBOOK',
  tags: 'TAKE TAGS',
  mapcase: 'TAKE MAP CASE',
  ledger: 'TAKE LEDGER',
  medcrate: 'LOG SUPPLIES',
  camera: 'TAKE FILM',
};

/** The short prompt for whatever E would act on, or null. */
export function objectPrompt(state: SimState): string | null {
  const o = nearestObject(state, INTERACT_REACH);
  if (!o) return null;
  if ((o.kind === 'cache' || o.kind === 'ammostore') && state.mission?.fuse !== null) return null;
  return PROMPTS[o.kind] ?? null;
}

/** What E would do on a mission object right now, for a prompt-free HUD flash and tests. */
export function missionInteract(state: SimState, h: MissionHooks): boolean {
  const ms = state.mission;
  if (!ms) return false;
  const o = nearestObject(state, INTERACT_REACH);
  if (!o) return false;
  const p = state.player;
  switch (o.kind) {
    case 'pow':
      o.done = true;
      ms.pow = { x: o.x, y: o.y, level: o.level, phase: 0, wait: 0, moving: false };
      ms.progress = 1;
      ms.complete = true;
      h.push({ type: 'objective', step: 'free' });
      h.noise(o.x, o.y, 6);
      h.say('POW FREED.', 4);
      return true;
    case 'cache':
    case 'ammostore': {
      if (ms.fuse !== null) return true;
      if (!take(p, 'charge')) {
        h.say('NO CHARGE.', 3);
        return true;
      }
      o.done = true;
      ms.fuse = ms.fuseLen;
      addObject(ms, 'charge', o.level, o.x + 0.35, o.y + 0.25);
      if (o.kind === 'ammostore') {
        ms.complete = true;
        ms.progress = 1;
      }
      h.push({ type: 'objective', step: 'plant' });
      h.noise(o.x, o.y, 5);
      h.say('CHARGE SET. FUSE LIT.', 3);
      return true;
    }
    case 'marker':
      o.done = true;
      ms.progress += 1;
      h.push({ type: 'objective', step: 'chart' });
      if (ms.progress >= ms.total) {
        ms.complete = true;
        h.push({ type: 'objective', step: 'done' });
      }
      h.say('POINT MARKED.', 2.5);
      return true;
    default:
      o.done = true;
      ms.progress += 1;
      if (TAKEN_AS[o.kind]) give(p, TAKEN_AS[o.kind]!);
      h.push({ type: 'objective', step: 'take' });
      h.noise(p.x, p.y, 3);
      if (ms.progress >= ms.total) {
        ms.complete = true;
        h.push({ type: 'objective', step: 'done' });
      }
      h.say('TAKEN.', 2.5);
      return true;
  }
}

/** True when stepping on the exit should end the mission. Otherwise flashes the objective plate. */
export function exitAllowed(state: SimState, h: MissionHooks): boolean {
  const ms = state.mission;
  if (!ms) return true;
  const p = state.player;
  let ok = ms.complete;
  if (ms.id === 'rescue_pow' && ms.pow) {
    ok = ms.pow.level === levelOf(state) && dist(p.x, p.y, ms.pow.x, ms.pow.y) < 4.5;
  }
  if (ms.id === 'destroy_cache') ok = ms.complete;
  if (!ok) {
    if (ms.flash <= 0) h.push({ type: 'objective', step: 'blocked' });
    ms.flash = 1.4;
  }
  return ok;
}

const powPaths = new WeakMap<MissionState, { path: { x: number; y: number }[]; t: number }>();

function updatePow(state: SimState, dt: number, h: MissionHooks): void {
  const ms = state.mission!;
  const pow = ms.pow;
  if (!pow) return;
  const p = state.player;
  const lvl = levelOf(state);
  if (pow.level !== lvl) {
    pow.wait += dt;
    pow.moving = false;
    if (pow.wait > 1.8) {
      pow.level = lvl;
      pow.x = p.x - Math.cos(p.angle) * 0.9;
      pow.y = p.y - Math.sin(p.angle) * 0.9;
      if (isSolid(state.map, pow.x, pow.y)) {
        pow.x = p.x;
        pow.y = p.y;
      }
      pow.wait = 0;
    }
    return;
  }
  const d = dist(p.x, p.y, pow.x, pow.y);
  pow.moving = false;
  if (d > 1.5) {
    let rec = powPaths.get(ms);
    if (!rec) {
      rec = { path: [], t: 0 };
      powPaths.set(ms, rec);
    }
    rec.t -= dt;
    if (rec.t <= 0 || !rec.path.length) {
      rec.path = findPath(state.map, pow.x, pow.y, p.x, p.y);
      rec.t = 0.4;
    }
    const next = rec.path[0];
    if (next) {
      const dx = next.x - pow.x;
      const dy = next.y - pow.y;
      const len = Math.hypot(dx, dy);
      const step = Math.min(len, 0.78 * dt);
      if (len < 0.08) rec.path.shift();
      else {
        pow.x += (dx / len) * step;
        pow.y += (dy / len) * step;
        pow.moving = true;
        pow.phase += step * 3;
      }
    }
    if (pow.moving && Math.floor(state.time * 1.4) !== Math.floor((state.time - dt) * 1.4)) h.noise(pow.x, pow.y, 2.5);
  }
}

function blast(state: SimState, ms: MissionState, h: MissionHooks): void {
  const charge = ms.objects.find((o) => o.kind === 'charge' && !o.done);
  if (!charge) return;
  charge.done = true;
  h.push({ type: 'mission_blast' });
  h.noise(charge.x, charge.y, 30);
  state.flash = 1;
  state.shake = 1;
  state.blastT = 0;
  const p = state.player;
  const same = charge.level === levelOf(state);
  const d = same ? dist(p.x, p.y, charge.x, charge.y) : 99;
  if (ms.id === 'ammo_store') {
    if (state.mode === 'playing') h.die('CAVE-IN.');
    return;
  }
  ms.complete = true;
  const cache = ms.objects.find((o) => o.kind === 'cache');
  if (cache) cache.done = true;
  if (d < 4.5) h.die('CAUGHT IN BLAST.');
  else if (d < 9) h.hurt(0.5, 'CAUGHT IN BLAST.');
}

export function updateMission(state: SimState, dt: number, h: MissionHooks): void {
  const ms = state.mission;
  if (!ms || state.mode !== 'playing') return;
  ms.clock += dt;
  ms.flash = Math.max(0, ms.flash - dt);
  updatePow(state, dt, h);

  if (ms.fuse !== null) {
    const before = ms.fuse;
    ms.fuse -= dt;
    const beat = ms.fuse < 6 ? 2 : 1;
    if (Math.floor(before * beat) !== Math.floor(ms.fuse * beat)) h.push({ type: 'fuse_tick' });
    if (ms.fuse <= 0) {
      ms.fuse = null;
      blast(state, ms, h);
    }
  }

  if (ms.id === 'officer_case' && ms.carrierId !== null && !ms.objects.some((o) => o.kind === 'mapcase')) {
    for (const m of state.levels) {
      const e = m.enemies.find((x) => x.id === ms.carrierId);
      if (e && e.state === 'dead') {
        addObject(ms, 'mapcase', m.level, e.x, e.y);
        h.say('OFFICER DOWN. TAKE THE CASE.', 3);
      }
    }
  }
}

/** Objects to draw on the current level (taken ones are the renderer's call). */
export function visibleObjects(state: SimState): MissionObject[] {
  const ms = state.mission;
  return ms ? ms.objects.filter((o) => o.level === state.map.level) : [];
}
