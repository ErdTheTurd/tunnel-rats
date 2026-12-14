import type { CellKind, Door, Enemy, ListenPoint, Prop, Trap, TunnelMap } from './types';

/**
 * Two dug levels, 52x36 each. Legend:
 *  # clay   . floor   E spawn   X exit   L listening spot
 *  T tripwire (mine)   G tripwire grenade   U punji pit under a cover
 *  e hunter   C crate   B canteen   P timber support   R root cluster
 *  A ammo   K prying bar   S sleeping mat   M aid kit
 *  h wooden hatch   H bamboo hatch   J barred hatch (needs the bar)
 *  a arrow trap  c grenade in a can  m spiked mace  w bamboo whip  d deadfall
 *  r hanging viper  x hornet box  k collapsing floor  n cartridge on a nail  f flooded false tunnel
 *  V hidden floor trapdoor with a spike board beneath
 *  v hidden floor trapdoor   ^ hidden ceiling hatch (pairs with v in the level above)
 */
const LEVEL0_ROWS = [
  '####################################################',
  '####################################################',
  '###.E.########################......################',
  '###...###########.....#######..C.....#########....##',
  '####.###########.......##........e...########......#',
  '####T###########..S.S..##P###............####.S.S..#',
  '####P########...........d.###.B...A..###...w.......#',
  '####...######h##..S..K.#######......#########......#',
  '###....####...###.....#######################..B...#',
  '###f##R####.#################################....A.#',
  '###B##...##.######......######################....##',
  '########......R##........###..G...##################',
  '###########a##.##........###L####.####......########',
  '###########.##.c.....C....m..####.###...A....#######',
  '#########...#####..U.....########...J......C.#######',
  '#########k#######.....e..############........#######',
  '#########.########......#############.....A..#######',
  '#########..#########.#################......########',
  '##########.#########.###############################',
  '#########.v.######..R###############################',
  '#####..n....######.#################################',
  '#####.############.#################################',
  '#####T############.r..###.....######################',
  '####..###############.##.B.....#####################',
  '####.################.....P......###################',
  '####.###################.......#.......#############',
  '####A###################...V...#######.####......###',
  '####.###################.......#######G###........##',
  '###......################.....########.###.C..x...##',
  '##....R...############################.......A....##',
  '##.CC.....################################........##',
  '##........################################......B.##',
  '##.....B..#################################......###',
  '###......###########################################',
  '####################################################',
  '####################################################',
];

const LEVEL1_ROWS = [
  '####################################################',
  '####################################################',
  '####################################################',
  '####################################################',
  '#######.......###.....##############################',
  '######.......A.#........L...########################',
  '######..S......#..C....####...######################',
  '######.................######...####################',
  '######..S......#.....B.########....#################',
  '######.C..x.B..#...C...###########.#################',
  '#######.......###.....############.#################',
  '##########.######################P..w..####......###',
  '##########.###########################.###.R......##',
  '##########.###########################.U.d........##',
  '##########.###############################..e.....##',
  '##########...#############################...U....##',
  '############.#############################.....e..##',
  '############.############################.........##',
  '########......###########################.#......###',
  '#######...^....#######################....##########',
  '#######........#######################.#############',
  '#######..M........####################T#############',
  '#######.....B..##.####################.#############',
  '#######........##...R#############.H.....###########',
  '########......######.#####P...####.#####.###########',
  '####################.####......###.#####.###########',
  '####################..m....^....a.e#####..G..#######',
  '####################.####......#############.#######',
  '####################r####......#############c#######',
  '####################.#####....##############...#####',
  '#################.........####################...###',
  '#######......#..n.#######.A.#################.....##',
  '######..A......#########.C...################..B..##',
  '######.C..R.B.##########.....################...X.##',
  '#######......############...##################...###',
  '####################################################',
];

export const LEVEL_ROWS: string[][] = [LEVEL0_ROWS, LEVEL1_ROWS];

export function hash2(x: number, y: number, salt = 0): number {
  let n = (Math.imul(x + 1, 73856093) ^ Math.imul(y + 7, 19349663) ^ Math.imul(salt + 3, 83492791)) >>> 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, y: number, scale: number, salt: number): number {
  const gx = x / scale;
  const gy = y / scale;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, salt);
  const b = hash2(x0 + 1, y0, salt);
  const c = hash2(x0, y0 + 1, salt);
  const d = hash2(x0 + 1, y0 + 1, salt);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

