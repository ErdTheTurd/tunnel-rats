import { give } from './items';
import { hashString, mulberry32 } from './rng';
import type { ItemKind, Prop, PropKind, PropUse, RoomKind, SimState, Trap, TunnelMap } from './types';

/** Props E can work. Everything else in the tunnels is scenery. */
export const USABLE: PropKind[] = ['crate', 'cot', 'stove', 'pot', 'ktable', 'desk', 'maptable', 'shelf', 'radio'];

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
  maptable: 'STUDY MAP',
  shelf: 'SEARCH SHELF',
  radio: 'TUNE RADIO',
};

/** Seconds the hands are busy, and the noise radius (in tunnel steps) of the rummaging. */
const SEARCH: Partial<Record<PropKind, { t: number; noise: number }>> = {
  crate: { t: 1.1, noise: 3.5 },
  cot: { t: 0.8, noise: 2 },
  stove: { t: 0.6, noise: 2.5 },
  pot: { t: 0.8, noise: 4 },
  ktable: { t: 0.7, noise: 3 },
  desk: { t: 1.0, noise: 2.8 },
  maptable: { t: 0.3, noise: 0 },
  shelf: { t: 0.9, noise: 3 },
  radio: { t: 0.5, noise: 6 },
};

export const PAPERS: Record<string, { title: string; lines: string[] }[]> = {
  radio: [
    { title: 'SIGNAL LOG', lines: ['0200 HOURS. THREE SHORT, ONE LONG.', 'NO REPLY FROM THE RIVER POST.', 'BATTERIES LOW. DO NOT ANSWER', 'ANYTHING BEFORE DAWN.', 'THEY LISTEN AS WELL AS WE DO.'] },
    { title: 'CALL SIGNS', lines: ['HERON = THE RIVER POST', 'MANTIS = WEST VILLAGE', 'LANTERN = THIS HOLE', '', 'IF ASKED WHO YOU ARE, SAY NOTHING.'] },
  ],
  officer: [
    { title: 'ORDERS, SMUDGED', lines: ['MOVE THE RICE AT NIGHT, NEVER BY', 'THE LOW ROAD. THE AMERICANS COUNT', 'BOOT PRINTS. LEAVE THE WELL', 'ROOM EMPTY. LET THEM FIND NOTHING.'] },
    { title: 'A LETTER, UNSENT', lines: ['MY DEAR SISTER. THE RAINS CAME', 'EARLY AND THE TUNNEL WEEPS. WE', 'EAT WELL FOR NOW. TELL MOTHER I', 'AM WARM. I AM NOT. I AM ALIVE.'] },
  ],
  other: [
    { title: 'TALLY SHEET', lines: ['RICE ........ 14 SACKS', 'SALT ........  3', 'CELLS ....... 11, ALL FLAT', 'MORPHINE ..... NONE'] },
  ],
};

const MAP_NOTES = ['A SECTOR SKETCH IN PENCIL.', 'THE RED RING IS AN OLD CACHE.', 'THE CROSS IS A WELL THEY DO NOT USE.'];

type Rng = () => number;

function roll(r: Rng, table: [ItemKind | null, number][]): ItemKind | null {
  let x = r();
  for (const [k, w] of table) {
    if (x < w) return k;
    x -= w;
  }
  return null;
}

