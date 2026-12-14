import { AMMO_PER_BOX, count, give, take } from './items';
import { hashString, mulberry32 } from './rng';
import type { BObj, BObjType, Bench, BenchDoc, BenchKind, Chain, ItemKind, Prop, SimState, Trap } from './types';

/** The pack strip along the bottom edge: drag things here to take them. */
export const STRIP = 20;
export const CLOSE_BTN = { w: 15, h: 13, pad: 2 };
export const DRAWER_FH = 16;
export const DRAWER_DEPTH = 28;
export const READ_PAGE = { w: 150, h: 104 };

type Rng = () => number;

export interface BenchHooks {
  say: (text: string, t?: number) => void;
  push: (e: import('./types').SimEvent) => void;
  noise: (x: number, y: number, r: number) => void;
  trigger: (trap: Trap) => void;
  intel: () => void;
  heal: (amount: number) => void;
  /** The world position of the prop being worked. */
  at: { x: number; y: number };
  chainOpened: (chain: Chain) => void;
}

const PROP_BENCH: Partial<Record<Prop['kind'], BenchKind>> = {
  desk: 'desk',
  crate: 'crate',
  shelf: 'shelf',
  maptable: 'maptable',
  ktable: 'kitchen',
  pot: 'pot',
  cot: 'bunk',
  radio: 'radio',
  stove: 'stove',
  well: 'well',
  strongbox: 'strongbox',
  footlocker: 'footlocker',
  panel: 'panel',
};

export const benchKindOf = (k: Prop['kind']): BenchKind | undefined => PROP_BENCH[k];

const Z: Record<BObjType, number> = {
  deco: 0, cavity: 1, item: 3, doc: 4, drawer: 5, plate: 5, lid: 7, cloth: 6.5, papers: 7, jar: 7, bowl: 6, weight: 7,
  wire: 8, wheel: 8, dial: 8, crank: 8, bucket: 6, lock: 9,
};

/** How loudly each kind of piece makes itself heard when first moved. */
const NOISE: Partial<Record<BObjType, number>> = { drawer: 2.6, lid: 3.4, plate: 2.4, papers: 1.2, cloth: 0.8, jar: 2.2, weight: 1.4, bowl: 1.6 };

const tableH = (b: Bench): number => b.h - STRIP;

function mk(b: Bench, type: BObjType, x: number, y: number, w: number, h: number, extra: Partial<BObj> = {}): BObj {
  const o: BObj = {
    id: b.objs.length,
    type,
    x,
    y,
    w,
    h,
    hx: x,
    hy: y,
    tx: 0,
    ty: 0,
    mode: type === 'item' || type === 'doc' || type === 'jar' || type === 'cloth' || type === 'papers' || type === 'weight' || type === 'bowl' ? 'free' : 'fixed',
    t: 0,
    z: Z[type],
    ...extra,
  };
  b.objs.push(o);
  return o;
}

const slider = (b: Bench, type: BObjType, x: number, y: number, w: number, h: number, tx: number, ty: number, extra: Partial<BObj> = {}): BObj =>
  mk(b, type, x, y, w, h, { mode: 'slide', tx, ty, ...extra });

export const byId = (b: Bench, id: number): BObj => b.objs[id]!;

function displacement(o: BObj): number {
  return Math.hypot(o.x - o.hx, o.y - o.hy);
}

/** A slab covers what is under it until it has been slid or shoved far enough. */
function coversStill(c: BObj): boolean {
  if (c.mode === 'slide') return c.t < 0.55;
  return displacement(c) < Math.max(c.w, c.h) * 0.62;
}

export function isCovered(b: Bench, o: BObj): boolean {
  if (o.inside !== undefined && byId(b, o.inside).t < 0.4) return true;
  return !!o.under?.some((id) => coversStill(byId(b, id)));
}

const isLoot = (o: BObj): boolean => !o.taken && (o.type === 'item' || (o.type === 'doc' && !!o.doc?.gives) || (o.type === 'bowl' && o.food !== undefined));

/** Nothing left to take (a bench that has been opened and picked clean stops asking). */
export function benchExhausted(b: Bench): boolean {
  if (b.kind === 'radio' || b.kind === 'maptable' || b.kind === 'well') return false;
  return b.opened && !b.objs.some(isLoot);
}

// ------------------------------------------------------------------ building

interface Ctx {
  state: SimState;
  prop: Prop;
  propIdx: number;
  level: number;
  rng: Rng;
  chain: Chain | undefined;
  role: 'source' | 'target' | undefined;
}

/** The reward items, laid out in a row at (x, y). */
function layOut(b: Bench, items: ItemKind[], x: number, y: number, gap: number, extra: Partial<BObj> = {}): BObj[] {
  return items.map((k, i) => mk(b, 'item', x + i * gap, y, 16, 16, { item: k, ...extra }));
}

function lootItems(c: Ctx): ItemKind[] {
  const out: ItemKind[] = [];
  const l = c.prop.use?.loot;
  if (l) out.push(l.kind);
  return out;
}

function seedDoc(c: Ctx): BenchDoc | null {
  const d = c.prop.use?.doc;
  if (!d || d.map) return null;
  return { title: d.title, front: d.lines, back: ['NOTHING ELSE IS WRITTEN HERE.'] };
}

