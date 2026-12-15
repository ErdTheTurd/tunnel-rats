import type { Room, RoomKind } from './types';

/**
 * The dug network, authored room by room. Two levels share one set of coordinates, so
 * every trapdoor above has a ceiling hatch directly below it.
 *
 * Marks (on top of the '#' clay and '.' floor of the grid):
 *   E main entry shaft   Y second entry shaft   X exit ladder
 *   l lantern niche  O shrine  F stove  g air vent  W well  D table  Z rubble  I cot  N sacks
 *   S mat  C crate  B canteen  P timber shoring  R root cluster
 *   A ammo  M bandage  i matches  j battery  q knife  z wire cutters  Q charge  K prying bar  y key
 *   T tripwire mine  G tripwire grenade  U punji pit  a arrow  c can grenade  m spiked mace  w bamboo whip
 *   d deadfall  r viper  x hornets  k collapsing floor  n nail  f flood
 *   h wood hatch  H bamboo hatch  J barred hatch  v hidden trapdoor  V spiked trapdoor  ^ ceiling hatch
 */
export const MAP_W = 56;
export const MAP_H = 40;

class Plan {
  readonly g: string[][];
  readonly rooms: Room[] = [];
  readonly low: [number, number][] = [];
  constructor(readonly level: number) {
    this.g = Array.from({ length: MAP_H }, () => Array<string>(MAP_W).fill('#'));
  }
  dig(x0: number, y0: number, x1: number, y1: number): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.g[y]![x] = '.';
  }
  room(id: string, kind: RoomKind, name: string, x0: number, y0: number, x1: number, y1: number): void {
    this.dig(x0, y0, x1, y1);
    this.rooms.push({ id, kind, name, level: this.level, x0, y0, x1, y1 });
  }
  /** A one-cell-wide tunnel through the listed corners (axis-aligned legs). */
  tunnel(...pts: [number, number][]): void {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i]!;
      const [bx, by] = pts[i + 1]!;
      if (ax !== bx && ay !== by) throw new Error(`diagonal tunnel leg ${ax},${ay} -> ${bx},${by}`);
      this.dig(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by));
    }
  }
  /** Low ceiling: crawl only. */
  squeeze(x0: number, y0: number, x1: number, y1: number): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.g[y]![x] !== '#') this.low.push([x, y]);
  }
  mark(ch: string, ...cells: [number, number][]): void {
    for (const [x, y] of cells) {
      if (this.g[y]![x] === '#') throw new Error(`mark ${ch} in clay at ${x},${y} (level ${this.level})`);
      this.g[y]![x] = ch;
    }
  }
  rows(): string[] {
    return this.g.map((r) => r.join(''));
  }
}

/** Where hunters walk. Each route is a closed beat; the first point is where the hunter starts. */
export interface PatrolRoute {
  level: number;
  room: string;
  points: [number, number][];
}

