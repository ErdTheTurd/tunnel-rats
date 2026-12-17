import { addSheet, foundSheet } from './maps';
import type { ItemKind, PickupItem, PlayerState, SimEvent, SimState } from './types';

export interface ItemDef {
  name: string;
  /** One line in the pack. */
  desc: string;
  /** What using it from the pack does; passive things only sit there and work. */
  use?: 'heal' | 'load' | 'light' | 'equip' | 'read' | 'pour' | 'map' | 'brace' | 'place' | 'book';
  /** Verb on the use button. */
  verb?: string;
  mission?: boolean;
  /** Most you can carry. */
  max: number;
  /** World prompt: "E TAKE <noun>". */
  noun: string;
}

export const BATTERY_START = 300;
export const BATTERY_MAX = 600;
export const MATCH_SECONDS = 40;
export const BATTERY_SECONDS = 150;
export const TORCH_SECONDS = 90;
export const BANDAGE_HEAL = 0.4;
export const MEDKIT_HEAL = 0.8;
export const AMMO_PER_BOX = 4;
export const AMMO_CAP = 12;
export const PICKUP_REACH = 1.0;

export const ITEM_DEFS: Record<ItemKind, ItemDef> = {
  ammo: { name: 'LOOSE ROUNDS', desc: 'LOADS THE PISTOL', use: 'load', verb: 'LOAD', max: 24, noun: 'ROUNDS' },
  bandage: { name: 'BANDAGE', desc: 'RESTORES HEALTH', use: 'heal', verb: 'WRAP', max: 4, noun: 'BANDAGE' },
  matches: { name: 'MATCHES', desc: 'RELIGHTS TORCH. SHORT', use: 'light', verb: 'STRIKE', max: 6, noun: 'MATCHES' },
  battery: { name: 'BATTERY', desc: 'REFILLS TORCH', use: 'light', verb: 'FIT', max: 4, noun: 'BATTERY' },
  knife: { name: 'KNIFE', desc: 'V STABS. QUIET FROM REAR', use: 'equip', verb: 'DRAW', max: 1, noun: 'KNIFE' },
  cutters: { name: 'WIRE CUTTERS', desc: 'CUTS TRIPWIRE. QUIET', max: 1, noun: 'CUTTERS' },
  charge: { name: 'SATCHEL CHARGE', desc: 'SET ON TARGET', max: 2, noun: 'CHARGE' },
  bar: { name: 'PRYING BAR', desc: 'OPENS BARRED HATCH', max: 1, noun: 'PRYING BAR' },
  key: { name: 'IRON KEY', desc: 'OPENS BARRED HATCH', max: 1, noun: 'KEY' },
  brasskey: { name: 'BRASS KEY', desc: 'FITS A SMALL LOCK', max: 1, noun: 'BRASS KEY' },
  shovel: { name: 'SHOVEL', desc: 'HOLD E TO DIG. V SWINGS. SLOW, LOUD', use: 'equip', verb: 'TAKE OUT', max: 1, noun: 'SHOVEL' },
  brush: { name: 'BRUSH', desc: 'HOLD E ON A SIGN. CLEANS 3', max: 1, noun: 'BRUSH' },
  bulb: { name: 'SPARE BULB', desc: 'FITS THE TORCH. LIGHT +1', max: 4, noun: 'BULB' },
  lamp: { name: 'FLASHLIGHT', desc: 'BIGGER BEAM. LIGHT +2', max: 2, noun: 'FLASHLIGHT' },
  canteen: { name: 'CANTEEN', desc: 'HOLDS 3 POURS. T POURS', use: 'pour', verb: 'POUR', max: 1, noun: 'CANTEEN' },
  bucket: { name: 'BUCKET', desc: 'HOLDS 6 POURS. T POURS', use: 'pour', verb: 'POUR', max: 1, noun: 'BUCKET' },
  map: { name: 'MAP', desc: 'N HOLDS IT UP', use: 'map', verb: 'HOLD UP', max: 6, noun: 'MAP' },
  charcoal: { name: 'GREASE PENCIL', desc: 'MARKS A HELD MAP', use: 'map', verb: 'MARK', max: 1, noun: 'GREASE PENCIL' },
  ladder: { name: 'LADDER', desc: 'E UNDER A HOLE TO PLACE', use: 'place', verb: 'PLACE', max: 3, noun: 'LADDER' },
  torch: { name: 'RAG TORCH', desc: 'REFILLS TORCH. SHORT', use: 'light', verb: 'LIGHT', max: 3, noun: 'TORCH' },
  parchment: { name: 'PARCHMENT', desc: 'BLANK. 4 MAKE A MAP', max: 12, noun: 'PARCHMENT' },
  bamboo: { name: 'BAMBOO', desc: 'CRAFTING', max: 8, noun: 'BAMBOO' },
  vine: { name: 'VINE', desc: 'CRAFTING', max: 6, noun: 'VINE' },
  cloth: { name: 'CLOTH', desc: 'CRAFTING', max: 8, noun: 'CLOTH' },
  stick: { name: 'STICK', desc: 'CRAFTING', max: 8, noun: 'STICK' },
  fuel: { name: 'FUEL OIL', desc: 'CRAFTING', max: 4, noun: 'FUEL' },
  bristles: { name: 'BRISTLES', desc: 'CRAFTING', max: 4, noun: 'BRISTLES' },
  wire: { name: 'WIRE', desc: 'CRAFTING', max: 4, noun: 'WIRE' },
  brace: { name: 'SHOVEL BRACE', desc: 'FITS THE SHOVEL. DIGS FASTER', use: 'brace', verb: 'FIT', max: 1, noun: 'BRACE' },
  kit: { name: 'DISARM KIT', desc: 'CLEARS ONE TRAP AT ONCE', max: 3, noun: 'KIT' },
  note: { name: 'PAPER SCRAP', desc: 'HANDWRITTEN NUMBERS', use: 'read', verb: 'READ', max: 4, noun: 'SCRAP' },
  intel: { name: 'DOCUMENTS', desc: 'TAKE TO EXIT', max: 1, noun: 'PAPERS', mission: true },
  tags: { name: 'DOG TAGS', desc: 'CPL REYES. TAKE TO EXIT', max: 1, noun: 'DOG TAGS', mission: true },
  codebook: { name: 'CODEBOOK', desc: 'TAKE TO EXIT', max: 1, noun: 'CODEBOOK', mission: true },
  camera: { name: 'CAMERA', desc: 'TAKE TO EXIT', max: 1, noun: 'CAMERA', mission: true },
  mapcase: { name: 'MAP CASE', desc: 'TAKE TO EXIT', max: 1, noun: 'MAP CASE', mission: true },
  scrap: { name: 'SCRAP METAL', desc: 'TIN, SHELL FRAGMENTS. CRAFTING', max: 8, noun: 'SCRAP' },
  glass: { name: 'GLASS', desc: 'SHARDS. CRAFTING', max: 4, noun: 'GLASS' },
  powder: { name: 'BLACK POWDER', desc: 'FROM DUDS. CRAFTING', max: 4, noun: 'POWDER' },
  casing: { name: 'TIN CASING', desc: 'A ROLLED TUBE. CRAFTING', max: 2, noun: 'CASING' },
  blade: { name: 'STEEL BLADE', desc: 'FOR A SHOVEL OR KNIFE', max: 2, noun: 'BLADE' },
  haft: { name: 'HAFT', desc: 'A SHAPED HANDLE. CRAFTING', max: 2, noun: 'HAFT' },
  rope: { name: 'ROPE', desc: 'TWISTED VINE. BINDING', max: 4, noun: 'ROPE' },
  medkit: { name: 'MEDKIT', desc: 'RESTORES MOST HEALTH', use: 'heal', verb: 'USE', max: 2, noun: 'MEDKIT' },
  manual: { name: 'FIELD MANUAL', desc: 'EVERY RECIPE. B READS IT', use: 'book', verb: 'READ', max: 1, noun: 'FIELD MANUAL' },
  ledger: { name: 'HOSPITAL LEDGER', desc: 'TAKE TO EXIT', max: 1, noun: 'PAPERS', mission: true },
};

