import { ITEM_DEFS, LIGHT_MAX, count, give, take, waterCap } from './items';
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
  /** What it makes, for the audit: every findable item must be made by some recipe. */
  yields?: ItemKind;
  /** A condition beyond the ingredients, with the words shown when it is not met. */
  when?: (state: SimState) => string | null;
  make: (state: SimState) => string;
}

export interface CraftHooks {
  push: (e: SimEvent) => void;
  say: (text: string, t?: number) => void;
}

const has = (state: SimState, needs: [ItemKind, number][]): boolean => needs.every(([k, n]) => count(state.player, k) >= n);

const CORE: Recipe[] = [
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

const CORE_YIELDS: Record<string, ItemKind> = { ladder: 'ladder', canteen: 'canteen', bucket: 'bucket', torch: 'torch', bandage: 'bandage', map: 'map', brush: 'brush', brace: 'brace', kit: 'kit' };

/** A plain recipe: some parts in, one or more of an item out. */
function part(id: string, name: string, needs: [ItemKind, number][], out: ItemKind, makes: string, n = 1): Recipe {
  return {
    id,
    name,
    needs,
    makes,
    out,
    yields: out,
    make: (s) => {
      give(s.player, out, n);
      return `MADE ${name}.`;
    },
  };
}

/** Light is not carried: a bulb or flashlight fits the torch the moment it exists. */
function fitting(id: string, name: string, needs: [ItemKind, number][], gain: number, makes: string, yields: ItemKind): Recipe {
  return {
    id,
    name,
    needs,
    makes,
    yields,
    when: (s) => (s.player.lightLevel >= LIGHT_MAX ? 'BEAM AT FULL' : null),
    make: (s) => {
      s.player.lightLevel = Math.min(LIGHT_MAX, s.player.lightLevel + gain);
      return `FITTED. LIGHT ${s.player.lightLevel}.`;
    },
  };
}

/**
 * Everything that can be found can also be made, from parts scrounged out of the tunnels. Raw parts convert
 * into each other at a loss, so finding is always cheaper than making; the rare pieces (blade, casing, powder,
 * glass) are scarce on the floor and cost a chain of crafts to build.
 */
const MADE: Recipe[] = [
  part('rope', 'ROPE', [['vine', 2]], 'rope', 'TWISTED VINE. BINDING'),
  part('sticks', 'SPLIT BAMBOO', [['bamboo', 1]], 'stick', 'SPLITS INTO 2 STICKS', 2),
  part('pole', 'LASHED POLE', [['stick', 3], ['rope', 1]], 'bamboo', 'A POLE OF BAMBOO'),
  part('unlay', 'STRIP ROPE', [['rope', 1]], 'vine', 'BACK TO ONE VINE'),
  part('sacking', 'WOVEN SACKING', [['vine', 3]], 'cloth', 'ROUGH CLOTH'),
  part('tar', 'PINE TAR', [['stick', 2], ['scrap', 1]], 'fuel', 'BOILED IN A TIN. BURNS'),
  part('fray', 'FRAYED ROPE', [['rope', 1]], 'bristles', 'STIFF FIBRES, 2', 2),
  part('draw', 'DRAWN WIRE', [['scrap', 2]], 'wire', 'TIN STRIP, TWISTED'),
  part('bark', 'BARK PAPER', [['bamboo', 1], ['cloth', 1]], 'parchment', 'PRESSED SHEET'),
  part('flat', 'FLATTENED TIN', [['wire', 2]], 'scrap', 'BEATEN FLAT'),
  part('glass', 'SLAG GLASS', [['scrap', 2], ['fuel', 1]], 'glass', 'MELTED. A LENS OR BULB'),
  part('powder', 'SCRAPED POWDER', [['matches', 4]], 'powder', 'HEADS SCRAPED OFF'),
  part('matches', 'MATCHES', [['stick', 1], ['powder', 1]], 'matches', 'HEADS DIPPED, 2', 2),
  part('pencil', 'GREASE PENCIL', [['stick', 2], ['matches', 1]], 'charcoal', 'CHARRED STICKS. MARKS MAPS'),
  part('casing', 'TIN CASING', [['scrap', 2], ['wire', 1]], 'casing', 'A ROLLED TUBE'),
  part('blade', 'STEEL BLADE', [['scrap', 3], ['charcoal', 1]], 'blade', 'HEATED AND BEATEN'),
  part('haft', 'HAFT', [['stick', 2], ['cloth', 1]], 'haft', 'SHAPED, WRAPPED'),
  part('shovel', 'SHOVEL', [['blade', 1], ['haft', 1], ['rope', 1]], 'shovel', 'BLADE, HAFT, BINDING'),
  part('knife', 'KNIFE', [['blade', 1], ['stick', 1], ['cloth', 1]], 'knife', 'BLADE WITH A GRIP'),
  part('cutters', 'WIRE CUTTERS', [['scrap', 3], ['wire', 1]], 'cutters', 'PIVOTED JAWS'),
  part('bar', 'PRYING BAR', [['scrap', 4]], 'bar', 'A HAMMERED ROD'),
  part('key', 'IRON KEY', [['scrap', 3], ['charcoal', 1]], 'key', 'FILED TO FIT'),
  part('brasskey', 'BRASS KEY', [['scrap', 2], ['charcoal', 1]], 'brasskey', 'FILED TO FIT'),
  part('charge', 'SATCHEL CHARGE', [['powder', 3], ['cloth', 1], ['rope', 1]], 'charge', 'POWDER IN A SACK'),
  part('rounds', 'ROUNDS', [['powder', 1], ['scrap', 1]], 'ammo', 'LOADS 3 ROUNDS', 3),
  part('battery', 'BATTERY', [['scrap', 1], ['charcoal', 1], ['cloth', 1]], 'battery', 'ZINC CAN, CARBON ROD'),
  fitting('bulb', 'BULB', [['glass', 1], ['wire', 2]], 1, 'FITS THE TORCH. LIGHT +1', 'bulb'),
  fitting('flashlight', 'FLASHLIGHT', [['casing', 1], ['battery', 1], ['glass', 1], ['wire', 2]], 2, 'CASING, CELL, LENS. LIGHT +2', 'lamp'),
  part('medkit', 'MEDKIT', [['bandage', 2], ['scrap', 1], ['fuel', 1]], 'medkit', 'DRESSINGS IN A TIN'),
  part('manual', 'FIELD MANUAL', [['parchment', 4], ['charcoal', 1], ['rope', 1]], 'manual', 'BOUND PAGES. LISTS ALL'),
];

export const RECIPES: Recipe[] = [...CORE.map((r) => ({ ...r, yields: CORE_YIELDS[r.id] })), ...MADE];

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