function buildUpper(): { plan: Plan; patrols: PatrolRoute[] } {
  const p = new Plan(0);

  // --- the entry shaft, then a squeeze before anything opens up ---
  p.room('entry', 'entry', 'ENTRY SHAFT', 3, 2, 6, 5);
  p.tunnel([7, 4], [14, 4]);
  p.squeeze(9, 4, 13, 4);

  // --- sleeping bay: the first room, a breath of space after the squeeze ---
  p.room('sleeping', 'sleeping', 'SLEEPING BAY', 15, 2, 22, 7);

  // --- kitchen with its Hoang Cam stove, and the smoke trench that carries the smoke away ---
  p.tunnel([23, 4], [25, 4]);
  p.room('kitchen', 'kitchen', 'KITCHEN', 26, 1, 33, 6);
  p.tunnel([34, 2], [46, 2]);
  p.squeeze(36, 2, 44, 2);
  p.room('ventchamber', 'vent', 'VENT CHAMBER', 47, 1, 50, 4);
  p.tunnel([49, 5], [49, 10]);

  // --- the timber-shored junction: three ways on ---
  p.tunnel([18, 8], [18, 11]);
  p.room('junction', 'junction', 'TIMBER JUNCTION', 17, 12, 23, 16);

  // --- west: the well ---
  p.tunnel([16, 14], [10, 14]);
  p.room('well', 'well', 'WATER WELL', 3, 11, 9, 17);
  p.tunnel([6, 18], [6, 22]);
  p.room('shaft2', 'entry', 'SECOND SHAFT', 4, 23, 7, 26);
  p.tunnel([7, 20], [8, 20]);
  p.room('cache', 'storeroom', "PAYMASTER'S CACHE", 9, 19, 11, 21);

  // --- east: the corridor, an armoury niche on a dead-end spur, the shrine, then the stores ---
  p.tunnel([24, 14], [30, 14]);
  p.tunnel([27, 13], [27, 9]);
  p.room('niche', 'storeroom', 'TOOL NICHE', 26, 7, 28, 8);
  p.room('shrine', 'shrine', 'SHRINE', 31, 12, 36, 17);
  p.tunnel([31, 7], [31, 11]);
  p.tunnel([37, 15], [43, 15]);
  p.room('store', 'storeroom', 'RICE STORE', 44, 11, 52, 18);

  // --- south: the collapse, then the drop room ---
  p.tunnel([20, 17], [20, 20]);
  p.room('collapse', 'collapse', 'COLLAPSED SECTION', 17, 21, 24, 26);
  p.squeeze(17, 21, 24, 26);
  p.tunnel([20, 27], [20, 31]);
  p.room('drop', 'junction', 'DROP ROOM', 17, 32, 24, 37);

  // --- south-east: behind the barred hatch ---
  p.tunnel([48, 19], [48, 24]);
  p.room('cistern', 'storeroom', 'DRY CISTERN', 44, 25, 52, 31);

  // ---------- furnishings ----------
  p.mark('E', [4, 3]);
  p.mark('Y', [5, 25]);
  p.mark('L', [12, 14]);
  p.mark('l', [6, 2], [23, 12], [32, 13]);
  p.mark('P', [8, 4], [14, 4], [17, 12], [23, 16], [17, 16], [23, 12]);
  p.mark('S', [16, 3], [18, 3], [20, 3], [16, 6], [18, 6], [21, 6]);
  p.mark('C', [22, 2], [15, 7]);
  p.mark('B', [22, 5]);
  p.mark('A', [22, 7]);
  p.mark('v', [17, 5]);
  p.mark('F', [29, 2]);
  p.mark('g', [29, 1], [38, 2], [42, 2], [20, 14]);
  p.mark('D', [27, 4]);
  p.mark('q', [28, 5]);
  p.mark('i', [32, 5]);
  p.mark('M', [33, 2]);
  p.mark('B', [32, 3]);
  p.mark('j', [49, 3]);
  p.mark('i', [48, 3]);
  p.mark('W', [6, 14]);
  p.mark('v', [4, 16]);
  p.mark('M', [8, 12]);
  p.mark('C', [8, 16], [4, 12]);
  p.mark('O', [33, 12]);
  p.mark('i', [35, 16]);
  p.mark('z', [27, 8]);
  p.mark('K', [26, 8]);
  p.mark('j', [28, 7]);
  p.mark('N', [45, 12], [46, 12], [51, 12], [51, 13], [45, 17], [46, 17]);
  p.mark('C', [50, 17], [51, 16]);
  p.mark('A', [45, 13]);
  p.mark('Q', [51, 17]);
  p.mark('Z', [19, 22], [20, 23], [21, 23], [22, 24], [19, 25], [23, 22], [18, 24]);
  p.mark('R', [18, 22]);
  p.mark('v', [18, 35]);
  p.mark('V', [22, 35]);
  p.mark('C', [17, 33], [24, 33]);
  p.mark('B', [24, 36]);
  p.mark('J', [48, 21]);
  p.mark('h', [18, 9], [20, 31]);
  p.mark('H', [6, 22]);
  p.mark('v', [48, 28]);
  p.mark('N', [45, 26], [46, 26], [51, 30]);
  p.mark('A', [10, 19]);
  p.mark('M', [9, 21]);

  // ---------- traps, each in the space that suits it ----------
  p.mark('x', [21, 3]);
  p.mark('T', [24, 4]);
  p.mark('a', [18, 10]);
  p.mark('d', [31, 8]);
  p.mark('k', [31, 10]);
  p.mark('T', [13, 14]);
  p.mark('f', [6, 20]);
  p.mark('U', [8, 13]);
  p.mark('m', [26, 14]);
  p.mark('G', [27, 11]);
  p.mark('c', [39, 15]);
  p.mark('w', [42, 15]);
  p.mark('c', [36, 2]);
  p.mark('r', [47, 2]);
  p.mark('U', [46, 15]);
  p.mark('d', [49, 8]);
    p.mark('T', [20, 29]);
  p.mark('U', [20, 34]);

  const patrols: PatrolRoute[] = [
    { level: 0, room: 'kitchen', points: [[28, 3], [31, 5], [25, 4], [19, 4], [16, 6], [19, 4], [25, 4]] },
    { level: 0, room: 'junction', points: [[19, 14], [22, 14], [22, 15], [19, 15]] },
    { level: 0, room: 'shrine', points: [[33, 15], [40, 15], [34, 16]] },
    { level: 0, room: 'store', points: [[46, 13], [50, 14], [50, 17], [46, 16]] },
    { level: 0, room: 'well', points: [[7, 12], [8, 16], [4, 13]] },
  ];
  return { plan: p, patrols };
}

