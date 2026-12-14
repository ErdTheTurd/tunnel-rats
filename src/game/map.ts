import { STANCE_CLEARANCE } from './constants';
import type { CellKind, TunnelMap } from './types';
import { createLevels } from './levels';

function cellAt(cells: CellKind[], w: number, x: number, y: number): CellKind {
  if (x < 0 || y < 0 || x >= w || y >= cells.length / w) return 'wall';
  return cells[y * w + x]!;
}

export function createMissionMap(): TunnelMap {
  return createLevels()[0]!;
}

export function isSolid(map: TunnelMap, x: number, y: number): boolean {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  if (cellAt(map.cells, map.width, cx, cy) === 'wall') return true;
  const di = map.doorGrid[cy * map.width + cx]!;
  if (di >= 0) {
    const d = map.doors[di]!;
    return d.kind === 'hatch' && d.open < 0.98;
  }
  return false;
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

/** Floor-to-ceiling room at a point, sampled around the body. */
export function clearanceAt(map: TunnelMap, x: number, y: number): number {
  let c = 9;
  for (const [dx, dy] of [[0, 0], [0.16, 0], [-0.16, 0], [0, 0.16], [0, -0.16]] as const) {
    c = Math.min(c, ceilAt(map, x + dx, y + dy) - floorAt(map, x + dx, y + dy));
  }
  return c;
}

/** Tallest stance the ceiling allows here. */
export function maxStanceAt(map: TunnelMap, x: number, y: number): 0 | 1 | 2 {
  const c = clearanceAt(map, x, y);
  return c >= STANCE_CLEARANCE[2] ? 2 : c >= STANCE_CLEARANCE[1] ? 1 : 0;
}