/** The clue a chain source holds: a scrawled code, or a folded sketch. */
function clueDoc(c: Ctx): BenchDoc | null {
  const ch = c.chain;
  if (!ch || c.role !== 'source') return null;
  if (ch.type === 'combo') {
    const code = ch.code.join('  ');
    return {
      title: 'SUPPLY MEMO',
      front: ['RE: THE BOX BELOW THE STORES.', 'ONLY THE QUARTERMASTER AND I', 'KNOW THE TURN OF THE WHEELS.', 'BURN THIS WHEN YOU HAVE IT.'],
      back: ['IN PENCIL, SMUDGED:', '', code, '', 'THREE WHEELS. LEFT TO RIGHT.'],
      gives: 'note',
      note: { title: 'PENCILLED NUMBERS', lines: ['A SUPPLY MEMO, TURNED OVER.', `THE WHEELS: ${ch.code.join(' ')}.`, 'THE BOX IS BELOW THE STORES.'] },
    };
  }
  if (ch.type === 'map_panel') {
    const t = c.state.levels[ch.target[0]]!.props[ch.target[1]]!;
    const room = c.state.levels[ch.target[0]]!.rooms.find((r) => t.x >= r.x0 && t.x < r.x1 + 1 && t.y >= r.y0 && t.y < r.y1 + 1);
    return {
      title: 'FOLDED SKETCH',
      front: ['A PENCIL PLAN OF THE TUNNELS,', 'FOLDED IN EIGHT. A RED CROSS.'],
      back: ['IN THE MARGIN:', 'LOOSE BOARD. LIFT AND SLIDE.', room ? room.name.toUpperCase() : 'THE OLD WORKINGS'],
      map: true,
      mark: { level: ch.target[0], x: t.x, y: t.y },
      gives: 'note',
      note: { title: 'FOLDED SKETCH', lines: ['A RED CROSS ON A PLAN.', `A LOOSE BOARD IN THE ${room ? room.name.toUpperCase() : 'OLD WORKINGS'}.`, ch.target[0] === 0 ? 'THE UPPER LEVEL.' : 'THE LOWER LEVEL.'] },
    };
  }
  return null;
}

function buildDesk(b: Bench, c: Ctx): void {
  const { w } = b;
  const th = tableH(b);
  const bandTop = th - 24;
  mk(b, 'deco', 6, 6, w - 12, th - 12, { style: 0, label: 'desk' });
  const dw = Math.floor((w - 24) / 3) - 3;
  const drawers: BObj[] = [];
  for (let i = 0; i < 3; i++) {
    drawers.push(slider(b, 'drawer', 10 + i * (dw + 4), bandTop + 1, dw, DRAWER_FH, 0, DRAWER_DEPTH, { style: i }));
  }
  if (c.state.levels[c.level]!.traps.some((t) => t.prop === c.propIdx && t.armed)) {
    const d = drawers[0]!;
    d.trapWire = true;
    mk(b, 'wire', d.x + 3, d.y + d.h - 4, d.w - 6, 3, { label: String(d.id) });
  }
  const items = lootItems(c);
  const clue = clueDoc(c);
  const doc = seedDoc(c);
  const pile = mk(b, 'papers', 14 + Math.floor(c.rng() * 8), 16, 56, 36, { style: 1 + Math.floor(c.rng() * 2) });
  const cloc = [0, 1, 2].sort(() => c.rng() - 0.5);
  const put = (o: BObj, drawer: BObj, ry = -DRAWER_DEPTH + 6 + Math.floor(c.rng() * 6)): void => {
    o.inside = drawer.id;
    o.rx = o.x - drawer.x;
    o.ry = ry;
    o.z = Z.drawer + 0.5;
  };
  const targetRole = c.role === 'target' && c.chain?.type === 'well_key';
  if (targetRole) {
    const d = drawers[1]!;
    d.locked = true;
    const lock = mk(b, 'lock', d.x + Math.floor(d.w / 2) - 5, d.y + 3, 10, 11, { lockKey: 'brasskey', locked: true, heldBy: d.id });
    d.heldBy = lock.id;
    const rs = layOut(b, c.chain!.reward, d.x + 6, d.y - 22, 18);
    rs.forEach((r) => put(r, d, -DRAWER_DEPTH + 8));
  }
  items.forEach((it, i) => {
    const o = mk(b, 'item', 30 + i * 20, 24, 16, 16, { item: it });
    if (c.rng() < 0.5) o.under = [pile.id];
    else put(o, drawers[cloc[i % 3] === 1 && targetRole ? 0 : cloc[i % 3]!]!);
  });
  if (c.rng() < 0.45) {
    const extra: ItemKind = c.rng() < 0.5 ? 'matches' : 'ammo';
    const o = mk(b, 'item', 30, 26, 16, 16, { item: extra });
    put(o, drawers[2]!);
  }
  if (clue) {
    const d = mk(b, 'doc', w - 96, 18, 60, 40, { doc: clue, style: 1 });
    if (c.rng() < 0.5) d.under = [pile.id];
    else {
      put(d, drawers[c.rng() < 0.5 ? 0 : 2]!, -DRAWER_DEPTH + 4);
      d.w = 40;
      d.h = 22;
    }
  } else if (doc) {
    mk(b, 'doc', w - 90, 20, 56, 36, { doc, style: 0 });
  }
  mk(b, 'deco', w - 40, th - 62, 16, 16, { style: 1, label: 'lamp' });
}