function buildLower(): { plan: Plan; patrols: PatrolRoute[] } {
  const p = new Plan(1);

  // --- the well sump, the aid station, the radio room and the officers' end ---
  p.room('sump', 'well', 'WELL SUMP', 2, 14, 8, 19);
  p.tunnel([9, 16], [10, 16]);
  p.room('aid', 'aid', 'AID STATION', 11, 13, 18, 19);
  p.tunnel([14, 12], [14, 9]);
  p.room('radio', 'radio', 'RADIO ROOM', 12, 3, 19, 8);
  p.tunnel([20, 5], [21, 5]);
  p.room('officer', 'officer', 'OFFICER QUARTERS', 22, 3, 31, 7);
  p.tunnel([26, 8], [26, 11]);
  p.room('conference', 'conference', 'CONFERENCE ROOM', 22, 12, 31, 19);

  // --- the main artery, with the cells and stores hanging off it ---
  p.tunnel([8, 20], [8, 21], [50, 21]);
  p.tunnel([14, 20], [14, 21]);
  p.tunnel([26, 20], [26, 21]);
  p.room('cells', 'cell', 'HOLDING CELLS', 2, 24, 9, 30);
  p.tunnel([10, 27], [11, 27], [11, 22]);
  p.room('lantern', 'lantern', 'LANTERN NICHE', 29, 22, 31, 22);
  p.room('collapse', 'collapse', 'COLLAPSED SECTION', 33, 19, 38, 23);
  p.squeeze(33, 19, 38, 23);
  p.room('ammo', 'ammo', 'AMMO STORE', 40, 12, 47, 19);
  p.tunnel([43, 20], [43, 21]);
  p.tunnel([46, 11], [46, 5], [32, 5]);

  // --- south: the supply store and the long southern tunnel to the exit ---
  p.tunnel([20, 22], [20, 31]);
  p.room('supply', 'storeroom', 'SUPPLY STORE', 15, 32, 25, 37);
  p.tunnel([26, 34], [44, 34]);
  p.room('smuggler', 'storeroom', 'SMUGGLERS NICHE', 31, 36, 33, 38);
  p.tunnel([32, 35], [32, 35]);

  // --- east: cistern, then the exit shaft ---
  p.tunnel([50, 22], [50, 26]);
  p.room('cistern', 'storeroom', 'FLOODED CISTERN', 46, 27, 53, 31);
  p.tunnel([50, 32], [50, 33]);
  p.room('exit', 'exit', 'EXIT SHAFT', 45, 34, 53, 38);

  // ---------- furnishings ----------
  p.mark('^', [4, 16]);
  p.mark('W', [7, 14]);
  p.mark('M', [3, 18]);
  p.mark('I', [12, 14], [12, 17], [17, 14], [17, 17]);
  p.mark('M', [15, 13], [16, 13]);
  p.mark('j', [17, 18]);
  p.mark('C', [11, 18], [18, 19]);
  p.mark('g', [15, 21]);
  p.mark('^', [17, 5]);
  p.mark('D', [13, 4], [18, 7], [14, 7]);
  p.mark('g', [13, 3]);
  p.mark('i', [19, 4]);
  p.mark('I', [23, 4]);
  p.mark('D', [29, 4], [28, 4]);
  p.mark('y', [30, 6]);
  p.mark('L', [28, 21]);
  p.mark('l', [22, 12], [24, 3]);
  p.mark('D', [25, 15], [26, 15], [27, 15]);
  p.mark('C', [30, 18], [23, 18]);
  p.mark('g', [30, 13]);
  p.mark('P', [25, 21], [27, 21]);
  p.mark('l', [30, 22]);
  p.mark('S', [3, 25], [3, 27], [8, 25], [8, 29]);
  p.mark('C', [4, 29], [7, 25]);
  p.mark('B', [5, 28]);
  p.mark('Z', [34, 19], [35, 20], [37, 22], [36, 23], [34, 23], [33, 19], [38, 19], [35, 22]);
  p.mark('R', [37, 20]);
  p.mark('C', [40, 13], [41, 13], [46, 18], [46, 17], [40, 18]);
  p.mark('N', [45, 13], [44, 13]);
  p.mark('Q', [46, 13]);
  p.mark('A', [40, 14], [47, 18]);
  p.mark('P', [40, 15], [47, 15]);
  p.mark('J', [46, 9]);
  p.mark('h', [10, 27]);
  p.mark('H', [20, 31]);
  p.mark('^', [18, 35]);
  p.mark('^', [22, 35]);
  p.mark('N', [16, 33], [17, 33], [24, 33], [24, 34], [16, 36]);
  p.mark('C', [25, 36], [15, 35]);
  p.mark('B', [20, 36]);
  p.mark('j', [32, 37]);
  p.mark('i', [31, 37]);
  p.mark('^', [48, 28]);
  p.mark('N', [46, 30], [52, 30], [53, 28]);
  p.mark('C', [53, 31]);
  p.mark('l', [46, 34]);
  p.mark('S', [47, 37], [52, 36]);
  p.mark('X', [52, 37]);
  p.mark('C', [48, 36]);

  // ---------- traps ----------
  p.mark('n', [6, 18]);
  p.mark('x', [29, 6]);
  p.mark('T', [17, 21]);
  p.mark('m', [23, 21]);
  p.mark('k', [40, 21]);
  p.mark('G', [45, 21]);
  p.mark('w', [43, 20]);
  p.mark('U', [41, 17]);
  p.mark('f', [11, 24]);
  p.mark('T', [11, 26]);
  p.mark('T', [30, 34]);
  p.mark('a', [36, 34]);
  p.mark('c', [40, 34]);
  p.mark('d', [38, 34]);
  p.mark('U', [23, 35]);
  p.mark('x', [16, 34]);
  p.mark('r', [50, 24]);
  p.mark('T', [50, 26]);
  p.mark('d', [20, 25]);
  p.mark('T', [20, 29]);
  p.mark('r', [16, 6]);

  const patrols: PatrolRoute[] = [
    { level: 1, room: 'radio', points: [[14, 5], [18, 6], [14, 7]] },
    { level: 1, room: 'conference', points: [[24, 5], [29, 5], [26, 10], [24, 15], [29, 17], [26, 11]] },
    { level: 1, room: 'aid', points: [[13, 15], [17, 16], [15, 14]] },
    { level: 1, room: 'artery', points: [[10, 21], [22, 21], [28, 21], [22, 21]] },
    { level: 1, room: 'ammo', points: [[41, 14], [45, 17], [43, 13]] },
    { level: 1, room: 'cells', points: [[4, 26], [7, 28], [4, 28]] },
    { level: 1, room: 'exit', points: [[48, 35], [52, 36], [47, 36]] },
    { level: 1, room: 'supply', points: [[19, 34], [23, 36], [30, 34], [38, 34]] },
  ];
  return { plan: p, patrols };
}

const upper = buildUpper();
const lower = buildLower();

export const LEVEL_ROWS: string[][] = [upper.plan.rows(), lower.plan.rows()];
export const LEVEL_ROOMS: Room[][] = [upper.plan.rooms, lower.plan.rooms];
export const LEVEL_LOW: [number, number][][] = [upper.plan.low, lower.plan.low];
export const PATROLS: PatrolRoute[] = [...upper.patrols, ...lower.patrols];

/**
 * Dead-end chambers that can be rigged. Each has one mouth, a one-cell passage where the door goes, a
 * plate deeper in, and a spot in the clay where a crawl gap can be dug through to a passage outside.
 */
export interface TrapSite {
  level: number;
  room: string;
  door: [number, number];
  plate: [number, number];
  gap: [number, number][];
}
export const TRAP_SITES: TrapSite[] = [
  { level: 0, room: 'cache', door: [8, 20], plate: [11, 20], gap: [[9, 18]] },
  { level: 1, room: 'smuggler', door: [32, 35], plate: [32, 38], gap: [[31, 35]] },
];
