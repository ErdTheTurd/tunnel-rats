// Tests for the general's tutorial (prompt, skip, content per switch) and the field manual.
import { pathToFileURL } from 'node:url';

const load = (p) => import(pathToFileURL(`/tmp/tunnel-rats-test/${p}.mjs`).href);
const sim = await load('game/sim');
const tut = await load('game/tutorial');
const items = await load('game/items');
const craftMod = await load('game/craft');
const missions = await load('game/missions');
const font = await load('render/font');
const book = await load('render/bookView');
const bench = await load('game/bench');
const { createSim, startRun, startCoopRun, startMission, stepSim, drainEvents } = sim;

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
const input = (over = {}) => ({
  forward: 0, strafe: 0, turn: 0, lookDelta: 0, flashlightPressed: false, firePressed: false,
  interactPressed: false, startPressed: false, mutePressed: false, ...over,
});
const tick = (g, n = 1, over = {}) => {
  for (let i = 0; i < n; i++) stepSim(g, input(over));
};

// ---- the prompt
{
  const g = createSim(true, true);
  g.options = { layout: 'normal', enemies: true };
  startRun(g, 5);
  check('prompt: Play lands on the tutorial prompt, not the briefing', g.mode === 'tutorial' && g.tut?.phase === 'ask', [g.mode, g.tut?.phase]);
  check('prompt: the mission is already drawn behind it', g.mission !== null);
  tick(g, 5);
  check('prompt: nothing happens by itself', g.mode === 'tutorial' && g.tut.phase === 'ask');
  tick(g, 30, { startPressed: true, skipPressed: true });
  check('prompt: a stray key or click does not answer it', g.mode === 'tutorial' && g.tut.phase === 'ask');
  tick(g, 30, { menuPick: tut.TUT_NO });
  check('prompt: No (Skip) goes straight to the briefing', g.mode === 'briefing' && g.tut === null, g.mode);
  check('prompt: the answer is remembered for the visit', g.tutAnswer === 'no');
  g.mode = 'title';
  startRun(g, 6);
  check('prompt: a second run this visit does not ask again', g.mode === 'briefing');
  const fresh = createSim(true, true);
  startRun(fresh, 5);
  check('prompt: a fresh visit asks again', fresh.mode === 'tutorial');
  const plain = createSim(true);
  startRun(plain, 5);
  check('prompt: the plain sim used by other tests skips it', plain.mode === 'briefing');
}

// ---- Yes plays the drill, then the briefing
{
  const g = createSim(true, true);
  startRun(g, 7);
  tick(g, 30, { interactPressed: true });
  check('yes: Enter on Yes starts the drill', g.tut?.phase === 'pages' && g.tutAnswer === 'yes', g.tut?.phase);
  const n = g.tut.pages.length;
  tick(g, 3);
  const first = g.tut.page;
  tick(g, 1, { menuNav: 1 });
  check('yes: next moves one page', g.tut.page === first + 1);
  tick(g, 1, { menuNav: -1 });
  check('yes: back goes back', g.tut.page === first);
  for (let i = 0; i < n + 2 && g.mode === 'tutorial'; i++) tick(g, 1, { menuNav: 1 });
  check('yes: after the last page it goes to the briefing as normal', g.mode === 'briefing' && g.tut === null, g.mode);
  check('yes: the briefing is announced to the audio', drainEvents(g).some((e) => e.type === 'scene'));
}
{
  const g = createSim(true, true);
  startRun(g, 8);
  tick(g, 30, { menuPick: tut.TUT_YES });
  tick(g, 5);
  tick(g, 1, { menuNav: 1 });
  tick(g, 1, { cancelPressed: true });
  check('skip: Esc anywhere in the drill goes to the briefing', g.mode === 'briefing');
  const h = createSim(true, true);
  startRun(h, 8);
  tick(h, 30, { menuPick: tut.TUT_YES });
  tick(h, 1, { menuPick: tut.TUT_SKIP });
  check('skip: the skip button does the same', h.mode === 'briefing');
  const q = createSim(true, true);
  startRun(q, 8);
  tick(q, 30, { cancelPressed: true });
  check('skip: Esc on the prompt means No', q.mode === 'briefing' && q.tutAnswer === 'no');
}

