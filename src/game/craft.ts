import { ITEM_DEFS, count, give, take, waterCap } from './items';
import { addSheet, combineSheets, emptySheet } from './maps';
import { nearWell } from './terrain';
import type { ItemKind, SimEvent, SimState } from './types';

export interface Recipe {
  id: string;
  name: string;
  /** What it takes, shown as "2 BAMBOO + VINE". */
  needs: [ItemKind, number][];
  /** One line on what it makes. */
  makes: string;
  /** The item it yields, so a full pack stops it before parts are used. */
  out?: ItemKind;
  /** A condition beyond the ingredients, with the words shown when it is not met. */
  when?: (state: SimState) => string | null;
  make: (state: SimState) => string;
}

export interface CraftHooks {
  push: (e: SimEvent) => void;
  say: (text: string, t?: number) => void;
}

const has = (state: SimState, needs: [ItemKind, number][]): boolean => needs.every(([k, n]) => count(state.player, k) >= n);

export const RECIPES: Recipe[] = [
  {
    id: 'ladder',
    out: 'ladder',
    name: 'LADDER',
    needs: [['bamboo', 2], ['vine', 1]],
    makes: 'CLIMBS A SHAFT OR HOLE',
    when: (s) => (count(s.player, 'ladder') >= ITEM_DEFS.ladder.max ? 'CARRYING ENOUGH' : null),
    make: (s) => {
      give(s.player, 'ladder');
      return 'MADE LADDER.';
    },
  },
  {
    id: 'canteen',
    out: 'canteen',
    name: 'CANTEEN',
    needs: [['bamboo', 1], ['cloth', 1]],
    makes: 'HOLDS 3 POURS',
    when: (s) => (count(s.player, 'canteen') ? 'ALREADY HAVE ONE' : null),
    make: (s) => {
      give(s.player, 'canteen');
      return 'MADE CANTEEN.';
    },
  },
  {
    id: 'bucket',
    out: 'bucket',
    name: 'BUCKET',
    needs: [['bamboo', 2], ['vine', 1]],
    makes: 'HOLDS 6 POURS',
    when: (s) => (count(s.player, 'bucket') ? 'ALREADY HAVE ONE' : null),
    make: (s) => {
      give(s.player, 'bucket');
      return 'MADE BUCKET.';
    },
  },
  {
    id: 'fill',
    name: 'FILL WATER',
    needs: [],
    makes: 'TOPS UP CANTEEN, BUCKET',
    when: (s) => {
      if (!waterCap(s.player)) return 'NEED CANTEEN OR BUCKET';
      if (!nearWell(s)) return 'MUST BE AT A WELL';
      if (s.player.water >= waterCap(s.player)) return 'ALREADY FULL';
      return null;
    },
    make: (s) => {
      s.player.water = waterCap(s.player);
      return 'FILLED. WATER READY.';
    },
  },
  {
    id: 'torch',
    out: 'torch',
    name: 'RAG TORCH',
    needs: [['cloth', 1], ['stick', 1], ['fuel', 1]],
    makes: 'REFILLS TORCH',
    make: (s) => {
      give(s.player, 'torch');
      return 'MADE RAG TORCH.';
    },
  },
  {
    id: 'bandage',
    out: 'bandage',
    name: 'BANDAGE',
    needs: [['cloth', 2]],
    makes: 'RESTORES HEALTH',
    make: (s) => {
      give(s.player, 'bandage');
      return 'MADE BANDAGE.';
    },
  },
  {
    id: 'map',
    name: 'MAP',
    needs: [['parchment', 4]],
    makes: 'FILLS IN AS YOU WALK',
    when: (s) => (s.player.sheets.length >= ITEM_DEFS.map.max ? 'CARRYING ENOUGH' : null),
    make: (s) => {
      const sheet = emptySheet(s.levels, true);
      for (const l of s.player.seen.keys()) {
        const seen = s.player.seen[l]!;
        sheet.cover[l]!.set(seen);
      }
      addSheet(s.player, sheet);
      return 'MADE MAP. IT FILLS IN AS YOU GO.';
    },
  },
  {
    id: 'combine',
    name: 'COMBINE MAPS',
    needs: [],
    makes: 'ONE SHEET, ALL GROUND',
    when: (s) => (s.player.sheets.length < 2 ? 'NEED TWO MAPS' : null),
    make: (s) => {
      combineSheets(s.player, s.mapSel);
      s.mapSel = 0;
      return 'MAPS JOINED.';
    },
  },
  {
    id: 'brush',
    name: 'BRUSH REPAIR',
    needs: [['bristles', 1], ['stick', 1]],
    makes: 'A SOUND BRUSH',
    when: (s) => (count(s.player, 'brush') && s.player.brushUses === 0 ? 'BRUSH IS SOUND' : null),
    make: (s) => {
      if (!count(s.player, 'brush')) give(s.player, 'brush');
      s.player.brushUses = 0;
      return 'BRUSH REPAIRED.';
    },
  },
  {
    id: 'brace',
    out: 'brace',
    name: 'SHOVEL BRACE',
    needs: [['stick', 2], ['wire', 1]],
    makes: 'DIGS FASTER, QUIETER',
    when: (s) => (count(s.player, 'brace') || s.player.braced ? 'ALREADY HAVE ONE' : null),
    make: (s) => {
      give(s.player, 'brace');
      return 'MADE BRACE.';
    },
  },
  {
    id: 'kit',
    out: 'kit',
    name: 'DISARM KIT',
    needs: [['wire', 1], ['cloth', 1], ['stick', 1]],
    makes: 'CLEARS ONE TRAP AT ONCE',
    make: (s) => {
      give(s.player, 'kit');
      return 'MADE DISARM KIT.';
    },
  },
];

/** Why a recipe cannot be made right now, or null when it can. */
export function blocked(state: SimState, r: Recipe): string | null {
  if (!has(state, r.needs)) return 'MISSING PARTS';
  if (r.out && count(state.player, r.out) >= ITEM_DEFS[r.out].max) return 'CARRYING ENOUGH';
  return r.when ? r.when(state) : null;
}

export function craft(state: SimState, index: number, hooks: CraftHooks): boolean {
  const r = RECIPES[index];
  if (!r) return false;
  const why = blocked(state, r);
  if (why) {
    hooks.say(`${r.name}: ${why}.`, 2.6);
    return false;
  }
  for (const [k, n] of r.needs) take(state.player, k, n);
  const line = r.make(state);
  hooks.push({ type: 'craft' });
  hooks.say(line, 3);
  return true;
}