function blur(src: number[], w: number, h: number, passes: number): number[] {
  let cur = src;
  for (let p = 0; p < passes; p++) {
    const next = cur.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = cur[y * w + x]! * 2;
        let n = 2;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          sum += cur[ny * w + nx]!;
          n += 1;
        }
        next[y * w + x] = sum / n;
      }
    }
    cur = next;
  }
  return cur;
}

const DOOR_MARKS = new Set(['h', 'H', 'J', 'v', 'V', '^']);

const WIRE_MARKS: Record<string, Trap['kind']> = { T: 'tripwire', G: 'grenade', c: 'canwire', a: 'arrow', m: 'mace', w: 'whip', d: 'deadfall' };
const SPOT_MARKS: Record<string, Trap['kind']> = { r: 'viper', x: 'hornets', k: 'collapse', n: 'nail', f: 'flood' };

/** Raised shelves, as [x0, y0, x1, y1, height]. Reached by hopping from a crouch or stand. */
const LEDGES: number[][][] = [
  [[20, 7, 22, 7, 0.27]],
  [[12, 5, 14, 5, 0.27]],
];

function buildLevel(level: number, rows: string[]): TunnelMap {
  const height = rows.length;
  const width = rows[0]!.length;
  const at = (x: number, y: number): string => (x < 0 || y < 0 || x >= width || y >= height ? '#' : rows[y]![x] ?? '#');
  const cells: CellKind[] = new Array(width * height).fill('wall');
  const traps: Trap[] = [];
  const listenPoints: ListenPoint[] = [];
  const props: Prop[] = [];
  const doors: Door[] = [];
  const enemySpots: { x: number; y: number }[] = [];
  const doorGrid: number[] = new Array(width * height).fill(-1);
  const marks = new Map<string, string>();
  let spawnX = 1.5;
  let spawnY = 1.5;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ch = at(x, y);
      const i = y * width + x;
      if (ch === '#') continue;
      cells[i] = ch === 'X' ? 'exit' : 'floor';
      const cx = x + 0.5;
      const cy = y + 0.5;
      switch (ch) {
        case 'E':
          spawnX = cx;
          spawnY = cy;
          break;
        case 'L':
          listenPoints.push({ id: `scrape-${level}-${x}-${y}`, x: cx, y: cy, fired: false });
          break;
        case 'C':
          props.push({ kind: 'crate', x: cx, y: cy, solidR: 0.34 });
          break;
        case 'B':
          props.push({ kind: 'canteen', x: x + 0.62, y: y + 0.55, solidR: 0 });
          break;
        case 'R':
          props.push({ kind: 'root', x: cx, y: cy, solidR: 0 });
          marks.set(`${x},${y}`, ch);
          break;
        case 'P':
          marks.set(`${x},${y}`, ch);
          break;
        case 'A':
          props.push({ kind: 'ammo', x: cx, y: cy, solidR: 0, pickup: true });
          break;
        case 'K':
          props.push({ kind: 'bar', x: cx, y: cy, solidR: 0, pickup: true });
          break;
        case 'M':
          props.push({ kind: 'medkit', x: cx, y: cy, solidR: 0, pickup: true });
          break;
        case 'S':
          props.push({ kind: 'mat', x: cx, y: cy, solidR: 0 });
          break;
        case 'e':
          enemySpots.push({ x: cx, y: cy });
          break;
        case 'T':
        case 'G':
        case 'c':
        case 'a':
        case 'm':
        case 'w':
        case 'd': {
          const alongX = at(x - 1, y) === '#' && at(x + 1, y) === '#';
          const inset = 0.03;
          traps.push({
            id: `t${level}-${traps.length}`,
            x: cx,
            y: cy,
            facing: alongX ? Math.PI / 2 : 0,
            armed: true,
            noticed: false,
            kind: WIRE_MARKS[ch]!,
            axis: alongX ? 'x' : 'y',
            x0: alongX ? x - inset : cx,
            y0: alongX ? cy : y - inset,
            x1: alongX ? x + 1 + inset : cx,
            y1: alongX ? cy : y + 1 + inset,
          });
          break;
        }
        case 'r':
        case 'x':
        case 'k':
        case 'n':
        case 'f':
          traps.push({
            id: `t${level}-${traps.length}`,
            x: cx,
            y: cy,
            facing: 0,
            armed: true,
            noticed: false,
            kind: SPOT_MARKS[ch]!,
            axis: 'x',
            x0: x,
            y0: y,
            x1: x + 1,
            y1: y + 1,
          });
          break;
        case 'U':
          traps.push({
            id: `t${level}-${traps.length}`,
            x: cx,
            y: cy,
            facing: 0,
            armed: true,
            noticed: false,
            kind: 'punji',
            axis: 'x',
            x0: x,
            y0: y,
            x1: x + 1,
            y1: y + 1,
          });
          break;
        default:
          break;
      }
      if (DOOR_MARKS.has(ch)) {
        const kind = ch === 'v' || ch === 'V' ? 'floor' : ch === '^' ? 'ceiling' : 'hatch';
        const door: Door = {
          id: doors.length,
          kind,
          x,
          y,
          material: ch === 'h' ? 'wood' : 'bamboo',
          open: 0,
          wantOpen: false,
          hidden: kind !== 'hatch',
          revealed: kind === 'hatch',
          locked: ch === 'J',
          spikes: ch === 'V',
          link: null,
        };
        doorGrid[i] = door.id;
        doors.push(door);
      }
    }
  }

  const baseFloor = new Array<number>(width * height).fill(0);
  const baseCeil = new Array<number>(width * height).fill(0.7);
  const openNeighbours = (x: number, y: number): number => {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx || dy) && at(x + dx, y + dy) !== '#') n++;
      }
    }
    return n;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const n = openNeighbours(x, y);
      const drift = (smoothNoise(x + level * 17, y, 6, 21) - 0.5) * 0.34;
      baseFloor[i] = drift + (hash2(x, y, 1) - 0.5) * 0.04;
      let c = 0.62 + (smoothNoise(x, y + level * 9, 4, 33) - 0.5) * 0.3 + (hash2(x, y, 2) - 0.5) * 0.08;
      if (n >= 7) c += 0.34;
      if (n <= 2) c -= 0.1;
      baseCeil[i] = c;
    }
  }
  const floorZ = blur(baseFloor, width, height, 2);
  const ceilZ = blur(baseCeil, width, height, 1);
  for (let i = 0; i < ceilZ.length; i++) {
    ceilZ[i] = Math.max(ceilZ[i]!, floorZ[i]! + 0.46);
  }
  for (const d of doors) {
    const i = d.y * width + d.x;
    if (d.kind === 'hatch') {
      floorZ[i] = (floorZ[i - 1]! + floorZ[i + 1]!) / 2;
    }
  }

  for (const [x0, y0, x1, y1, h] of LEDGES[level] ?? []) {
    for (let y = y0!; y <= y1!; y++) {
      for (let x = x0!; x <= x1!; x++) {
        const i = y * width + x;
        if (cells[i] === 'wall') continue;
        floorZ[i] = floorZ[i]! + h!;
        ceilZ[i] = ceilZ[i]! + h! + 0.05;
      }
    }
  }

  // Pit traps sit in a roomier dug-out so a hop has headroom to clear them; the viper hangs from a high root-filled roof.
  for (const t of traps) {
    const pit = t.kind === 'punji' || t.kind === 'collapse';
    if (!pit && t.kind !== 'viper') continue;
    const r = pit ? 2 : 1;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const i = (Math.floor(t.y) + dy) * width + Math.floor(t.x) + dx;
        if (cells[i] === 'wall') continue;
        ceilZ[i] = Math.max(ceilZ[i]!, floorZ[i]! + (pit ? 0.9 : 0.8));
      }
    }
  }

  const wallTex = new Array<number>(width * height).fill(0);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (cells[y * width + x] !== 'wall') continue;
      const r = hash2(x, y, 9);
      wallTex[y * width + x] = r < 0.45 ? 0 : r < 0.75 ? 1 : 3;
    }
  }
  for (const [key, kind] of marks) {
    const [mx, my] = key.split(',').map(Number) as [number, number];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = mx + dx;
      const ny = my + dy;
      if (at(nx, ny) !== '#') continue;
      wallTex[ny * width + nx] = kind === 'P' ? 4 : 2;
    }
  }
  for (const d of doors) {
    if (d.kind === 'hatch') {
      wallTex[d.y * width + d.x] = d.locked ? 7 : d.material === 'wood' ? 5 : 6;
    }
  }

  const map: TunnelMap = {
    width,
    height,
    cells,
    floorZ,
    ceilZ,
    wallTex,
    props,
    spawnX,
    spawnY,
    spawnAngle: Math.PI / 2,
    traps,
    listenPoints,
    doors,
    enemies: [],
    doorGrid,
    level,
  };
  for (const trap of traps) {
    if (trap.kind !== 'flood') continue;
    const d = bfsDistances(map, Math.floor(trap.x), Math.floor(trap.y), 4);
    trap.region = [];
    for (let i = 0; i < d.length; i++) if (d[i]! >= 0) trap.region.push({ x: i % width, y: Math.floor(i / width) });
  }
  enemySpots.forEach((s, n) => map.enemies.push(makeEnemy(map, level * 10 + n, s.x, s.y)));
  return map;
}