function buildCrate(b: Bench, c: Ctx, foot: boolean): void {
  const { w } = b;
  const th = tableH(b);
  const cx = 10;
  const cy = 12;
  const cw = w - 20;
  const ch = th - 30;
  mk(b, 'cavity', cx, cy, cw, ch, { style: foot ? 1 : 0 });
  const lid = slider(b, 'lid', cx - 4, cy - 4, cw + 8, ch + 8, 0, -(ch + 4), { style: foot ? 1 : 0 });
  const straw = mk(b, 'cloth', cx + 10, cy + 12, Math.floor(cw * 0.5), Math.floor(ch * 0.55), { style: foot ? 2 : 0 });
  const items: ItemKind[] = [...lootItems(c)];
  const targetRole = c.role === 'target';
  if (targetRole) {
    items.push(...c.chain!.reward);
    lid.locked = true;
    const lock = mk(b, 'lock', cx + Math.floor(cw / 2) - 6, cy + ch - 10, 12, 16, { lockKey: 'brasskey', locked: true, heldBy: lid.id, style: 1 });
    lid.heldBy = lock.id;
    straw.under = undefined;
  }
  const slots = [0.14, 0.4, 0.66, 0.84];
  items.forEach((it, i) => {
    const o = mk(b, 'item', cx + 8 + Math.floor(slots[i % 4]! * (cw - 30)), cy + 14 + (i > 3 ? 18 : Math.floor(c.rng() * 12)), 16, 16, { item: it });
    o.under = targetRole ? [lid.id] : [lid.id, straw.id];
  });
  const clue = clueDoc(c);
  const doc = seedDoc(c);
  if (clue) mk(b, 'doc', cx + 16, cy + 20, 44, 28, { doc: clue, under: [lid.id, straw.id] });
  else if (doc && !targetRole && c.rng() < 0.35) mk(b, 'doc', cx + 16, cy + 24, 44, 28, { doc, under: [lid.id, straw.id] });
  if (c.prop.use && c.state.levels[c.level]!.traps.some((t) => t.prop === c.propIdx && t.armed)) {
    lid.trapWire = true;
    mk(b, 'wire', cx + Math.floor(cw / 2) - 14, cy + ch + 1, 30, 3, { label: String(lid.id) });
  }
}

function buildShelf(b: Bench, c: Ctx): void {
  const { w } = b;
  const th = tableH(b);
  mk(b, 'deco', 6, 10, w - 12, th - 24, { style: 0, label: 'shelf' });
  const n = Math.max(3, Math.min(4, Math.floor((w - 24) / 40)));
  const jars: BObj[] = [];
  for (let i = 0; i < n; i++) {
    const jx = 14 + i * Math.floor((w - 28 - 22) / (n - 1));
    jars.push(mk(b, 'jar', jx, th - 60 + Math.floor(c.rng() * 4), 22, 22, { style: Math.floor(c.rng() * 3) }));
  }
  const bundle = mk(b, 'cloth', 16 + Math.floor(c.rng() * 40), 24, 38, 22, { style: 3 });
  const items = lootItems(c);
  items.forEach((it, i) => {
    const o = mk(b, 'item', 28 + i * 24 + Math.floor(c.rng() * 40), th - 90 + Math.floor(c.rng() * 6), 16, 16, { item: it });
    o.under = [jars[Math.min(jars.length - 1, 1 + i)]!.id];
  });
  if (c.rng() < 0.5) {
    const o = mk(b, 'item', w - 50, 26, 16, 16, { item: c.rng() < 0.5 ? 'battery' : 'bandage' });
    o.under = [bundle.id];
  }
  const clue = clueDoc(c);
  if (clue) mk(b, 'doc', w - 70, th - 88, 44, 28, { doc: clue, under: [jars[jars.length - 1]!.id] });
  if (c.state.levels[c.level]!.traps.some((t) => t.prop === c.propIdx && t.armed)) {
    jars[1]!.trapWire = true;
    const a = jars[0]!;
    mk(b, 'wire', a.x + 18, a.y + 12, jars[1]!.x - a.x - 10, 3, { label: String(jars[1]!.id) });
  }
}

function buildMap(b: Bench, c: Ctx): void {
  const { w } = b;
  const th = tableH(b);
  mk(b, 'deco', 6, 6, w - 12, th - 12, { style: 0, label: 'table' });
  const mapDoc: BenchDoc = { title: 'THE SECTOR BOARD', front: ['PENCIL SKETCH OF THE TUNNELS', 'AND A COUPLE OF RINGS.'], back: ['NO WRITING ON THE BACK.'], map: true };
  const chains = c.state.chains.filter((ch) => ch.type === 'map_panel');
  const mark = chains[0] ? { level: chains[0].target[0], x: c.state.levels[chains[0].target[0]]!.props[chains[0].target[1]]!.x, y: c.state.levels[chains[0].target[0]]!.props[chains[0].target[1]]!.y } : undefined;
  mk(b, 'doc', Math.floor(w / 2) - 52, 12, 104, 66, { doc: { ...mapDoc, mark }, style: 2 });
  const comp = mk(b, 'weight', 16, th - 62, 22, 22, { style: 0 });
  const led = c.prop.use?.doc;
  mk(b, 'doc', w - 70, th - 70, 54, 36, { doc: { title: led?.title ?? 'TALLY SHEET', front: led?.lines ?? ['RICE ........ 14 SACKS', 'SALT ........  3'], back: ['A SMUDGED COUNT. NOTHING ELSE.'] }, style: 0 });
  const o = mk(b, 'item', 24, th - 56, 16, 16, { item: c.prop.use?.loot?.kind ?? (c.rng() < 0.5 ? 'matches' : 'ammo') });
  o.under = [comp.id];
}

function buildKitchen(b: Bench, c: Ctx): void {
  const { w } = b;
  const th = tableH(b);
  mk(b, 'deco', 6, 6, w - 12, th - 12, { style: 0, label: 'ktable' });
  const heal = c.prop.use?.heal ?? 0.08;
  const rag = mk(b, 'cloth', w - 62, 16, 44, 30, { style: 3 });
  for (let i = 0; i < 3; i++) mk(b, 'bowl', 14 + i * Math.floor((w - 80) / 2.4), th - 58 + (i % 2) * 8, 26, 22, { food: i === 1 ? 0 : heal * (i === 0 ? 1 : 0.7), style: i });
  const it = c.prop.use?.loot?.kind ?? 'matches';
  const o = mk(b, 'item', w - 54, 22, 16, 16, { item: it });
  o.under = [rag.id];
  const clue = clueDoc(c);
  if (clue) mk(b, 'doc', 20, 14, 44, 28, { doc: clue });
}

