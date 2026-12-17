import { benchExhausted, openBench } from './bench';
import { doorTarget } from './doors';
import { hashString, mulberry32 } from './rng';
import type { ItemKind, Prop, PropKind, PropUse, RoomKind, SimState, TunnelMap } from './types';

/** Props E can work. Everything else in the tunnels is scenery. */
export const USABLE: PropKind[] = ['crate', 'cot', 'stove', 'pot', 'ktable', 'desk', 'maptable', 'shelf', 'radio', 'well', 'strongbox', 'footlocker', 'panel'];

export const REACH = 1.05;
const CONE = 0.85;

/** Where the extra furniture stands. Cells are on open floor, clear of doors, items and other props. */
export const FURNITURE: { level: number; x: number; y: number; kind: PropKind }[] = [
  { level: 0, x: 30, y: 2, kind: 'pot' },
  { level: 0, x: 33, y: 4, kind: 'shelf' },
  { level: 0, x: 44, y: 13, kind: 'shelf' },
  { level: 0, x: 49, y: 14, kind: 'pot' },
  { level: 1, x: 15, y: 3, kind: 'radio' },
  { level: 1, x: 12, y: 7, kind: 'shelf' },
  { level: 1, x: 31, y: 4, kind: 'shelf' },
  { level: 1, x: 11, y: 16, kind: 'shelf' },
  { level: 1, x: 24, y: 35, kind: 'shelf' },
  { level: 1, x: 20, y: 33, kind: 'pot' },
];

/** The kind a table-like mark becomes, depending on the room it stands in. */
export function tableKindFor(room: RoomKind | undefined): PropKind {
  if (room === 'kitchen') return 'ktable';
  if (room === 'conference') return 'maptable';
  return 'desk';
}

const VERB: Partial<Record<PropKind, string>> = {
  crate: 'SEARCH CRATE',
  cot: 'SEARCH BUNK',
  stove: 'CHECK STOVE',
  pot: 'CHECK POT',
  ktable: 'CHECK BOWLS',
  desk: 'SEARCH DESK',
  maptable: 'READ MAP',
  shelf: 'SEARCH SHELF',
  radio: 'USE RADIO',
  well: 'USE WELL',
  strongbox: 'OPEN BOX',
  footlocker: 'OPEN LOCKER',
  panel: 'CHECK PANEL',
};

/**
 * Document text. Typed lines are laid on a 6px typewriter pitch, so keep them under 26 columns.
 * A leading @ marks handwriting (@! is ballpoint); ~word~ is typed over and struck out.
 */
export const PAPERS: Record<string, { title: string; lines: string[] }[]> = {
  radio: [
    { title: 'SIGNAL LOG  SECT 4', lines: ['0200  3 SHORT 1 LONG', '0215  NO REPLY RIVER POTS', '0240  ~SENT~ HELD. BATT LOW', '@!DONT ANSWER TIL LIGHT'] },
    { title: 'CALL SIGNS', lines: ['HERON ... RIVER POST', 'MANTIS ... WEST VILLAGE', 'LANTERN ... THIS POST', '', '@KHONG NOI GI', '@(= SAY NOTHING)'] },
  ],
  officer: [
    { title: 'HQ SECT 4  COPY 2', lines: ['TO ALL CELLS.', 'MOVE RICE BY NITE ONLY.', 'NOT THE LOW ROAD. ~AMERICAN~', 'AMERICANS CHECK BOOTPRINTS.', 'EMPTY THE WELL ROOM.'] },
    { title: 'THU (LETTER)', lines: ['@CHI HAI OI,', '@MUA SOM. HAM UOT.', '@EM VAN KHOE. DUNG LO.', '', 'TR: DEAR SISTER, RAINS', 'EARLY. TUNNEL WET. I AM', 'WELL. DONT WORRY.'] },
  ],
  other: [
    { title: 'TALLY SHEET', lines: ['RICE ........ ~16~ 14 BAGS', 'SALT ........ 3', 'CELLS ....... 11 DEAD', 'MEDICINE .... NONE'] },
    { title: 'SO TAY (NOTEBOOK)', lines: ['@GAO ....... 14 BAO', '@MUOI ....... 3', '@PIN ........ 11 HONG', '@THUOC ...... KHONG', '', 'TR: RICE 14 BAGS. SALT 3.', 'BATT 11 BAD. MEDICINE NONE.'] },
    { title: 'AMMO COUNT', lines: ['AK RDS ...... 140', 'SKS RDS ...... 60', 'GRENADES ....... 4', 'MORTAR ......... 0', '@!RESUPPLY FRI?'] },
  ],
};