export function walkable(map: TunnelMap, cx: number, cy: number): boolean {
  if (cx < 0 || cy < 0 || cx >= map.width || cy >= map.height) return false;
  return map.cells[cy * map.width + cx] !== 'wall';
}

/** 4-connected BFS over open cells; hatches count as open (hunters push them aside). */
export function bfsDistances(map: TunnelMap, sx: number, sy: number, maxSteps = 999): Int16Array {
  const dist = new Int16Array(map.width * map.height).fill(-1);
  if (!walkable(map, sx, sy)) return dist;
  const q: number[] = [sy * map.width + sx];
  dist[q[0]!] = 0;
  for (let h = 0; h < q.length; h++) {
    const i = q[h]!;
    const d = dist[i]!;
    if (d >= maxSteps) continue;
    const x = i % map.width;
    const y = (i / map.width) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (!walkable(map, nx, ny)) continue;
      const j = ny * map.width + nx;
      if (dist[j] !== -1) continue;
      dist[j] = d + 1;
      q.push(j);
    }
  }
  return dist;
}

export function findPath(
  map: TunnelMap,
  fx: number,
  fy: number,
  tx: number,
  ty: number,
): { x: number; y: number }[] {
  const sx = Math.floor(fx);
  const sy = Math.floor(fy);
  const gx = Math.floor(tx);
  const gy = Math.floor(ty);
  if (!walkable(map, sx, sy) || !walkable(map, gx, gy)) return [];
  const w = map.width;
  const prev = new Int32Array(w * map.height).fill(-2);
  const start = sy * w + sx;
  prev[start] = -1;
  const q = [start];
  const goal = gy * w + gx;
  for (let h = 0; h < q.length && prev[goal] === -2; h++) {
    const i = q[h]!;
    const x = i % w;
    const y = (i / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (!walkable(map, nx, ny)) continue;
      const j = ny * w + nx;
      if (prev[j] !== -2) continue;
      prev[j] = i;
      q.push(j);
    }
  }
  if (prev[goal] === -2) return [];
  const out: { x: number; y: number }[] = [];
  for (let i = goal; i !== -1 && i !== start; i = prev[i]!) {
    out.push({ x: (i % w) + 0.5, y: Math.floor(i / w) + 0.5 });
  }
  return out.reverse();
}

