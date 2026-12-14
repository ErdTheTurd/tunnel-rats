import type { ItemKind, PickupItem, PlayerState, SimEvent, SimState } from './types';

export interface ItemDef {
  name: string;
  /** One line in the pack. */
  desc: string;
  /** What using it from the pack does; passive things only sit there and work. */
  use?: 'heal' | 'load' | 'light' | 'equip' | 'read';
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
export const BANDAGE_HEAL = 0.4;
export const AMMO_PER_BOX = 4;
export const AMMO_CAP = 12;
export const PICKUP_REACH = 1.0;

export const ITEM_DEFS: Record<ItemKind, ItemDef> = {
  ammo: { name: 'LOOSE ROUNDS', desc: 'LOAD THEM INTO THE PISTOL', use: 'load', verb: 'LOAD', max: 24, noun: 'ROUNDS' },
  bandage: { name: 'BANDAGE', desc: 'WRAP A WOUND. HEALS', use: 'heal', verb: 'WRAP', max: 4, noun: 'BANDAGE' },
  matches: { name: 'MATCHES', desc: 'A LITTLE MORE TORCH TIME', use: 'light', verb: 'STRIKE', max: 6, noun: 'MATCHES' },
  battery: { name: 'BATTERY', desc: 'MUCH MORE TORCH TIME', use: 'light', verb: 'FIT', max: 4, noun: 'BATTERY' },
  knife: { name: 'KNIFE', desc: 'V STABS. QUIET FROM BEHIND', use: 'equip', verb: 'DRAW', max: 1, noun: 'KNIFE' },
  cutters: { name: 'WIRE CUTTERS', desc: 'CLIP WIRES WITHOUT A SOUND', max: 1, noun: 'CUTTERS' },
  charge: { name: 'SATCHEL CHARGE', desc: 'PLANT IT ON THE TARGET', max: 2, noun: 'CHARGE' },
  bar: { name: 'PRYING BAR', desc: 'FORCES BARRED HATCHES', max: 1, noun: 'PRYING BAR' },
  key: { name: 'IRON KEY', desc: 'OPENS A BARRED HATCH', max: 1, noun: 'KEY' },
  brasskey: { name: 'BRASS KEY', desc: 'SMALL AND WORN. FITS A LOCK', max: 1, noun: 'BRASS KEY' },
  note: { name: 'SCRAP OF PAPER', desc: 'SOMEONE\'S PENCILLED NUMBERS', use: 'read', verb: 'READ', max: 4, noun: 'SCRAP' },
  intel: { name: 'INTEL PAPERS', desc: 'TAKE THEM TO THE EXIT', max: 1, noun: 'PAPERS', mission: true },
  tags: { name: 'DOG TAGS', desc: 'BRING DANNY HOME', max: 1, noun: 'DOG TAGS', mission: true },
  codebook: { name: 'CODEBOOK', desc: 'THEIR CIPHER, ON PAPER', max: 1, noun: 'CODEBOOK', mission: true },
  camera: { name: 'CAMERA', desc: 'THREE WEEKS OF FILM', max: 1, noun: 'CAMERA', mission: true },
  mapcase: { name: 'MAP CASE', desc: 'MAPS FROM THE OFFICER', max: 1, noun: 'MAP CASE', mission: true },
  ledger: { name: 'MEDICAL PAPERS', desc: 'WARD LEDGER AND LISTS', max: 1, noun: 'PAPERS', mission: true },
};

/** Pack order: tools first, then supplies, then the mission's own papers. */
export const ITEM_ORDER: ItemKind[] = [
  'knife', 'cutters', 'bar', 'key', 'brasskey', 'note', 'charge', 'bandage', 'ammo', 'battery', 'matches',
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
  if (kind === 'knife') p.knifeOut = true;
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
  ammo: 'Four rounds in a rag. Loose, but good.',
  bandage: 'A field dressing, still sealed.',
  matches: 'A tin of matches, dry.',
  battery: 'A fat cell for the torch. Still has a charge.',
  brasskey: 'A small brass key, green at the teeth.',
  note: 'Pencilled numbers on a scrap of paper.',
  knife: 'A short knife. Plain steel, wrapped grip.',
  cutters: 'Wire cutters. Now you can clip quietly.',
  charge: 'Another satchel charge.',
  bar: 'A steel prying bar. Heavy. Something here is locked.',
  key: 'An iron key on a loop of cord.',
  intel: 'A tin box of papers. You take all of it.',
  tags: 'Two tags on a chain, still warm from the earth.',
  codebook: 'A cipher book, cover stamped in red.',
  camera: 'The camera. You leave the back shut.',
  mapcase: 'A leather map case, heavy with paper.',
  ledger: 'The ward ledger and the supply lists.',
};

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
  const p = state.player;
  const def = ITEM_DEFS[it.kind];
  if (!give(p, it.kind, it.kind === 'ammo' ? AMMO_PER_BOX : 1)) {
    hooks.say(`You already carry all the ${def.name.toLowerCase()} you can.`, 2.6);
    return true;
  }
  it.taken = true;
  state.pickKind = it.kind;
  hooks.push({ type: 'pickup', item: it.kind });
  hooks.say(PICKUP_LINES[it.kind], 3.2);
  return true;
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
        hooks.say('You are not hurt enough to need it.', 2.4);
        return false;
      }
      take(p, kind);
      p.health = Math.min(1, p.health + BANDAGE_HEAL);
      p.poisonT = 0;
      hooks.say('You bind the wound tight. The bleeding slows.', 3);
      break;
    case 'load': {
      if (p.ammo >= AMMO_CAP) {
        hooks.say('The pistol is full.', 2);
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
        hooks.say('The torch is already bright.', 2);
        return false;
      }
      take(p, kind);
      p.battery = Math.min(BATTERY_MAX, p.battery + (kind === 'battery' ? BATTERY_SECONDS : MATCH_SECONDS));
      if (!p.flashlightOn && p.battery > 0) {
        p.flashlightOn = true;
        hooks.push({ type: 'flashlight_toggle', on: true });
      }
      hooks.say(kind === 'battery' ? 'The beam steadies, white again.' : 'A match flares. The torch coughs back to life.', 3);
      break;
    }
    case 'read': {
      const n = state.notes[state.notes.length - 1];
      if (!n) {
        hooks.say('Nothing legible.', 2);
        return false;
      }
      state.reading = { title: n.title, lines: n.lines, map: false };
      return true;
    }
    case 'equip':
      p.knifeOut = !p.knifeOut;
      hooks.say(p.knifeOut ? 'You draw the knife.' : 'You put the knife away.', 2);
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
    hooks.say('The torch dies. Batteries or matches, if you have them.', 4);
  }
}

export function initialInventory(): Partial<Record<ItemKind, number>> {
  return {};
}