function buildPot(b: Bench, c: Ctx): void {
  const { w } = b;
  const th = tableH(b);
  mk(b, 'deco', 6, 6, w - 12, th - 12, { style: 1, label: 'floor' });
  const cx = Math.floor(w / 2) - 36;
  mk(b, 'cavity', cx, 14, 72, 72, { style: 2 });
  const rice = mk(b, 'bowl', cx + 17, 31, 38, 38, { food: c.prop.use?.heal ?? 0.14, style: 3 });
  const lid = mk(b, 'weight', cx + 6, 20, 60, 60, { style: 1 });
  rice.under = [lid.id];
  const sack = mk(b, 'cloth', 10, th - 52, 38, 30, { style: 3 });
  const o = mk(b, 'item', 18, th - 44, 16, 16, { item: c.prop.use?.loot?.kind ?? 'matches' });
  o.under = [sack.id];
}

function buildBunk(b: Bench, c: Ctx): void {
  const { w } = b;
  const th = tableH(b);
  mk(b, 'deco', 14, 8, w - 28, th - 16, { style: 0, label: 'bunk' });
  const blanket = mk(b, 'cloth', 22, 26, w - 80, th - 54, { style: 4 });
  const pillow = mk(b, 'weight', 20, 12, 44, 24, { style: 2 });
  const items = lootItems(c);
  items.forEach((it, i) => {
    const o = mk(b, 'item', 40 + i * 24, 20, 16, 16, { item: it });
    o.under = [pillow.id];
  });
  const o2 = mk(b, 'item', w - 90, th - 64, 16, 16, { item: c.rng() < 0.5 ? 'bandage' : 'ammo' });
  o2.under = [blanket.id];
  const clue = clueDoc(c);
  if (clue) mk(b, 'doc', w - 110, th - 88, 44, 28, { doc: clue, under: [blanket.id] });
}

function buildStove(b: Bench, c: Ctx): void {
  const { w } = b;
  const th = tableH(b);
  mk(b, 'deco', 8, 8, w - 16, th - 40, { style: 0, label: 'stove' });
  mk(b, 'cavity', 24, 18, w - 48, th - 70, { style: 3 });
  const hot = slider(b, 'plate', 20, 14, w - 40, th - 62, 0, -(th - 56), { style: 0 });
  const ash = slider(b, 'drawer', Math.floor(w / 2) - 28, th - 30, 56, DRAWER_FH, 0, DRAWER_DEPTH, { style: 1 });
  const dust = mk(b, 'cloth', 0, 0, 36, 18, { style: 5 });
  dust.x = dust.hx = ash.x + 8;
  dust.y = dust.hy = ash.y - DRAWER_DEPTH + 6;
  dust.inside = ash.id;
  dust.rx = 8;
  dust.ry = -DRAWER_DEPTH + 6;
  dust.z = Z.drawer + 0.6;
  const it = c.prop.use?.loot?.kind;
  if (it) {
    const o = mk(b, 'item', ash.x + 30, ash.y - 18, 16, 16, { item: it });
    o.inside = ash.id;
    o.rx = 30;
    o.ry = -18;
    o.z = Z.drawer + 0.5;
    o.under = [dust.id];
  }
  void hot;
}

function buildRadio(b: Bench, c: Ctx): void {
  const { w } = b;
  const th = tableH(b);
  mk(b, 'deco', 6, 6, w - 12, th - 12, { style: 0, label: 'radio' });
  const cx = Math.floor(w / 2);
  const dial = mk(b, 'dial', cx - 26, 36, 52, 52, { v: 0.5 });
  void dial;
  const hatch = slider(b, 'plate', w - 66, th - 52, 48, 34, 28, 0, { style: 2 });
  const it = c.prop.use?.loot?.kind ?? 'battery';
  const o = mk(b, 'item', hatch.x + 12, hatch.y + 8, 16, 16, { item: it });
  o.under = [hatch.id];
  const clue = clueDoc(c);
  void clue;
  b.heard = null;
}

function buildStrongbox(b: Bench, c: Ctx): void {
  const { w } = b;
  const th = tableH(b);
  const bx = 14;
  const by = 12;
  const bw = w - 28;
  const bh = th - 26;
  mk(b, 'cavity', bx + 6, by + 6, bw - 12, bh - 44, { style: 4 });
  const lid = slider(b, 'lid', bx, by, bw, bh - 30, 0, -(bh - 24), { style: 2, locked: true });
  const ch = c.chain;
  b.code = ch ? ch.code.slice() : [0, 0, 0];
  const wheelsY = by + bh - 28;
  for (let i = 0; i < 3; i++) mk(b, 'wheel', Math.floor(w / 2) - 36 + i * 26, wheelsY, 22, 26, { v: 0, heldBy: lid.id });
  const rs = ch ? ch.reward : [];
  rs.forEach((it, i) => {
    const o = mk(b, 'item', bx + 16 + i * 24, by + 14 + (i % 2) * 10, 16, 16, { item: it });
    o.under = [lid.id];
  });
}

function buildPanel(b: Bench, c: Ctx): void {
  const { w } = b;
  const th = tableH(b);
  mk(b, 'deco', 6, 6, w - 12, th - 12, { style: 3, label: 'wall' });
  mk(b, 'cavity', 20, 30, w - 40, th - 80, { style: 5 });
  const board = slider(b, 'plate', 14, 24, w - 28, th - 68, w - 40, 0, { style: 3 });
  const rs = c.chain?.reward ?? lootItems(c);
  rs.forEach((it, i) => {
    const o = mk(b, 'item', 34 + i * 26, 46 + (i % 2) * 8, 16, 16, { item: it });
    o.under = [board.id];
  });
}