const LOOT: Partial<Record<PropKind, [ItemKind | null, number][]>> = {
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
    title: missionId === 'intel_docs' ? 'SEALED ORDERS' : 'WARD SUPPLY LIST',
    lines:
      missionId === 'intel_docs'
        ? ['STAMPED, SIGNED, FOLDED SMALL.', 'COLUMN ROUTES. DATES. A RIVER CROSSING.', 'THIS IS WHAT YOU CAME FOR.']
        : ['MORPHINE, LINT, SULFA. COUNTS IN RED.', 'A SHIPMENT NUMBER AND A BOAT NAME.', 'WORTH CARRYING OUT.'],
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
    if (u.used && u.kind !== 'radio' && u.kind !== 'read') return;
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

function trapOn(map: TunnelMap, index: number): Trap | undefined {
  return map.traps.find((t) => t.prop === index && t.armed);
}

/** The line on the prompt plate, or null. A noticed charge swaps it for the clip prompt. */
export function furniturePrompt(state: SimState): string | null {
  if (state.mode !== 'playing' || state.invOpen || state.search || state.reading) return null;
  const t = furnitureTarget(state);
  if (!t) return null;
  const trap = trapOn(state.map, t.index);
  if (trap?.noticed) return 'CLIP THE WIRE';
  return t.prop.use!.verb;
}

export interface FurnitureHooks {
  say: (text: string, t?: number) => void;
  push: (e: import('./types').SimEvent) => void;
  noise: (x: number, y: number, r: number) => void;
  trigger: (trap: Trap) => void;
  intel: () => void;
}

/** Begin working the prop in front of you. True if E was spent on it. */
export function startFurniture(state: SimState, h: FurnitureHooks): boolean {
  const t = furnitureTarget(state);
  if (!t) return false;
  const { prop, index } = t;
  const u = prop.use!;
  const p = state.player;
  const trap = trapOn(state.map, index);
  if (trap) {
    // Not noticed (a noticed one was clipped before we got here): the lid takes the charge with it.
    u.used = true;
    h.say('A thread. Too late.', 2);
    h.push({ type: 'rummage', kind: prop.kind });
    h.trigger(trap);
    return true;
  }
  if (u.kind === 'radio') {
    const clip = (u.clip ?? 0) % 3;
    u.clip = clip + 1;
    h.push({ type: 'radio_tune', clip });
    h.noise(prop.x, prop.y, SEARCH.radio!.noise);
    h.say(
      ['Static, then a voice counting numbers. It stops mid-count.', 'A thin whine. Somewhere a key taps, three short and one long.', 'Only hiss. You turn the knob down before it carries.'][clip]!,
      4,
    );
    return true;
  }
  if (u.kind === 'read') {
    state.reading = { title: u.doc!.title, lines: u.doc!.lines, map: !!u.doc!.map };
    h.push({ type: 'rummage', kind: prop.kind });
    return true;
  }
  if (u.kind === 'eat' && p.health >= 0.99) {
    h.say(prop.kind === 'pot' ? 'Cold rice, still wrapped in leaf. You are not hungry enough to risk the noise.' : 'Bowls, wiped clean. You are not hungry.', 3);
    return true;
  }
  const spec = SEARCH[prop.kind]!;
  state.search = { prop: index, t: spec.t, total: spec.t };
  h.push({ type: 'rummage', kind: prop.kind });
  h.noise(prop.x, prop.y, spec.noise);
  return true;
}

/** Called each tick while the hands are busy. */
export function stepSearch(state: SimState, dt: number, h: FurnitureHooks): void {
  const s = state.search;
  if (!s) return;
  s.t -= dt;
  if (s.t > 0) return;
  state.search = null;
  const prop = state.map.props[s.prop];
  const u = prop?.use;
  if (!prop || !u) return;
  const p = state.player;
  u.used = true;
  const spec = SEARCH[prop.kind]!;
  if (u.kind === 'eat') {
    p.health = Math.min(1, p.health + u.heal);
    h.push({ type: 'eat' });
    h.say(
      prop.kind === 'pot'
        ? 'Rice, cold and gritty. You eat with two fingers, and the pot tips and rings on the floor.'
        : 'You pick at what is left in the bowls. It is enough to steady your hands.',
      4,
    );
    h.noise(prop.x, prop.y, spec.noise);
    return;
  }
  const loot = u.loot;
  if (!loot) {
    h.say(prop.kind === 'stove' ? 'Warm ash. Nothing but ash.' : prop.kind === 'cot' ? 'You run a hand under the blanket. Nothing.' : 'Nothing worth taking.', 3);
  } else if (loot.kind === 'intel') {
    give(p, 'intel', 1);
    h.push({ type: 'pickup', item: 'intel' });
    state.pickKind = 'intel';
    p.pickT = 2.2;
    h.intel();
  } else if (give(p, loot.kind, loot.n)) {
    h.push({ type: 'pickup', item: loot.kind });
    state.pickKind = loot.kind;
    p.pickT = 2.2;
    h.say(FOUND[loot.kind] ?? 'You find something.', 3.2);
  } else {
    u.used = false;
    u.loot = loot;
    h.say('There is something in there, and you cannot carry more of it.', 3);
    return;
  }
  h.noise(prop.x, prop.y, spec.noise);
  if (u.doc && !u.doc.map) {
    state.reading = { title: u.doc.title, lines: u.doc.lines, map: false };
  }
}

const FOUND: Partial<Record<ItemKind, string>> = {
  ammo: 'Loose rounds in a rag. You thumb them into a pocket.',
  bandage: 'A strip of clean linen, rolled tight.',
  matches: 'A box of matches, mostly dry.',
  battery: 'A battery, wrapped in oiled paper.',
};