/** Pack order: tools first, then supplies, then the mission's own papers. */
export const ITEM_ORDER: ItemKind[] = [
  'knife', 'shovel', 'brush', 'cutters', 'bar', 'key', 'brasskey', 'manual', 'map', 'charcoal', 'canteen', 'bucket', 'ladder', 'kit', 'brace', 'note', 'charge', 'medkit', 'bandage', 'ammo', 'battery', 'matches', 'torch',
  'parchment', 'bamboo', 'vine', 'rope', 'cloth', 'stick', 'fuel', 'bristles', 'wire', 'scrap', 'glass', 'powder', 'casing', 'blade', 'haft',
  'intel', 'tags', 'codebook', 'camera', 'mapcase', 'ledger',
];

export interface ItemHooks {
  push: (e: SimEvent) => void;
  say: (text: string, t?: number) => void;
}

export function count(p: PlayerState, kind: ItemKind): number {
  return p.inv[kind] ?? 0;
}

export function give(p: PlayerState, kind: ItemKind, n = 1): boolean {
  const have = count(p, kind);
  const max = ITEM_DEFS[kind].max;
  if (have >= max) return false;
  p.inv[kind] = Math.min(max, have + n);
  if (kind === 'bar' || kind === 'key') p.hasBar = true;
  if (kind === 'knife') {
    p.knifeOut = true;
    p.shovelOut = false;
  }
  if (kind === 'brush') p.brushUses = 0;
  return true;
}

