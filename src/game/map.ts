import type { CellKind, ListenPoint, Trap, TunnelMap } from './types';

/**
 * Hand-authored Cu Chi–inspired crawl map (not to scale).
 * Legend in source rows: # wall, . floor, E spawn, X exit, T tripwire, L listen cue, + branch marker (floor).
 */
const ROWS = [
  '########################',
  '#E....#................#',
  '#.....#................#',
  '#..T..#................#',
  '#.....#................#',
  '#.....+......####......#',
  '#...........#..L.#.....#',
  '#...........#....#.....#',
  '#...........#....######.#',
  '#...........#..........#',
  '#...........######.....#',
  '#......................#',
  '#...................X..#',
  '########################',
];

function cellAt(cells: CellKind[], w: number, x: number, y: number): CellKind {
  if (x < 0 || y < 0 || x >= w || y >= cells.length / w) return 'wall';
  return cells[y * w + x]!;
}

export function createMissionMap(): TunnelMap {
  const height = ROWS.length;
  const width = ROWS[0]!.length;
  const cells: CellKind[] = new Array(width * height).fill('wall');
  const traps: Trap[] = [];
  const listenPoints: ListenPoint[] = [];
  let spawnX = 1.5;
  let spawnY = 1.5;
  let spawnAngle = 0;

  for (let y = 0; y < height; y++) {
    const row = ROWS[y]!;
    for (let x = 0; x < width; x++) {
      const ch = row[x] ?? '#';
      const i = y * width + x;
      if (ch === '#') {
        cells[i] = 'wall';
      } else if (ch === 'X') {
        cells[i] = 'exit';
        // Keep exit as walkable special
      } else {
        cells[i] = 'floor';
        if (ch === 'E') {
          // Center in the entrance shaft so both clay walls read in the beam.
          spawnX = x + 2.5;
          spawnY = y + 0.5;
          spawnAngle = Math.PI / 2; // face deeper into the tunnel (+Y)
        } else if (ch === 'T') {
          traps.push({
            id: 'tripwire-main',
            x: x + 0.5,
            y: y + 0.5,
            facing: Math.PI / 2,
            armed: true,
            noticed: false,
            kind: 'tripwire',
          });
        } else if (ch === 'L') {
          listenPoints.push({
            id: 'scrape-ahead',
            x: x + 0.5,
            y: y + 0.5,
            fired: false,
          });
        }
      }
    }
  }

  // Prefer facing down the first corridor (east then south). Adjust after layout:
  // Spawn is near top-left open cell; first corridor runs south then east.
  spawnAngle = Math.PI / 2;

  return {
    width,
    height,
    cells,
    spawnX,
    spawnY,
    spawnAngle,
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

export function sampleWallShade(mapX: number, mapY: number): number {
  // Deterministic tactile variation from cell coords.
  const n = ((mapX * 73856093) ^ (mapY * 19349663)) >>> 0;
  return (n % 5) / 5;
}
