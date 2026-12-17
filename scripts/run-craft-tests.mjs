// Audit: every item that can be found can be made, and every recipe is buildable from things that exist.
import { pathToFileURL } from 'node:url';

const load = (p) => import(pathToFileURL(`/tmp/tunnel-rats-test/${p}.mjs`).href);
const sim = await load('game/sim');
const items = await load('game/items');
const craftMod = await load('game/craft');
const missions = await load('game/missions');
const furniture = await load('game/furniture');
const book = await load('render/bookView');
const { RECIPES } = craftMod;
const { ITEM_DEFS } = items;

let pass = 0;
let fail = 0;
const check = (name, ok, info) => {
  if (ok) {
    pass++;
    console.log('PASS', name);
  } else {
    fail++;
    console.log('FAIL', name, info !== undefined ? JSON.stringify(info) : '');
  }
};

// Mission papers are the objective, and a paper scrap is a clue, not gear: they stay find-only.
const EXEMPT = new Set(['intel', 'tags', 'codebook', 'camera', 'mapcase', 'ledger', 'note']);
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const found = new Map();
const note = (k, n = 1) => found.set(k, (found.get(k) ?? 0) + n);
for (const id of missions.MISSION_IDS) {
  for (const seed of SEEDS) {
    const g = sim.createSim(true);
    sim.startMission(g, { mission: id, seed });
    for (const m of g.levels) {
      for (const it of m.items) note(it.kind);
      for (const p of m.props) if (p.use?.loot) note(p.use.loot.kind, p.use.loot.n ?? 1);
    }
    for (const c of g.chains) for (const k of c.reward) note(k);
  }
}
for (const table of Object.values(furniture.LOOT)) for (const [k] of table) if (k) note(k, 0);

// Found at a desk or in a locked bench box rather than lying on the map (covered by the desk and bench tests).
for (const k of ['manual', 'brasskey']) note(k);
// Made only: the brace and the disarm kit are never found.
const CRAFT_ONLY = new Set(['brace', 'kit']);
const kinds = Object.keys(ITEM_DEFS);
const findable = kinds.filter((k) => (found.get(k) ?? -1) >= 0);
check('audit: there are findable item types', findable.length > 30, findable.length);
for (const k of kinds.filter((k) => !EXEMPT.has(k) && !CRAFT_ONLY.has(k))) check(`findable: ${k} turns up in the game`, found.has(k));

const yielded = new Map();
for (const r of RECIPES) if (r.yields) yielded.set(r.yields, (yielded.get(r.yields) ?? 0) + 1);
for (const k of findable.filter((k) => !EXEMPT.has(k))) check(`craftable: ${k} has a recipe`, (yielded.get(k) ?? 0) >= 1);
check('craftable: every non-exempt item type has a recipe', kinds.filter((k) => !EXEMPT.has(k)).every((k) => yielded.has(k)));
check('exempt: only mission papers and paper scraps', [...EXEMPT].every((k) => ITEM_DEFS[k].mission || k === 'note'));

// Every ingredient must be something the pack can hold, findable, and itself craftable or raw and findable.
// 'bulb' and 'lamp' are fitted on pickup and never carried, so no recipe may ask for them.
const carried = (k) => !EXEMPT.has(k) && k !== 'bulb' && k !== 'lamp';
for (const r of RECIPES) {
  for (const [k, n] of r.needs) {
    check(`parts: ${r.id} needs ${k}, which is carried, findable or made`, carried(k) && (found.has(k) || yielded.has(k)) && n >= 1 && n <= ITEM_DEFS[k].max, [k, n]);
  }
}

// No dead ends: start from what lies about, expand by recipes whose parts are all reachable.
const reach = new Set(findable.filter((k) => (found.get(k) ?? 0) > 0 && carried(k)));
for (let grew = true; grew; ) {
  grew = false;
  for (const r of RECIPES) {
    if (r.yields && !reach.has(r.yields) && r.needs.every(([k]) => reach.has(k))) {
      reach.add(r.yields);
      grew = true;
    }
  }
}
for (const r of RECIPES) check(`chain: ${r.id} can be made starting from what lies about`, r.needs.every(([k]) => reach.has(k)));
check('chain: no recipe asks for what it makes', RECIPES.every((r) => !r.needs.some(([k]) => k === r.yields)));

