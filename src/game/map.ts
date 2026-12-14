import type { CellKind, ListenPoint, Prop, Trap, TunnelMap } from './types';

/**
 * Hand-dug Cu Chi style tunnel: shaft, bends, a drop into a chamber, a squeeze,
 * a dead-end nook, a listening spot and a last chamber with the exit.
 * Legend: # clay, . floor, E spawn, X exit, T tripwire, L listen cue,
 * C crate, B canteen, P timber support (walls beside it), R root cluster.
 */
const ROWS = [
  '##############################',
  '##.E.#########################',
  '##...#########################',
  '###.##########################',
  '###T##########################',
  '###P##########################',
  '###..#########################',
  '####..########################',
  '#####R...#####################',
  '########.#######..R.##########',
  '########.#######.##.##########',
  '#######.....##B..##...########',
  '######.......###P####L########',
  '######...C..P....####R########',
  '#######.....#########.P.######',
  '#########.#############.....##',
  '########.R############.......#',
  '#######..#############.......#',
  '#######R###############....X##',
  '#######...####################',
  '##############################',
  '##############################',
];

interface Zone {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  floor?: number;
  ceil?: number;
}

/** Authored height shaping; later zones win. Smoothed afterwards so drops read as slopes. */
const ZONES: Zone[] = [
  { x0: 2, y0: 1, x1: 4, y1: 2, ceil: 0.9 },
  { x0: 3, y0: 3, x1: 3, y1: 7, ceil: 0.66 },
  { x0: 4, y0: 6, x1: 5, y1: 8, ceil: 0.6 },
  { x0: 6, y0: 8, x1: 8, y1: 8, ceil: 0.54 },
  { x0: 8, y0: 9, x1: 8, y1: 9, floor: -0.08, ceil: 0.62 },
  { x0: 8, y0: 10, x1: 8, y1: 10, floor: -0.18, ceil: 0.7 },
  { x0: 6, y0: 11, x1: 12, y1: 14, floor: -0.2, ceil: 1.0 },
  { x0: 8, y0: 11, x1: 10, y1: 12, floor: -0.2, ceil: 1.1 },
  { x0: 13, y0: 13, x1: 13, y1: 13, floor: -0.14, ceil: 0.5 },
  { x0: 14, y0: 13, x1: 15, y1: 13, floor: -0.06, ceil: 0.46 },
  { x0: 16, y0: 10, x1: 16, y1: 13, floor: 0, ceil: 0.58 },
  { x0: 14, y0: 11, x1: 15, y1: 11, floor: 0.02, ceil: 0.55 },
  { x0: 16, y0: 9, x1: 19, y1: 9, floor: 0.04, ceil: 0.68 },
  { x0: 19, y0: 10, x1: 21, y1: 11, floor: 0.06, ceil: 0.6 },
  { x0: 21, y0: 12, x1: 23, y1: 14, floor: 0.1, ceil: 0.56 },
  { x0: 23, y0: 15, x1: 28, y1: 18, floor: 0.04, ceil: 1.0 },
  { x0: 8, y0: 15, x1: 9, y1: 16, floor: -0.22, ceil: 0.5 },
  { x0: 7, y0: 17, x1: 9, y1: 19, floor: -0.26, ceil: 0.58 },
];