// ---- content follows the switches
const texts = (o, coop) => tut.tutorialPages(o, coop, 'RECOVER POW');
const ids = (o, coop) => texts(o, coop).map((p) => p.id);
const body = (o, coop) => texts(o, coop).map((p) => p.text).join(' ').toUpperCase();
const combos = [];
for (const enemies of [true, false]) for (const layout of ['normal', 'twisted']) combos.push({ enemies, layout });
{
  const seen = new Set();
  for (const o of combos) {
    const tag = `${o.layout}/${o.enemies ? 'enemies' : 'no enemies'}`;
    const set = ids(o, false);
    const txt = body(o, false);
    check(`content ${tag}: combat pages only with enemies on`, o.enemies === (['listen', 'fight', 'spider'].every((i) => set.includes(i))) && o.enemies !== set.includes('none'), set);
    check(`content ${tag}: enemies off says no hostiles, only traps`, o.enemies ? !/NO HOSTILES/.test(txt) : /NO HOSTILES/.test(txt) && /TRAPS/.test(txt) && !/PISTOL|KNIFE|SHOVES|STRIKES|TAKEDOWN|HUNTERS HEAR/.test(txt), txt.slice(0, 200));
    check(`content ${tag}: the tunnels warning only in non-Euclid`, (o.layout === 'twisted') === set.includes('loop') && (o.layout === 'twisted') === /DO NOT ADD UP/.test(txt));
    for (const must of ['crawl', 'light', 'desk', 'pack', 'book', 'dig', 'shaft', 'water', 'brush', 'map', 'pit', 'goal']) {
      if (!set.includes(must)) check(`content ${tag}: always covers ${must}`, false, set);
    }
    check(`content ${tag}: always covers the basics`, ['crawl', 'light', 'desk', 'pack', 'book', 'dig', 'shaft', 'water', 'brush', 'map', 'pit', 'goal'].every((i) => set.includes(i)));
    check(`content ${tag}: solo has no teammate page`, !set.includes('team'));
    seen.add(JSON.stringify(set));
  }
  check('content: all four switch combinations read differently', seen.size === 4, seen.size);
  const co = ids({ enemies: true, layout: 'normal' }, true);
  check('content: co-op adds the revive and teammates page', co.includes('team') && /REVIVE/.test(body({ enemies: true, layout: 'normal' }, true)));
  const all = combos.flatMap((o) => [false, true].flatMap((c) => texts(o, c)));
  check('content: every line is short, plain and drawable in the game font', all.every((p) => p.text.length <= 190 && [...p.text].every((ch) => font.hasGlyph(ch) || ch === ' ') && [...p.head].every((ch) => font.hasGlyph(ch) || ch === ' ')), all.filter((p) => ![...p.text].every((ch) => font.hasGlyph(ch) || ch === ' ')).map((p) => p.id));
  check('content: the manual is mentioned', /MANUAL/.test(body(combos[0], false)) && /RECIPE/.test(body(combos[0], false)));
  check('content: the objective is named', /RECOVER POW/.test(body(combos[0], false)));
}
{
  const g = createSim(true, true);
  g.options = { layout: 'twisted', enemies: false };
  startRun(g, 9);
  const set = g.tut.pages.map((p) => p.id);
  check('content: the run uses the selected switches', set.includes('loop') && set.includes('none') && !set.includes('fight'), set);
  const c = createSim(true, true);
  startCoopRun(c, 'rescue_pow', 12, { layout: 'twisted', enemies: true });
  check('co-op: the room options decide the drill, and each player is asked', c.mode === 'tutorial' && c.tut.pages.some((p) => p.id === 'team') && c.tut.pages.some((p) => p.id === 'loop'));
  const h = createSim(true, true);
  startCoopRun(h, 'rescue_pow', 12, { layout: 'twisted', enemies: true });
  tick(c, 30, { menuPick: tut.TUT_NO });
  check('co-op: one player skipping does not move the other', c.mode === 'briefing' && h.mode === 'tutorial');
  check('co-op: the room is untouched by the drill (same seed and mission)', c.runSeed === h.runSeed && c.mission.id === h.mission.id);
}