function buildWell(b: Bench, c: Ctx): void {
  const { w } = b;
  const th = tableH(b);
  mk(b, 'deco', 6, 6, w - 12, th - 12, { style: 4, label: 'ground' });
  const cx = Math.floor(w * 0.42);
  const cy = Math.floor(th * 0.46);
  mk(b, 'cavity', cx - 40, cy - 40, 80, 80, { style: 6 });
  b.depth = 0;
  b.crank = 0;
  b.bucketKey = !!c.chain && c.chain.type === 'well_key' && c.role === 'source';
  b.hasKey = false;
  mk(b, 'bucket', cx - 11, cy - 11, 22, 22, { label: 'bucket' });
  mk(b, 'crank', Math.floor(w * 0.84) - 16, cy - 16, 34, 34, { v: 0 });
}

function build(b: Bench, c: Ctx): void {
  switch (b.kind) {
    case 'desk': return buildDesk(b, c);
    case 'crate': return buildCrate(b, c, false);
    case 'footlocker': return buildCrate(b, c, true);
    case 'shelf': return buildShelf(b, c);
    case 'maptable': return buildMap(b, c);
    case 'kitchen': return buildKitchen(b, c);
    case 'pot': return buildPot(b, c);
    case 'bunk': return buildBunk(b, c);
    case 'stove': return buildStove(b, c);
    case 'radio': return buildRadio(b, c);
    case 'strongbox': return buildStrongbox(b, c);
    case 'panel': return buildPanel(b, c);
    case 'well': return buildWell(b, c);
  }
}

export function viewSize(state: SimState): { w: number; h: number } {
  return { w: Math.max(150, Math.min(300, state.view.w - 8)), h: Math.max(130, Math.min(188, state.view.h - 12)) };
}

export function buildBench(state: SimState, level: number, propIdx: number): Bench {
  const map = state.levels[level]!;
  const prop = map.props[propIdx]!;
  const kind = benchKindOf(prop.kind)!;
  const { w, h } = viewSize(state);
  const chain = prop.use?.chain ? state.chains.find((x) => x.id === prop.use!.chain) : undefined;
  const seed = state.mission?.seed ?? state.runSeed;
  const rng = mulberry32(hashString(`bench-${level}-${propIdx}-${seed}`));
  const b: Bench = {
    kind,
    prop: propIdx,
    level,
    w,
    h,
    objs: [],
    read: null,
    drag: null,
    cut: null,
    cursor: { x: w / 2, y: h / 2 },
    t: 0,
    quiet: {},
    opened: false,
  };
  build(b, { state, prop, propIdx, level, rng, chain, role: prop.use?.role });
  const ti = map.traps.findIndex((t) => t.prop === propIdx && t.armed);
  if (ti >= 0) b.trapIndex = ti;
  return b;
}

// ------------------------------------------------------------------ running

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function propOf(state: SimState, b: Bench): Prop | undefined {
  return state.levels[b.level]?.props[b.prop];
}

export function openBench(state: SimState, level: number, propIdx: number): Bench {
  const prop = state.levels[level]!.props[propIdx]!;
  const use = prop.use!;
  if (!use.bench) use.bench = buildBench(state, level, propIdx);
  const b = use.bench;
  b.opened = true;
  b.read = null;
  b.drag = null;
  b.cut = null;
  b.t = 0;
  b.cursor = { x: b.w / 2, y: b.h / 2 };
  state.bench = b;
  return b;
}

export function closeBench(state: SimState): void {
  if (!state.bench) return;
  state.bench.drag = null;
  state.bench.read = null;
  state.bench = null;
}

/** Items riding in a drawer follow its slide. */
function syncInside(b: Bench): void {
  for (const o of b.objs) {
    if (o.inside === undefined) continue;
    const p = byId(b, o.inside);
    o.x = p.x + (o.rx ?? 0);
    o.y = p.y + (o.ry ?? 0);
    o.hx = o.x;
    o.hy = o.y;
  }
}

function pointIn(o: BObj, x: number, y: number, pad = 0): boolean {
  return x >= o.x - pad && x <= o.x + o.w + pad && y >= o.y - pad && y <= o.y + o.h + pad;
}

function setSlide(o: BObj, t: number): void {
  o.t = clamp(t, 0, 1);
  o.x = o.hx + o.tx * o.t;
  o.y = o.hy + o.ty * o.t;
}

function segHitsRect(ax: number, ay: number, bx: number, by: number, o: BObj, pad: number): boolean {
  const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / 2));
  for (let i = 0; i <= steps; i++) {
    const x = ax + ((bx - ax) * i) / steps;
    const y = ay + ((by - ay) * i) / steps;
    if (pointIn(o, x, y, pad)) return true;
  }
  return false;
}

/** The wire object drawn for a trapped slider rides along with it. */
function wireMoves(b: Bench): void {
  for (const w of b.objs) {
    if (w.type !== 'wire' || w.clipped) continue;
    const host = byId(b, Number(w.label));
    if (host.mode === 'slide') {
      w.x = w.hx + host.tx * host.t;
      w.y = w.hy + host.ty * host.t;
    } else {
      w.x = w.hx + (host.x - host.hx);
      w.y = w.hy + (host.y - host.hy);
    }
  }
}

function setUsed(state: SimState, b: Bench): void {
  const p = propOf(state, b);
  if (p?.use) p.use.used = true;
}

function noiseOnce(b: Bench, key: string, t: number, hooks: BenchHooks, r: number): void {
  if (b.t - (b.quiet[key] ?? -9) < t) return;
  b.quiet[key] = b.t;
  hooks.noise(hooks.at.x, hooks.at.y, r);
}

function trapOf(state: SimState, b: Bench): Trap | undefined {
  return state.levels[b.level]!.traps.find((t) => t.prop === b.prop && t.armed);
}