const MAP_NOTES = ['SECTOR 4 SKETCH. PENCIL.', 'RED RING = OLD CACHE.', 'X = WELL. NOT IN USE.'];

type Rng = () => number;

function roll(r: Rng, table: [ItemKind | null, number][]): ItemKind | null {
  let x = r();
  for (const [k, w] of table) {
    if (x < w) return k;
    x -= w;
  }
  return null;
}

export const LOOT: Partial<Record<PropKind, [ItemKind | null, number][]>> = {
  crate: [['ammo', 0.26], ['battery', 0.12], ['bandage', 0.14], ['matches', 0.14]],
  shelf: [['bandage', 0.26], ['matches', 0.22], ['battery', 0.12], ['ammo', 0.1]],
  desk: [['ammo', 0.22], ['battery', 0.16], ['matches', 0.16]],
  cot: [['bandage', 0.2], ['ammo', 0.12], ['matches', 0.14]],
  stove: [['matches', 0.7]],
};

const KIND_OF: Partial<Record<PropKind, PropUse['kind']>> = {
  crate: 'search',
  cot: 'search',
  shelf: 'search',
  desk: 'search',
  stove: 'ash',
  pot: 'eat',
  ktable: 'eat',
  maptable: 'read',
  radio: 'radio',
  well: 'well',
  strongbox: 'lock',
  footlocker: 'lock',
  panel: 'panel',
};

function roomKindAt(map: TunnelMap, x: number, y: number): RoomKind | undefined {
  return map.rooms.find((r) => x >= r.x0 && x < r.x1 + 1 && y >= r.y0 && y < r.y1 + 1)?.kind;
}

function makeUse(kind: PropKind, room: RoomKind | undefined, r: Rng): PropUse | undefined {
  const uk = KIND_OF[kind];
  if (!uk) return undefined;
  const table = LOOT[kind];
  const k = table ? roll(r, table) : null;
  let doc: PropUse['doc'] = null;
  if (kind === 'desk') {
    const set = room === 'radio' ? PAPERS.radio! : room === 'officer' ? PAPERS.officer! : PAPERS.other!;
    const d = set[Math.floor(r() * set.length)]!;
    doc = { title: d.title, lines: d.lines };
  } else if (kind === 'maptable') {
    doc = { title: 'THE SECTOR BOARD', lines: MAP_NOTES, map: true };
  }
  return {
    kind: uk,
    verb: VERB[kind]!,
    used: false,
    loot: k ? { kind: k, n: k === 'ammo' ? 4 : 1 } : null,
    manual: kind === 'desk' ? true : undefined,
    heal: kind === 'pot' ? 0.14 : kind === 'ktable' ? 0.08 : 0,
    doc,
    clip: kind === 'radio' ? 0 : undefined,
  };
}

/** Called by the level builder for every prop once rooms are known. Deterministic per level. */
export function equipProps(level: number, map: TunnelMap): void {
  const r = mulberry32(hashString(`furniture-${level}`));
  for (const f of FURNITURE) {
    if (f.level !== level) continue;
    map.props.push({ kind: f.kind, x: f.x + 0.5, y: f.y + 0.5, solidR: f.kind === 'radio' ? 0.3 : 0.34 });
  }
  for (const pr of map.props) {
    if (pr.use) continue;
    if (pr.kind === 'table') pr.kind = tableKindFor(roomKindAt(map, pr.x, pr.y));
    pr.use = makeUse(pr.kind, roomKindAt(map, pr.x, pr.y), r);
    if (pr.kind === 'crate' || pr.kind === 'cot') pr.solidR = Math.max(pr.solidR, 0.3);
  }
}