export function take(p: PlayerState, kind: ItemKind, n = 1): boolean {
  const have = count(p, kind);
  if (have < n) return false;
  const left = have - n;
  if (left <= 0) delete p.inv[kind];
  else p.inv[kind] = left;
  return true;
}

export function packList(p: PlayerState): { kind: ItemKind; count: number }[] {
  const out: { kind: ItemKind; count: number }[] = [];
  for (const kind of ITEM_ORDER) {
    const n = count(p, kind);
    if (n > 0) out.push({ kind, count: n });
  }
  return out;
}

const PICKUP_LINES: Record<ItemKind, string> = {
  ammo: 'GOT 4 ROUNDS.',
  bandage: 'GOT BANDAGE.',
  matches: 'GOT MATCHES.',
  battery: 'GOT BATTERY.',
  brasskey: 'GOT BRASS KEY.',
  note: 'GOT PAPER SCRAP.',
  knife: 'GOT KNIFE.',
  shovel: 'GOT SHOVEL.',
  brush: 'GOT BRUSH.',
  cutters: 'GOT WIRE CUTTERS.',
  charge: 'GOT SATCHEL CHARGE.',
  bar: 'GOT PRYING BAR.',
  key: 'GOT IRON KEY.',
  intel: 'GOT DOCUMENTS.',
  tags: 'GOT DOG TAGS.',
  codebook: 'GOT CODEBOOK.',
  camera: 'GOT CAMERA.',
  mapcase: 'GOT MAP CASE.',
  ledger: 'GOT LEDGER.',
  manual: 'GOT FIELD MANUAL. B READS IT.',
  scrap: 'GOT SCRAP METAL.',
  glass: 'GOT GLASS.',
  powder: 'GOT BLACK POWDER.',
  casing: 'GOT TIN CASING.',
  blade: 'GOT STEEL BLADE.',
  haft: 'GOT HAFT.',
  rope: 'GOT ROPE.',
  medkit: 'GOT MEDKIT.',
  bulb: 'FITTED BULB.',
  lamp: 'FITTED FLASHLIGHT.',
  canteen: 'GOT CANTEEN.',
  bucket: 'GOT BUCKET.',
  map: 'GOT MAP.',
  charcoal: 'GOT GREASE PENCIL.',
  ladder: 'GOT LADDER.',
  torch: 'GOT RAG TORCH.',
  parchment: 'GOT PARCHMENT.',
  bamboo: 'GOT BAMBOO.',
  vine: 'GOT VINE.',
  cloth: 'GOT CLOTH.',
  stick: 'GOT STICK.',
  fuel: 'GOT FUEL OIL.',
  bristles: 'GOT BRISTLES.',
  wire: 'GOT WIRE.',
  brace: 'GOT SHOVEL BRACE.',
  kit: 'GOT DISARM KIT.',
};