function setOff(state: SimState, b: Bench, hooks: BenchHooks): void {
  const trap = trapOf(state, b);
  if (!trap) return;
  setUsed(state, b);
  closeBench(state);
  hooks.say('A thread. Too late.', 2);
  hooks.trigger(trap);
}

function refuse(b: Bench, o: BObj, hooks: BenchHooks): void {
  o.rattle = 0.35;
  hooks.push({ type: 'bench', kind: 'rattle' });
  noiseOnce(b, 'rattle', 0.8, hooks, 1.6);
}

function collect(state: SimState, b: Bench, o: BObj, hooks: BenchHooks): boolean {
  const p = state.player;
  if (o.type === 'bowl' && o.food !== undefined) {
    if (o.food <= 0) return false;
    if (p.health >= 0.99) {
      hooks.push({ type: 'bench', kind: 'thunk' });
      return false;
    }
    hooks.heal(o.food);
    o.food = 0;
    o.taken = true;
    hooks.push({ type: 'eat' });
    setUsed(state, b);
    noiseOnce(b, 'eat', 1, hooks, 2);
    return true;
  }
  if (o.type === 'doc' && o.doc?.gives) {
    const g = o.doc.gives;
    if (!give(p, g, 1)) return false;
    if (o.doc.note) state.notes.push(o.doc.note);
    o.taken = true;
    hooks.push({ type: 'bench', kind: 'paper' });
    setUsed(state, b);
    return true;
  }
  if (o.type === 'item' && o.item) {
    const n = o.item === 'ammo' ? AMMO_PER_BOX : 1;
    if (!give(p, o.item, n)) return false;
    o.taken = true;
    state.pickKind = o.item;
    p.pickT = 2;
    hooks.push({ type: 'pickup', item: o.item });
    if (o.item === 'intel') hooks.intel();
    setUsed(state, b);
    return true;
  }
  return false;
}

function slideTo(o: BObj, t: number): void {
  o.tt = t;
}

function openedOne(state: SimState, b: Bench, o: BObj, hooks: BenchHooks): void {
  o.opened = true;
  setUsed(state, b);
  hooks.push({ type: 'bench', kind: o.type === 'lid' ? 'lift' : 'slide' });
  const r = NOISE[o.type] ?? 1.5;
  hooks.noise(hooks.at.x, hooks.at.y, r);
}

function checkCode(state: SimState, b: Bench, hooks: BenchHooks): void {
  const wheels = b.objs.filter((o) => o.type === 'wheel');
  if (!b.code || wheels.length !== 3) return;
  if (!wheels.every((wl, i) => (wl.v ?? 0) === b.code![i])) return;
  const lid = b.objs.find((o) => o.type === 'lid')!;
  if (!lid.locked) return;
  lid.locked = false;
  hooks.push({ type: 'bench', kind: 'unlock' });
  slideTo(lid, 1);
  noiseOnce(b, 'unlock', 1, hooks, 4);
  const p = propOf(state, b);
  const ch = p?.use?.chain ? state.chains.find((c) => c.id === p.use!.chain) : undefined;
  if (ch && !ch.opened) {
    ch.opened = true;
    hooks.chainOpened(ch);
  }
}

function unlock(state: SimState, b: Bench, lock: BObj, hooks: BenchHooks): void {
  lock.locked = false;
  const host = lock.heldBy !== undefined ? byId(b, lock.heldBy) : undefined;
  if (host) host.locked = false;
  lock.v = 1;
  hooks.push({ type: 'bench', kind: 'unlock' });
  noiseOnce(b, 'unlock', 1, hooks, 2.5);
  const p = propOf(state, b);
  const ch = p?.use?.chain ? state.chains.find((c) => c.id === p.use!.chain) : undefined;
  if (ch && !ch.opened && p?.use?.role === 'target') {
    ch.opened = true;
    hooks.chainOpened(ch);
  }
}

function hitTest(b: Bench, x: number, y: number): BObj | null {
  const order = [...b.objs].sort((p, q) => q.z - p.z || q.id - p.id);
  for (const o of order) {
    if (o.hidden || o.taken) continue;
    if (o.type === 'deco' || o.type === 'cavity') continue;
    if ((o.type === 'item' || o.type === 'doc' || o.type === 'bowl') && isCovered(b, o)) continue;
    if (o.type === 'wire') {
      if (!o.clipped && pointIn(o, x, y, 4)) return o;
      continue;
    }
    if (o.type === 'bucket') continue;
    if (o.type === 'lock' && !o.locked) continue;
    if (pointIn(o, x, y, o.type === 'lock' ? 3 : 0)) return o;
  }
  return null;
}

export const inStrip = (b: Bench, y: number): boolean => y >= tableH(b);
export const closeRect = (b: Bench): { x: number; y: number; w: number; h: number } => ({ x: b.w - CLOSE_BTN.w - CLOSE_BTN.pad, y: CLOSE_BTN.pad, w: CLOSE_BTN.w, h: CLOSE_BTN.h });

const WINDOWS = [0.16, 0.5, 0.84];

export function stationAt(v: number): number {
  for (let i = 0; i < WINDOWS.length; i++) if (Math.abs(v - WINDOWS[i]!) < 0.045) return i;
  return -1;
}

function angleOf(o: BObj, x: number, y: number): number {
  return Math.atan2(y - (o.y + o.h / 2), x - (o.x + o.w / 2));
}

