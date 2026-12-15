import { shuffle } from './rng';
import type { ChainType, ItemKind, Prop, PropKind, PropUse, RoomKind, SimState, TunnelMap } from './types';

type Rng = () => number;

const BOX_ROOMS: RoomKind[] = ['storeroom', 'ammo', 'conference', 'officer'];
const LOCKER_ROOMS: RoomKind[] = ['officer', 'sleeping', 'cell', 'storeroom', 'aid', 'radio'];
const PANEL_ROOMS: RoomKind[] = ['storeroom', 'sleeping', 'shrine', 'officer', 'conference', 'cell', 'aid', 'kitchen', 'radio', 'ammo'];

const VERB: Partial<Record<PropKind, string>> = {
  strongbox: 'TRY THE BOX',
  footlocker: 'TRY THE LID',
  panel: 'CHECK THE BOARDS',
};

const REWARDS: ItemKind[][] = [
  ['battery', 'bandage'],
  ['ammo', 'battery'],
  ['cutters', 'matches'],
  ['bandage', 'ammo'],
  ['battery', 'matches'],
];

const floor = (m: TunnelMap, x: number, y: number): boolean => x >= 0 && y >= 0 && x < m.width && y < m.height && m.cells[y * m.width + x] !== 'wall';

function free(m: TunnelMap, cx: number, cy: number): boolean {
  const x = cx + 0.5;
  const y = cy + 0.5;
  if (m.props.some((p) => Math.hypot(p.x - x, p.y - y) < 0.95)) return false;
  if (m.items.some((i) => Math.hypot(i.x - x, i.y - y) < 0.75)) return false;
  if (m.doors.some((d) => Math.max(Math.abs(d.x - cx), Math.abs(d.y - cy)) <= 2)) return false;
  if (m.traps.some((t) => Math.hypot((t.x0 + t.x1) / 2 - x, (t.y0 + t.y1) / 2 - y) < 1.4 || Math.hypot(t.x - x, t.y - y) < 1.4)) return false;
  if (Math.hypot(m.spawnX - x, m.spawnY - y) < 3.2 || m.entries.some((e) => Math.hypot(e.x - x, e.y - y) < 2.5)) return false;
  return true;
}

function useFor(kind: PropKind): PropUse {
  return {
    kind: kind === 'panel' ? 'panel' : 'lock',
    verb: VERB[kind] ?? 'OPEN',
    used: false,
    loot: null,
    heal: 0,
    doc: null,
  };
}

/** Put a new piece of furniture on open floor in one of the named rooms. Returns its index, or -1. */
function place(m: TunnelMap, kind: PropKind, kinds: RoomKind[], rng: Rng): number {
  const cands: { x: number; y: number; wx?: number; wy?: number }[] = [];
  for (const room of m.rooms) {
    if (!kinds.includes(room.kind)) continue;
    for (let y = room.y0; y <= room.y1; y++) {
      for (let x = room.x0; x <= room.x1; x++) {
        if (!floor(m, x, y) || !free(m, x, y)) continue;
        const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
        const walls = nb.filter(([dx, dy]) => !floor(m, x + dx, y + dy));
        const open = nb.length - walls.length;
        const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]].filter(([dx, dy]) => floor(m, x + dx!, y + dy!)).length;
        if (kind === 'panel') {
          if (walls.length !== 1 || open < 3) continue;
          cands.push({ x, y, wx: walls[0]![0], wy: walls[0]![1] });
        } else {
          if (open + diag < 6) continue;
          cands.push({ x, y });
        }
      }
    }
  }
  if (!cands.length) return -1;
  const c = cands[Math.floor(rng() * cands.length)]!;
  const px = c.x + 0.5 + (c.wx ?? 0) * 0.34;
  const py = c.y + 0.5 + (c.wy ?? 0) * 0.34;
  m.props.push({ kind, x: px, y: py, solidR: kind === 'panel' ? 0.16 : 0.36, use: useFor(kind) });
  return m.props.length - 1;
}