export function makeEnemy(map: TunnelMap, id: number, x: number, y: number): Enemy {
  const d = bfsDistances(map, Math.floor(x), Math.floor(y), 9);
  const pool: number[] = [];
  for (let i = 0; i < d.length; i++) if (d[i]! >= 3) pool.push(i);
  const patrol: { x: number; y: number }[] = [{ x, y }];
  const want = 3;
  for (let k = 0; k < want && pool.length; k++) {
    const pick = pool[Math.floor(hash2(id, k, 77) * pool.length) % pool.length]!;
    patrol.push({ x: (pick % map.width) + 0.5, y: Math.floor(pick / map.width) + 0.5 });
  }
  return {
    id,
    variant: id % 4,
    x,
    y,
    facing: hash2(id, 3, 5) * Math.PI * 2 - Math.PI,
    hp: 2,
    state: 'patrol',
    stateT: 1 + hash2(id, 1, 5) * 2,
    patrol,
    patrolIdx: 0,
    target: null,
    path: [],
    repathT: 0,
    attackCd: 0,
    windup: 0,
    stepT: 0,
    walkPhase: 0,
    voiceT: 2 + hash2(id, 2, 5) * 3,
    moving: false,
    seesPlayer: false,
    hitFlash: 0,
    deadT: 0,
    alert: 0,
  };
}

export function createLevels(): TunnelMap[] {
  const levels = LEVEL_ROWS.map((rows, i) => buildLevel(i, rows));
  for (const a of levels) {
    for (const d of a.doors) {
      if (d.kind !== 'floor') continue;
      const below = levels[a.level + 1];
      const pair = below?.doors.find((o) => o.kind === 'ceiling' && o.x === d.x && o.y === d.y);
      if (below && pair) {
        d.link = { level: below.level, door: pair.id };
        pair.link = { level: a.level, door: d.id };
      }
    }
  }
  return levels;
}