// ---- the field manual
{
  let desks = 0;
  let withManual = 0;
  let inBench = 0;
  for (const id of missions.MISSION_IDS) {
    for (const seed of [1, 2, 3]) {
      const g = createSim(true);
      startMission(g, { mission: id, seed });
      g.view = { w: 320, h: 200 };
      for (const m of g.levels) {
        m.props.forEach((pr, idx) => {
          if (pr.kind !== 'desk') return;
          desks++;
          if (pr.use?.manual) withManual++;
          const b = bench.buildBench(g, m.level, idx);
          if (b.objs.some((o) => o.type === 'item' && o.item === 'manual')) inBench++;
        });
      }
    }
  }
  check('manual: there are desks to test', desks > 20, desks);
  check('manual: every desk holds a field manual', desks === withManual && desks === inBench, { desks, withManual, inBench });
}
{
  const ids = book.bookRecipeIds();
  const want = craftMod.RECIPES.map((r) => r.id);
  check('book: lists every recipe in the crafting table, once, in order', JSON.stringify(ids) === JSON.stringify(want), [ids, want]);
  check('book: each entry shows its parts and its result', craftMod.RECIPES.every((r) => book.bookResult(r) && (r.needs.length === 0 ? book.bookParts(r).length > 0 : book.bookParts(r).length === r.needs.length)));
  check('book: parts match the crafting table exactly', craftMod.RECIPES.filter((r) => r.needs.length).every((r) => book.bookParts(r).every((p, i) => p.kind === r.needs[i][0] && p.n === r.needs[i][1])));
  check('book: the page count covers them all', sim.bookPages() * sim.BOOK_PER_PAGE >= want.length + sim.BOOK_PER_PAGE);

  const g = createSim(true);
  startMission(g, { mission: 'rescue_pow', seed: 2 });
  drainEvents(g);
  tick(g, 2, { bookPressed: true });
  check('book: B without one says so and opens nothing', !g.bookOpen && /MANUAL/.test(g.message ?? ''), g.message);
  items.grantItem(g, 'manual', 1, 901, { push: () => {}, say: () => {} });
  check('book: picked up once, it lives in the pack', items.count(g.player, 'manual') === 1 && items.packList(g.player).some((e) => e.kind === 'manual'));
  items.grantItem(g, 'manual', 1, 902, { push: () => {}, say: () => {} });
  check('book: a second copy is not carried', items.count(g.player, 'manual') === 1);
  tick(g, 1, { bookPressed: true });
  check('book: B opens it', g.bookOpen === true && g.bookPage === 0);
  const px = g.player.x;
  tick(g, 20, { forward: 1 });
  check('book: the world holds still while it is open', g.player.x === px);
  tick(g, 1, { menuNav: 1 });
  check('book: A D turn the page', g.bookPage === 1);
  for (let i = 0; i < sim.bookSpreads() + 2; i++) tick(g, 1, { menuNav: 1 });
  check('book: it stops at the last page', g.bookPage === sim.bookSpreads() - 1);
  tick(g, 1, { menuPick: sim.BOOK_PREV });
  check('book: the prev button goes back', g.bookPage === sim.bookSpreads() - 2);
  tick(g, 1, { bookPressed: true });
  check('book: B closes it', g.bookOpen === false);
  g.invOpen = true;
  g.invSel = items.packList(g.player).findIndex((e) => e.kind === 'manual');
  tick(g, 1, { interactPressed: true });
  check('book: READ in the pack opens it', g.bookOpen === true && g.invOpen === false);
  tick(g, 1, { cancelPressed: true });
  check('book: Esc closes it', g.bookOpen === false);
  const ctx = new Proxy({}, { get: (_t, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}), set: () => true });
  let ok = true;
  const rects = [];
  try {
    for (let p = 0; p < sim.bookSpreads(); p++) {
      g.bookPage = p;
      book.drawBookSheet(ctx, 320, 200, g, rects, false);
      book.drawBookSheet(ctx, 200, 340, g, rects, true);
    }
  } catch (e) {
    ok = false;
    console.log(e);
  }
  check('book: every spread draws at desktop and phone sizes', ok && rects.length > 0);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