export const LIGHT_MAX = 4;
export const WATER_CAP = { canteen: 3, bucket: 6 } as const;

export function waterCap(p: PlayerState): number {
  return (count(p, 'canteen') ? WATER_CAP.canteen : 0) + (count(p, 'bucket') ? WATER_CAP.bucket : 0);
}

/** The item E would pick up: close, and not behind you. */
export function pickupTarget(state: SimState): PickupItem | null {
  const { player, map } = state;
  let best: PickupItem | null = null;
  let bestScore = Infinity;
  for (const it of map.items) {
    if (it.taken) continue;
    const dx = it.x - player.x;
    const dy = it.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > PICKUP_REACH) continue;
    let off = Math.abs(Math.atan2(dy, dx) - player.angle);
    while (off > Math.PI) off = Math.abs(off - Math.PI * 2);
    if (off > 1.25 && d > 0.45) continue;
    const score = d + off * 0.3;
    if (score < bestScore) {
      best = it;
      bestScore = score;
    }
  }
  return best;
}

/** True if something was picked up (or refused with a reason). */
export function pickupNearest(state: SimState, hooks: ItemHooks): boolean {
  const it = pickupTarget(state);
  if (!it) return false;
  const def = ITEM_DEFS[it.kind];
  const got = grantItem(state, it.kind, it.kind === 'ammo' ? AMMO_PER_BOX : 1, it.id, hooks);
  if (got === 'max') return true;
  if (got === 'full') {
    hooks.say(`You already carry all the ${def.name.toLowerCase()} you can.`, 2.6);
    return true;
  }
  it.taken = true;
  state.pickKind = it.kind;
  hooks.push({ type: 'pickup', item: it.kind });
  if (it.kind !== 'bulb' && it.kind !== 'lamp') hooks.say(PICKUP_LINES[it.kind], 3.2);
  return true;
}

/**
 * Puts a found thing where it belongs: bulbs and flashlights fit the torch at once, a map becomes a sheet,
 * everything else goes in the pack. 'max' means refused with a line already said; 'full' means no room.
 */
export function grantItem(state: SimState, kind: ItemKind, n: number, salt: number, hooks: ItemHooks): 'ok' | 'full' | 'max' {
  const p = state.player;
  if (kind === 'bulb' || kind === 'lamp') {
    if (p.lightLevel >= LIGHT_MAX) {
      hooks.say('LIGHT ALREADY AT MAX.', 2.6);
      return 'max';
    }
    p.lightLevel = Math.min(LIGHT_MAX, p.lightLevel + (kind === 'lamp' ? 2 : 1));
    hooks.push({ type: 'fit' });
    hooks.say(`${PICKUP_LINES[kind]} LIGHT ${p.lightLevel}.`, 3.2);
    return 'ok';
  }
  if (kind === 'map') {
    if (p.sheets.length >= ITEM_DEFS.map.max) return 'full';
    addSheet(p, foundSheet(state, salt));
    return 'ok';
  }
  return give(p, kind, n) ? 'ok' : 'full';
}
export function prompt(state: SimState): { item: PickupItem; text: string } | null {
  if (state.mode !== 'playing') return null;
  const it = pickupTarget(state);
  if (!it) return null;
  return { item: it, text: `TAKE ${ITEM_DEFS[it.kind].noun}` };
}