/** Per-mission pass: booby traps in lids and drawers, and papers worth taking. Uses the mission's own rng. */
export function seedFurniture(levels: TunnelMap[], rng: Rng, missionId: string, keepClear: { level: number; x: number; y: number }[]): void {
  for (const m of levels) {
    m.traps = m.traps.filter((t) => t.prop === undefined);
    m.props.forEach((pr, i) => {
      const u = pr.use;
      if (!u) return;
      u.used = false;
      const chance = pr.kind === 'crate' ? 0.22 : pr.kind === 'desk' ? 0.18 : pr.kind === 'shelf' ? 0.1 : 0;
      const near = keepClear.some((c) => c.level === m.level && Math.hypot(c.x - pr.x, c.y - pr.y) < 4.5);
      if (chance > 0 && !near && rng() < chance) {
        m.traps.push({
          id: `p${m.level}-${i}`,
          x: pr.x,
          y: pr.y,
          facing: 0,
          armed: true,
          noticed: false,
          kind: 'grenade',
          axis: 'x',
          x0: pr.x,
          y0: pr.y,
          x1: pr.x,
          y1: pr.y,
          prop: i,
        });
      }
    });
  }
  const papers = missionId === 'intel_docs' ? 'officer' : missionId === 'hospital_intel' ? 'aid' : null;
  if (!papers) return;
  const m = levels[1];
  if (!m) return;
  const want: PropKind = papers === 'officer' ? 'desk' : 'shelf';
  const rooms = m.rooms.filter((r) => r.kind === papers);
  const cands = m.props
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.kind === want && p.use && rooms.some((r) => p.x >= r.x0 && p.x < r.x1 + 1 && p.y >= r.y0 && p.y < r.y1 + 1));
  const pickOne = cands[Math.floor(rng() * cands.length)];
  if (!pickOne) return;
  pickOne.p.use!.loot = { kind: 'intel', n: 1 };
  m.traps = m.traps.filter((t) => t.prop !== pickOne.i);
  pickOne.p.use!.doc = {
    title: missionId === 'intel_docs' ? 'HQ SECT 4  COPY 1' : 'WARD SUPPLY LIST',
    lines:
      missionId === 'intel_docs'
        ? ['ROUTES AND DATES.', 'RIVER CROSSING 2 JAN.', 'SIGNED. STAMPED.', '', '@!GIVE TO LIEN ONLY']
        : ['MORPHINE ........ 2', 'LINT, SULFA .... LOW', 'SHIPMENT 31  BOAT HOA', '@COUNT IN RED PENCIL'],
  };
}

export function propIndex(map: TunnelMap, pr: Prop): number {
  return map.props.indexOf(pr);
}

export interface FurnitureTarget {
  prop: Prop;
  index: number;
}

/** The prop E would work: close, in front, and still worth working. */
export function furnitureTarget(state: SimState): FurnitureTarget | null {
  const { player, map } = state;
  let best: FurnitureTarget | null = null;
  let bestScore = Infinity;
  map.props.forEach((pr, index) => {
    const u = pr.use;
    if (!u) return;
    if (u.bench && benchExhausted(u.bench)) return;
    const dx = pr.x - player.x;
    const dy = pr.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > REACH + pr.solidR * 0.5) return;
    let off = Math.abs(Math.atan2(dy, dx) - player.angle);
    while (off > Math.PI) off = Math.abs(off - Math.PI * 2);
    if (off > CONE && d > 0.55) return;
    const score = d + off * 0.3;
    if (score < bestScore) {
      best = { prop: pr, index };
      bestScore = score;
    }
  });
  return best;
}

/** The line on the prompt plate, or null. */
export function furniturePrompt(state: SimState): string | null {
  if (state.mode !== 'playing' || state.invOpen || state.bench || state.reading) return null;
  if (doorTarget(state, true)) return null;
  const t = furnitureTarget(state);
  if (!t) return null;
  return t.prop.use!.verb;
}

/** Begin working the prop in front of you: its top-down view opens and the mouse is free. */
export function startFurniture(state: SimState): boolean {
  const t = furnitureTarget(state);
  if (!t) return false;
  openBench(state, state.map.level, t.index);
  return true;
}