// Making beats nothing: the hard parts are scarcer than what they build, and costly to make.
const tot = (k) => found.get(k) ?? 0;
check('scarcity: scrap is the commonest metal', tot('scrap') > tot('casing') && tot('scrap') > tot('blade') && tot('scrap') > tot('powder'));
check('scarcity: blades are scarcer than shovels-to-be (haft)', tot('blade') < tot('haft'));
check('scarcity: powder, casing and blade are rare', ['powder', 'casing', 'blade'].every((k) => tot(k) > 0 && tot(k) < tot('rope')));
check('scarcity: glass is scarcer than wire', tot('glass') < tot('wire'));
const cost = (id, seen = new Set()) => {
  const r = RECIPES.find((x) => x.id === id);
  let c = 0;
  for (const [k, n] of r.needs) {
    const sub = RECIPES.find((x) => x.yields === k && !seen.has(x.id) && x.needs.length && ['casing', 'blade', 'haft', 'rope', 'battery', 'powder', 'charcoal'].includes(k));
    c += sub ? n * cost(sub.id, new Set([...seen, id])) : n;
  }
  return c;
};
check('depth: a flashlight needs casing, battery, glass and wire', ['casing', 'battery', 'glass', 'wire'].every((k) => RECIPES.find((r) => r.id === 'flashlight').needs.some(([n]) => n === k)));
check('depth: a shovel needs blade, haft and binding', ['blade', 'haft', 'rope'].every((k) => RECIPES.find((r) => r.id === 'shovel').needs.some(([n]) => n === k)));
check('depth: a shovel costs far more than a bandage', cost('shovel') >= 3 * cost('bandage'), [cost('shovel'), cost('bandage')]);
check('depth: a flashlight costs more than a bulb', cost('flashlight') > cost('bulb'));

// A real build, end to end: scrap, wire, glass and cloth into a shovel and a flashlight.
{
  const g = sim.createSim(true);
  sim.startMission(g, { mission: 'rescue_pow', seed: 2 });
  g.mode = 'playing';
  const p = g.player;
  Object.assign(p.inv, { scrap: 8, wire: 4, glass: 2, cloth: 4, stick: 6, rope: 2, charcoal: 1 });
  p.lightLevel = 1;
  const make = (id) => {
    const r = RECIPES.find((x) => x.id === id);
    if (craftMod.blocked(g, r)) return craftMod.blocked(g, r);
    for (const [k, n] of r.needs) if (!items.take(p, k, n)) return 'MISSING';
    r.make(g);
    return null;
  };
  const steps = ['blade', 'haft', 'shovel'];
  const out = steps.map(make);
  check('build: scrap, stick, cloth and rope make a shovel', out.every((x) => x === null) && items.count(p, 'shovel') === 1, out);
  p.inv.battery = 1;
  const out2 = ['casing', 'flashlight'].map(make);
  check('build: casing, battery, glass and wire make a flashlight (+2 light)', out2.every((x) => x === null) && p.lightLevel === 3, [out2, p.lightLevel]);
  p.inv.medkit = 1;
  p.health = 0.1;
  items.useItem(g, 'medkit', { push() {}, say() {} });
  check('build: a medkit heals most of it', p.health >= 0.89 && items.count(p, 'medkit') === 0, p.health);
}

// The book shows them all.
check('book: lists every recipe', book.bookRecipeIds().length === RECIPES.length && RECIPES.every((r, i) => book.bookRecipeIds()[i] === r.id));
check('book: the page count fits the long list', sim.bookPages() >= Math.ceil(RECIPES.length / sim.BOOK_PER_PAGE));
check('recipes: ids and names are unique and fit the list', new Set(RECIPES.map((r) => r.id)).size === RECIPES.length && RECIPES.every((r) => r.name.length <= 15));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