function hash2(x: number, y: number, salt = 0): number {
  let n = (Math.imul(x + 1, 73856093) ^ Math.imul(y + 7, 19349663) ^ Math.imul(salt + 3, 83492791)) >>> 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function cellAt(cells: CellKind[], w: number, x: number, y: number): CellKind {
  if (x < 0 || y < 0 || x >= w || y >= cells.length / w) return 'wall';
  return cells[y * w + x]!;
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

export function createMissionMap(): TunnelMap {
  const height = ROWS.length;
  const width = ROWS[0]!.length;
  const cells: CellKind[] = new Array(width * height).fill('wall');
  const traps: Trap[] = [];
  const listenPoints: ListenPoint[] = [];
  const props: Prop[] = [];
  const marks = new Map<string, string>();
  let spawnX = 1.5;
  let spawnY = 1.5;

  for (let y = 0; y < height; y++) {
    const row = ROWS[y]!;
    for (let x = 0; x < width; x++) {
      const ch = row[x] ?? '#';
      const i = y * width + x;
      if (ch === '#') continue;
      cells[i] = ch === 'X' ? 'exit' : 'floor';
      if (ch === 'E') {
        spawnX = x + 0.5;
        spawnY = y + 0.5;
      } else if (ch === 'L') {
        listenPoints.push({ id: 'scrape-ahead', x: x + 0.5, y: y + 0.5, fired: false });
      } else if (ch === 'C') {
        props.push({ kind: 'crate', x: x + 0.5, y: y + 0.5, solidR: 0.34 });
      } else if (ch === 'B') {
        props.push({ kind: 'canteen', x: x + 0.62, y: y + 0.55, solidR: 0 });
      } else if (ch === 'R') {
        props.push({ kind: 'root', x: x + 0.5, y: y + 0.5, solidR: 0 });
      }
      if (ch === 'P' || ch === 'R') marks.set(`${x},${y}`, ch);
      if (ch === 'T') {
        // The wire spans the passage along whichever axis has walls on both sides.
        const wallW = ROWS[y]![x - 1] === '#';
        const wallE = ROWS[y]![x + 1] === '#' || ROWS[y]![x + 1] === undefined;
        const alongX = wallW && wallE;
        const inset = 0.03;
        traps.push({
          id: 'tripwire-main',
          x: x + 0.5,
          y: y + 0.5,
          facing: alongX ? Math.PI / 2 : 0,
          armed: true,
          noticed: false,
          kind: 'tripwire',
          axis: alongX ? 'x' : 'y',
          x0: alongX ? x - inset : x + 0.5,
          y0: alongX ? y + 0.5 : y - inset,
          x1: alongX ? x + 1 + inset : x + 0.5,
          y1: alongX ? y + 0.5 : y + 1 + inset,
        });
      }
    }
  }

  const baseFloor = new Array<number>(width * height).fill(0);
  const baseCeil = new Array<number>(width * height).fill(0.74);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      baseFloor[i] = (hash2(x, y, 1) - 0.5) * 0.05;
      baseCeil[i] = 0.7 + (hash2(x, y, 2) - 0.5) * 0.16;
    }
  }
  for (const z of ZONES) {
    for (let y = z.y0; y <= z.y1; y++) {
      for (let x = z.x0; x <= z.x1; x++) {
        const i = y * width + x;
        if (z.floor !== undefined) baseFloor[i] = z.floor + (hash2(x, y, 4) - 0.5) * 0.04;
        if (z.ceil !== undefined) baseCeil[i] = z.ceil + (hash2(x, y, 5) - 0.5) * 0.1;
      }
    }
  }
  const floorZ = blur(baseFloor, width, height, 1);
  const ceilZ = blur(baseCeil, width, height, 1);

  // Wall texture variant: 0 clay, 1 clay with tool marks, 2 roots, 3 damp, 4 timber support.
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
      if (cellAt(cells, width, nx, ny) !== 'wall') continue;
      wallTex[ny * width + nx] = kind === 'P' ? 4 : 2;
    }
  }

  return {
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
  };
}

export function isSolid(map: TunnelMap, x: number, y: number): boolean {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  return cellAt(map.cells, map.width, cx, cy) === 'wall';
}

export function isExit(map: TunnelMap, x: number, y: number): boolean {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  return cellAt(map.cells, map.width, cx, cy) === 'exit';
}

function bilinear(map: TunnelMap, arr: number[], x: number, y: number): number {
  const gx = Math.min(map.width - 1.001, Math.max(0, x - 0.5));
  const gy = Math.min(map.height - 1.001, Math.max(0, y - 0.5));
  const x0 = gx | 0;
  const y0 = gy | 0;
  const fx = gx - x0;
  const fy = gy - y0;
  const w = map.width;
  const a = arr[y0 * w + x0]!;
  const b = arr[y0 * w + x0 + 1]!;
  const c = arr[(y0 + 1) * w + x0]!;
  const d = arr[(y0 + 1) * w + x0 + 1]!;
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

/** Smooth floor height at a world point. */
export function floorAt(map: TunnelMap, x: number, y: number): number {
  return bilinear(map, map.floorZ, x, y);
}

/** Smooth ceiling height at a world point. */
export function ceilAt(map: TunnelMap, x: number, y: number): number {
  return bilinear(map, map.ceilZ, x, y);
}