function wrap(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function press(state: SimState, b: Bench, x: number, y: number, hooks: BenchHooks): void {
  if (b.read) {
    const px = Math.floor((b.w - READ_PAGE.w) / 2);
    const py = Math.floor((b.h - READ_PAGE.h) / 2) - 4;
    if (x >= px && x <= px + READ_PAGE.w && y >= py && y <= py + READ_PAGE.h) {
      b.read.back = !b.read.back;
      hooks.push({ type: 'bench', kind: 'paper' });
    } else b.read = null;
    return;
  }
  const cr = closeRect(b);
  if (x >= cr.x && x <= cr.x + cr.w && y >= cr.y && y <= cr.y + cr.h) {
    closeBench(state);
    return;
  }
  const o = hitTest(b, x, y);
  b.cut = { x, y };
  if (!o) return;
  if (o.type === 'wire') return;
  if (o.type === 'lock') {
    if (o.locked) {
      if (o.lockKey && count(state.player, o.lockKey) > 0) {
        take(state.player, o.lockKey);
        unlock(state, b, o, hooks);
      } else refuse(b, o, hooks);
    }
    b.cut = null;
    return;
  }
  if (o.type === 'wheel' || o.type === 'dial' || o.type === 'crank') {
    b.drag = { id: o.id, ox: x, oy: y, sx: x, sy: y, moved: 0 };
    b.cut = null;
    return;
  }
  if (o.mode === 'slide') {
    if (o.locked) {
      refuse(b, o, hooks);
      const lk = o.heldBy !== undefined ? byId(b, o.heldBy) : undefined;
      if (lk) lk.rattle = 0.35;
      return;
    }
    b.drag = { id: o.id, ox: x, oy: y, sx: x, sy: y, moved: 0 };
    o.tt = undefined;
    b.cut = null;
    return;
  }
  if (o.mode === 'free') {
    o.inside = undefined;
    b.drag = { id: o.id, ox: x - o.x, oy: y - o.y, sx: x, sy: y, moved: 0 };
    b.cut = null;
  }
}

function move(state: SimState, b: Bench, x: number, y: number, hooks: BenchHooks): void {
  const d = b.drag;
  if (!d) {
    if (b.cut) {
      for (const w of b.objs) {
        if (w.type !== 'wire' || w.clipped) continue;
        if (segHitsRect(b.cut.x, b.cut.y, x, y, w, 3)) {
          w.clipped = true;
          const trap = trapOf(state, b);
          if (trap) {
            trap.armed = false;
            trap.triggered = false;
            state.trapsDisarmed += 1;
          }
          for (const h of b.objs) if (h.trapWire) h.trapWire = false;
          hooks.push({ type: 'bench', kind: 'snip' });
          hooks.push({ type: 'trap_click' });
          if (count(state.player, 'cutters') > 0) hooks.say('Clipped.', 1.8);
          else {
            hooks.say('No cutters. You work it loose by hand, and it rings.', 3);
            hooks.noise(hooks.at.x, hooks.at.y, 5);
          }
        }
      }
      b.cut = { x, y };
    }
    return;
  }
  const o = byId(b, d.id);
  d.moved += Math.hypot(x - d.sx, y - d.sy);
  const dx = x - d.sx;
  const dy = y - d.sy;
  d.sx = x;
  d.sy = y;
  if (o.type === 'wheel') {
    o.t += -dy / 11;
    while (o.t >= 1) {
      o.t -= 1;
      o.v = ((o.v ?? 0) + 1) % 10;
      hooks.push({ type: 'bench', kind: 'wheel' });
      checkCode(state, b, hooks);
    }
    while (o.t <= -1) {
      o.t += 1;
      o.v = ((o.v ?? 0) + 9) % 10;
      hooks.push({ type: 'bench', kind: 'wheel' });
      checkCode(state, b, hooks);
    }
    noiseOnce(b, 'wheel', 1.2, hooks, 1.4);
    return;
  }
  if (o.type === 'dial' || o.type === 'crank') {
    const a1 = angleOf(o, x, y);
    const a0 = angleOf(o, x - dx, y - dy);
    const da = wrap(a1 - a0);
    if (o.type === 'dial') {
      const before = stationAt(o.v ?? 0);
      o.v = clamp((o.v ?? 0.5) + da / 4.7, 0, 1);
      const st = stationAt(o.v);
      hooks.push({ type: 'bench', kind: 'click', v: o.v });
      noiseOnce(b, 'dial', 0.9, hooks, 5);
      if (st >= 0 && st !== before) {
        hooks.push({ type: 'radio_tune', clip: st });
        const ch = propOf(state, b)?.use?.chain ? state.chains.find((c) => c.id === propOf(state, b)!.use!.chain) : undefined;
        if (st === 1 && ch && ch.type === 'radio_combo') {
          b.heard = `...${ch.code.join('...')}...`;
          if (!b.objs.some((q) => q.type === 'doc')) {
            mk(b, 'doc', b.w - 74, tableH(b) - 52, 52, 34, {
              doc: {
                title: 'MY OWN SCRIBBLE',
                front: ['THE VOICE COUNTED DIGITS,', 'AND I WROTE THEM DOWN.'],
                back: [ch.code.join('  '), '', 'THREE WHEELS. LEFT TO RIGHT.'],
                gives: 'note',
                note: { title: 'NUMBERS FROM THE RADIO', lines: ['A VOICE COUNTING, THEN GONE.', `THE WHEELS: ${ch.code.join(' ')}.`, 'A STRONGBOX SOMEWHERE BELOW.'] },
              },
            });
          }
        } else b.heard = null;
        const lines = ['Static, then a voice counting numbers.', 'A thin whine. Somewhere a key taps.', 'Only hiss.'];
        void lines;
      }
      if (st < 0 && before >= 0) b.heard = null;
    } else {
      b.crank = (b.crank ?? 0) + da;
      const before = b.depth ?? 0;
      b.depth = clamp(before + da * 0.055, 0, 1);
      o.v = b.crank;
      if (Math.abs(da) > 0.01) {
        noiseOnce(b, 'crank', 0.7, hooks, 3.4);
        hooks.push({ type: 'bench', kind: 'crank', v: b.depth });
      }
      if (b.depth >= 0.985 && before < 0.985) {
        hooks.push({ type: 'bench', kind: 'splash' });
        if (b.bucketKey && !b.hasKey) b.hasKey = true;
      }
      if (b.depth <= 0.03 && before > 0.03 && b.hasKey && !b.objs.some((q) => q.item === 'brasskey')) {
        const bk = b.objs.find((q) => q.type === 'bucket')!;
        mk(b, 'item', bk.x + 3, bk.y + 3, 16, 16, { item: 'brasskey', z: 8 });
        setUsed(state, b);
        hooks.push({ type: 'bench', kind: 'thunk' });
      }
      if (b.depth <= 0.03 && before > 0.03 && !b.hasKey && b.bucketKey === false && !b.objs.some((q) => q.type === 'bowl')) {
        const bk = b.objs.find((q) => q.type === 'bucket')!;
        mk(b, 'bowl', bk.x + 1, bk.y + 1, 20, 20, { food: 0.04, style: 4, z: 8 });
      }
    }
    return;
  }
  if (o.mode === 'slide') {
    const len = Math.hypot(o.tx, o.ty) || 1;
    const proj = (dx * o.tx + dy * o.ty) / len;
    const wasOpen = o.t > 0.5;
    setSlide(o, o.t + proj / len);
    if (!o.opened && o.t > 0.45) openedOne(state, b, o, hooks);
    if (o.trapWire && o.t > 0.08) setOff(state, b, hooks);
    void wasOpen;
    return;
  }
  if (o.mode === 'free') {
    const nx = clamp(x - d.ox, 2, b.w - o.w - 2);
    const ny = clamp(y - d.oy, 2, b.h - o.h - 2);
    const first = displacement(o) < 2 && !o.opened;
    o.x = nx;
    o.y = ny;
    if (first && displacement(o) >= 4) {
      o.opened = true;
      if (o.type !== 'item' && o.type !== 'doc') {
        setUsed(state, b);
        hooks.push({ type: 'bench', kind: 'slide' });
        noiseOnce(b, 'free', 0.6, hooks, NOISE[o.type] ?? 1.2);
        if (o.trapWire) setOff(state, b, hooks);
      }
    }
  }
}

function release(state: SimState, b: Bench, y: number, hooks: BenchHooks): void {
  b.cut = null;
  const d = b.drag;
  if (!d) return;
  b.drag = null;
  const o = byId(b, d.id);
  if (o.type === 'wheel' || o.type === 'dial' || o.type === 'crank') return;
  if (o.mode === 'slide') {
    o.tt = o.t < 0.12 ? 0 : o.t > 0.88 ? 1 : undefined;
    return;
  }
  if (o.type === 'doc' && d.moved < 4) {
    if (!isCovered(b, o)) b.read = { id: o.id, back: false };
    hooks.push({ type: 'bench', kind: 'paper' });
    return;
  }
  if (inStrip(b, y) && (isLoot(o) || o.type === 'bowl')) {
    if (!collect(state, b, o, hooks)) {
      o.x = o.hx;
      o.y = Math.min(o.hy, tableH(b) - o.h - 2);
      refuse(b, o, hooks);
    }
    return;
  }
  hooks.push({ type: 'bench', kind: 'drop' });
  if (o.y + o.h > tableH(b) && !inStrip(b, y)) o.y = tableH(b) - o.h;
}

/** One tick with the top-down view open. The world runs around it. */
export function stepBench(state: SimState, input: import('./types').InputFrame, dt: number, hooks: BenchHooks): void {
  const b = state.bench;
  if (!b) return;
  b.t += dt;
  const ptr = input.pointer;
  if (input.cancelPressed || input.interactPressed) {
    if (b.read) b.read = null;
    else {
      closeBench(state);
      hooks.push({ type: 'bench_close' });
      return;
    }
  }
  if (ptr) {
    b.cursor = { x: ptr.x, y: ptr.y };
    if (ptr.pressed) press(state, b, ptr.x, ptr.y, hooks);
    if (state.bench === b) move(state, b, ptr.x, ptr.y, hooks);
    if (state.bench === b && ptr.released) release(state, b, ptr.y, hooks);
  }
  if (state.bench !== b) return;
  for (const o of b.objs) {
    if (o.rattle) o.rattle = Math.max(0, o.rattle - dt);
    if (o.mode === 'slide' && o.tt !== undefined && b.drag?.id !== o.id) {
      const nt = o.t + (o.tt - o.t) * Math.min(1, dt * 12);
      setSlide(o, Math.abs(nt - o.tt) < 0.01 ? o.tt : nt);
      if (!o.opened && o.t > 0.45) openedOne(state, b, o, hooks);
      if (o.trapWire && o.t > 0.08) {
        setOff(state, b, hooks);
        return;
      }
      if (o.t === o.tt) o.tt = undefined;
    }
  }
  syncInside(b);
  wireMoves(b);
  const ch = propOf(state, b)?.use?.chain ? state.chains.find((c) => c.id === propOf(state, b)!.use!.chain) : undefined;
  if (ch && !ch.opened && ch.type !== 'well_key' && propOf(state, b)?.use?.role === 'target') {
    const lid = b.objs.find((o) => (o.type === 'lid' || o.type === 'plate') && o.t > 0.45);
    if (lid && b.kind !== 'strongbox') {
      ch.opened = true;
      hooks.chainOpened(ch);
    }
  }
}

/** Drag-from-strip is not used; keys and notes are tapped onto their lock. Exposed for tests. */
export function benchReadDoc(b: Bench): BenchDoc | null {
  if (!b.read) return null;
  return byId(b, b.read.id).doc ?? null;
}

export function wiresFor(b: Bench): BObj[] {
  return b.objs.filter((o) => o.type === 'wire' && !o.clipped);
}