/** An existing prop that can hold a clue or a locked drawer. */
function pickProp(levels: TunnelMap[], kinds: PropKind[], rng: Rng, taken: Set<string>, keepClear: { level: number; x: number; y: number }[]): [number, number] | null {
  const out: [number, number][] = [];
  levels.forEach((m, li) =>
    m.props.forEach((p, i) => {
      if (!p.use || p.use.chain || !kinds.includes(p.kind) || taken.has(`${li}:${i}`)) return;
      if (m.traps.some((t) => t.prop === i && t.armed)) return;
      if (keepClear.some((c) => c.level === li && Math.hypot(c.x - p.x, c.y - p.y) < 4)) return;
      out.push([li, i]);
    }),
  );
  if (!out.length) return null;
  return out[Math.floor(rng() * out.length)]!;
}

const ALL: ChainType[] = ['well_key', 'combo', 'map_panel', 'radio_combo'];

/** Two to four puzzles per run, different each time: what is found where unlocks what, and what it gives. */
export function seedChains(state: SimState, rng: Rng, missionId: string, keepClear: { level: number; x: number; y: number }[]): void {
  const levels = state.levels;
  state.chains = [];
  const count = 2 + Math.floor(rng() * 3);
  const types = shuffle(rng, ALL).slice(0, count);
  const taken = new Set<string>();
  const specials: ItemKind[] = [];
  if (missionId === 'intel_docs' || missionId === 'hospital_intel') specials.push('intel');
  if (missionId === 'rescue_pow') specials.push('key');
  const baseRewards = shuffle(rng, REWARDS);

  types.forEach((type, n) => {
    const id = `c${n}-${type}`;
    const code = [1 + Math.floor(rng() * 9), Math.floor(rng() * 10), Math.floor(rng() * 10)];
    const reward: ItemKind[] = [...baseRewards[n % baseRewards.length]!];
    if (specials.length && n === 0) reward.push(specials[0]!);
    else if (type === 'combo' || type === 'radio_combo') reward.push('cutters');
    let source: [number, number] | null = null;
    let target: [number, number] | null = null;

    if (type === 'well_key') {
      const wells: [number, number][] = [];
      levels.forEach((m, li) => m.props.forEach((p, i) => p.kind === 'well' && p.use && !p.use.chain && wells.push([li, i])));
      if (!wells.length) return;
      source = wells[Math.floor(rng() * wells.length)]!;
      const desk = rng() < 0.5 ? pickProp(levels, ['desk'], rng, taken, keepClear) : null;
      if (desk) target = desk;
      else {
        const li = rng() < 0.5 ? 0 : 1;
        const idx = place(levels[li]!, 'footlocker', LOCKER_ROOMS, rng);
        if (idx >= 0) target = [li, idx];
        else target = pickProp(levels, ['desk'], rng, taken, keepClear);
      }
    } else if (type === 'combo') {
      source = pickProp(levels, ['desk', 'crate', 'shelf', 'cot'], rng, taken, keepClear);
      const li = rng() < 0.5 ? 0 : 1;
      const idx = place(levels[li]!, 'strongbox', BOX_ROOMS, rng);
      if (idx >= 0) target = [li, idx];
    } else if (type === 'map_panel') {
      source = pickProp(levels, ['desk', 'crate', 'shelf', 'cot', 'ktable'], rng, taken, keepClear);
      const li = rng() < 0.5 ? 0 : 1;
      const idx = place(levels[li]!, 'panel', PANEL_ROOMS, rng);
      if (idx >= 0) target = [li, idx];
    } else {
      const radios: [number, number][] = [];
      levels.forEach((m, li) => m.props.forEach((p, i) => p.kind === 'radio' && p.use && !p.use.chain && radios.push([li, i])));
      if (!radios.length) return;
      source = radios[0]!;
      const li = 1;
      const idx = place(levels[li]!, 'strongbox', BOX_ROOMS, rng);
      if (idx >= 0) target = [li, idx];
    }
    if (!source || !target) return;
    taken.add(`${source[0]}:${source[1]}`);
    taken.add(`${target[0]}:${target[1]}`);
    const sp = levels[source[0]]!.props[source[1]]! as Prop;
    const tp = levels[target[0]]!.props[target[1]]! as Prop;
    sp.use!.chain = id;
    sp.use!.role = 'source';
    tp.use!.chain = id;
    tp.use!.role = 'target';
    state.chains.push({ id, type, source, target, code, reward: reward.slice(0, 3), opened: false });
  });
}