/** Use something from the pack. Returns true if it did anything. */
export function useItem(state: SimState, kind: ItemKind, hooks: ItemHooks): boolean {
  const p = state.player;
  const def = ITEM_DEFS[kind];
  if (count(p, kind) <= 0 || !def.use) return false;
  switch (def.use) {
    case 'heal':
      if (p.health >= 0.99) {
        hooks.say('HEALTH FULL.', 2.4);
        return false;
      }
      take(p, kind);
      p.health = Math.min(1, p.health + (kind === 'medkit' ? MEDKIT_HEAL : BANDAGE_HEAL));
      p.poisonT = 0;
      hooks.say(kind === 'medkit' ? 'MEDKIT USED.' : 'BANDAGE USED.', 2.4);
      break;
    case 'load': {
      if (p.ammo >= AMMO_CAP) {
        hooks.say('PISTOL FULL.', 2);
        return false;
      }
      const room = AMMO_CAP - p.ammo;
      const n = Math.min(room, count(p, 'ammo'));
      take(p, 'ammo', n);
      p.ammo += n;
      hooks.say(`${n} rounds thumbed into the magazine.`, 2.6);
      break;
    }
    case 'light': {
      if (p.battery >= BATTERY_MAX - 1) {
        hooks.say('BATTERY FULL.', 2);
        return false;
      }
      take(p, kind);
      p.battery = Math.min(BATTERY_MAX, p.battery + (kind === 'battery' ? BATTERY_SECONDS : kind === 'torch' ? TORCH_SECONDS : MATCH_SECONDS));
      if (!p.flashlightOn && p.battery > 0) {
        p.flashlightOn = true;
        hooks.push({ type: 'flashlight_toggle', on: true });
      }
      hooks.say(kind === 'battery' ? 'BATTERY REPLACED.' : kind === 'torch' ? 'TORCH LIT.' : 'MATCH LIT.', 3);
      break;
    }
    case 'read': {
      const n = state.notes[state.notes.length - 1];
      if (!n) {
        hooks.say('NOTHING TO READ.', 2);
        return false;
      }
      state.reading = { title: n.title, lines: n.lines, map: false };
      return true;
    }
    case 'pour': {
      if (p.water <= 0) {
        hooks.say('EMPTY. FILL AT A WELL.', 2.4);
        return false;
      }
      state.invOpen = false;
      hooks.say('AIM AT A SURFACE. PRESS T.', 3);
      return true;
    }
    case 'map':
      if (!p.sheets.length) {
        hooks.say('NO MAP.', 2);
        return false;
      }
      state.invOpen = false;
      state.mapOpen = true;
      state.mapLevel = state.map.level;
      hooks.push({ type: 'unfold' });
      return true;
    case 'brace':
      if (!count(p, 'shovel')) {
        hooks.say('NO SHOVEL.', 2);
        return false;
      }
      take(p, kind);
      p.braced = true;
      hooks.say('BRACE FITTED.', 2.4);
      break;
    case 'book':
      state.invOpen = false;
      state.bookOpen = true;
      state.messageT = 0;
      hooks.push({ type: 'unfold' });
      return true;
    case 'place':
      state.invOpen = false;
      hooks.say('STAND UNDER A HOLE. PRESS E.', 3);
      return true;
    case 'equip':
      if (kind === 'shovel') {
        p.shovelOut = !p.shovelOut;
        if (p.shovelOut) p.knifeOut = false;
        hooks.say(p.shovelOut ? 'SHOVEL OUT.' : 'SHOVEL AWAY.', 2);
      } else {
        p.knifeOut = !p.knifeOut;
        if (p.knifeOut) p.shovelOut = false;
        hooks.say(p.knifeOut ? 'KNIFE OUT.' : 'KNIFE AWAY.', 2);
      }
      break;
  }
  hooks.push({ type: 'use_item', item: kind });
  return true;
}

/** Torch time burns only while it is lit. */
export function updateBattery(state: SimState, dt: number, hooks: ItemHooks): void {
  const p = state.player;
  if (!p.flashlightOn) return;
  p.battery = Math.max(0, p.battery - dt);
  if (p.battery <= 0) {
    p.flashlightOn = false;
    hooks.push({ type: 'flashlight_toggle', on: false });
    hooks.push({ type: 'battery_dead' });
    hooks.say('LIGHT OUT. NEED BATTERY OR MATCHES.', 4);
  }
}

export function initialInventory(): Partial<Record<ItemKind, number>> {
  return {};
}
