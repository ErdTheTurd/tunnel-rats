// Node unit tests for pure sim + save + font (no DOM).
import { pathToFileURL } from 'node:url';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => {
    mem.set(k, String(v));
  },
  removeItem: (k) => {
    mem.delete(k);
  },
};

const saveMod = await import(pathToFileURL('/tmp/tunnel-rats-test/game/save.mjs').href);
const simMod = await import(pathToFileURL('/tmp/tunnel-rats-test/game/sim.mjs').href);
const fontMod = await import(pathToFileURL('/tmp/tunnel-rats-test/render/font.mjs').href);

const { loadSave, saveSave, normalizeSave, recordRunResult } = {
  loadSave: saveMod.loadSave,
  saveSave: saveMod.saveSave,
  normalizeSave: saveMod.normalizeSave,
  recordRunResult: saveMod.recordRunResult,
};

const { createSim, startMission, stepSim, drainEvents, castRay } = simMod;
const { SAVE_KEY, SAVE_BACKUP_KEY } = {
  SAVE_KEY: 'tunnel_rats_save_v1',
  SAVE_BACKUP_KEY: 'tunnel_rats_save_v1_bak',
};

let pass = 0;
let fail = 0;
const check = (name, cond, info) => {
  if (cond) {
    pass++;
    console.log('PASS', name);
  } else {
    fail++;
    console.log('FAIL', name, info !== undefined ? JSON.stringify(info) : '');
  }
};

function reset() {
  mem.clear();
}

function emptyInput(over = {}) {
  return {
    forward: 0,
    strafe: 0,
    turn: 0,
    lookDelta: 0,
    flashlightPressed: false,
    firePressed: false,
    interactPressed: false,
    startPressed: false,
    mutePressed: false,
    ...over,
  };
}

// --- save ---
reset();
let s = loadSave();
check('fresh save defaults, no write', s.runs === 0 && !mem.has(SAVE_KEY), [...mem.keys()]);

reset();
mem.set(SAVE_KEY, JSON.stringify({ v: 1, muted: false, completedOnce: true, bestDisarmed: 2, listenCuesHeard: 1, runs: 3 }));
s = loadSave();
check('v1 loads completedOnce', s.completedOnce === true && s.bestDisarmed === 2, s);
check('backup mirrored on load', JSON.parse(mem.get(SAVE_BACKUP_KEY)).runs === 3, mem.get(SAVE_BACKUP_KEY));

reset();
mem.set(SAVE_KEY, JSON.stringify({ v: 9, completedOnce: true, runs: 10, futureFlag: true, bestDisarmed: 1, listenCuesHeard: 0, muted: false }));
s = loadSave();
check('future schema keeps runs', s.runs === 10, s);
check('future unknown key kept', s.futureFlag === true, s);
s = saveSave({ ...s, runs: 11 });
check('write does not wipe future key or downgrade v', JSON.parse(mem.get(SAVE_KEY)).futureFlag === true && JSON.parse(mem.get(SAVE_KEY)).v === 9, mem.get(SAVE_KEY));

reset();
mem.set(SAVE_KEY, JSON.stringify({ completedOnce: true, runs: '5', bestDisarmed: 1 }));
s = loadSave();
check('missing version + numeric string kept', s.runs === 5 && s.completedOnce === true, s);

reset();
mem.set(SAVE_KEY, JSON.stringify({ v: 1, runs: 4, bestDisarmed: 1, listenCuesHeard: 0, muted: false, completedOnce: false }));
loadSave();
mem.delete(SAVE_KEY);
s = loadSave();
check('primary missing recovers backup', s.runs === 4 && mem.has(SAVE_KEY), s);

reset();
mem.set(SAVE_KEY, '{"v":1,"runs":');
mem.set(SAVE_BACKUP_KEY, JSON.stringify({ v: 1, runs: 8, bestDisarmed: 0, listenCuesHeard: 0, muted: false, completedOnce: false }));
s = loadSave();
check('corrupt primary recovers backup', s.runs === 8, s);

reset();
mem.set(SAVE_KEY, 'garbage');
s = loadSave();
check('unreadable primary not overwritten by load', s.runs === 0 && mem.get(SAVE_KEY) === 'garbage', mem.get(SAVE_KEY));

reset();
s = loadSave();
s = recordRunResult(s, { escaped: true, disarmed: 1, listenHeard: 1 });
check('recordRunResult persists escape', loadSave().completedOnce === true && loadSave().runs === 1, loadSave());

check('normalizeSave merges unknown', normalizeSave({ v: 2, foo: 'bar' }).foo === 'bar', normalizeSave({ v: 2, foo: 'bar' }));

// --- sim ---
const sim = createSim(true);
check('starts on title', sim.mode === 'title', sim.mode);
stepSim(sim, emptyInput({ startPressed: true }));
check('startMission via start press', sim.mode === 'playing', sim.mode);
check('spawn inside map', sim.player.x > 1 && sim.player.y > 1, sim.player);

const x0 = sim.player.x;
for (let i = 0; i < 60; i++) stepSim(sim, emptyInput({ forward: 1 }));
check('forward crawl moves player', Math.hypot(sim.player.x - x0, sim.player.y - sim.map.spawnY) > 0.2 || Math.abs(sim.player.y - sim.map.spawnY) > 0.2, {
  x0,
  x: sim.player.x,
  y: sim.player.y,
});

const events = drainEvents(sim);
check('crawl events queued', events.some((e) => e.type === 'crawl'), events.map((e) => e.type));

const lightBefore = sim.player.flashlightOn;
stepSim(sim, emptyInput({ flashlightPressed: true }));
check('flashlight toggles', sim.player.flashlightOn !== lightBefore, sim.player.flashlightOn);

const trap = sim.map.traps[0];
check('map has tripwire', !!trap && trap.armed, trap);
if (trap) {
  sim.player.x = trap.x;
  sim.player.y = trap.y + 1.0;
  sim.player.angle = -Math.PI / 2;
  sim.player.flashlightOn = true;
  stepSim(sim, emptyInput());
  check('tripwire can be noticed', trap.noticed === true, trap);

  stepSim(sim, emptyInput({ interactPressed: true }));
  check('tripwire disarmed with E', trap.armed === false && sim.trapsDisarmed === 1, {
    armed: trap.armed,
    n: sim.trapsDisarmed,
  });
}

const fresh = createSim(true);
startMission(fresh);
const lp = fresh.map.listenPoints[0];
check('map has listen point', !!lp, lp);
if (lp) {
  fresh.player.x = lp.x;
  fresh.player.y = lp.y;
  stepSim(fresh, emptyInput());
  const ev = drainEvents(fresh);
  check('listen cue fires once', lp.fired && ev.some((e) => e.type === 'listen_cue'), ev.map((e) => e.type));
}

const esc = createSim(true);
startMission(esc);
let ex = 1;
let ey = 1;
for (let y = 0; y < esc.map.height; y++) {
  for (let x = 0; x < esc.map.width; x++) {
    if (esc.map.cells[y * esc.map.width + x] === 'exit') {
      ex = x + 0.5;
      ey = y + 0.5;
    }
  }
}
esc.player.x = ex;
esc.player.y = ey;
stepSim(esc, emptyInput());
check('standing on exit escapes', esc.mode === 'escaped' && esc.escaped, esc.mode);

const hit = castRay(esc, esc.player.angle, 8);
check('castRay returns finite dist', Number.isFinite(hit.dist) && hit.dist > 0, hit);

const branchSim = createSim(true);
startMission(branchSim);
let floorCount = 0;
for (const c of branchSim.map.cells) if (c !== 'wall') floorCount++;
check('map has branching floor space', floorCount > 40, floorCount);

// --- look / pitch / crawl ---
const lk = createSim(true);
startMission(lk);
const a0 = lk.player.angle;
stepSim(lk, emptyInput({ lookDelta: 0.1, pitchDelta: 0.1 }));
check('lookDelta is yaw radians', Math.abs(lk.player.angle - a0 - 0.1) < 1e-6, lk.player.angle - a0);
check('pitchDelta applies', Math.abs(lk.player.pitch - 0.1) < 1e-6, lk.player.pitch);
stepSim(lk, emptyInput({ pitchDelta: 5 }));
check('pitch clamped up', lk.player.pitch <= 0.3 + 1e-9 && lk.player.pitch > 0.2, lk.player.pitch);
stepSim(lk, emptyInput({ pitchDelta: -50 }));
check('pitch clamped down', lk.player.pitch >= -0.3 - 1e-9 && lk.player.pitch < -0.2, lk.player.pitch);
stepSim(lk, emptyInput({ turn: 1 }));
check('keyboard turn still works', Math.abs(lk.player.angle - (a0 + 0.1 + 1.35 / 60)) < 1e-6, lk.player.angle);

const cr = createSim(true);
startMission(cr);
const ph0 = cr.player.crawlPhase;
for (let i = 0; i < 60; i++) stepSim(cr, emptyInput({ forward: 1 }));
check('crawl phase advances while moving', cr.player.crawlPhase > ph0 + 1, cr.player.crawlPhase);
const dMoved = Math.hypot(cr.player.x - cr.map.spawnX, cr.player.y - cr.map.spawnY);
check('crawl is slow (under 0.9 u/s)', dMoved < 0.9 && dMoved > 0.4, dMoved);
const ph1 = cr.player.crawlPhase;
for (let i = 0; i < 30; i++) stepSim(cr, emptyInput());
check('crawl phase holds still when idle', cr.player.crawlPhase === ph1);

// --- map shape ---
const mp = createSim(true).map;
const solid = (x, y) => x < 0 || y < 0 || x >= mp.width || y >= mp.height || mp.cells[y * mp.width + x] === 'wall';
// A corridor cell is open with clay on both sides across its run axis; chambers do not count.
let maxRun = 0;
for (let y = 0; y < mp.height; y++) {
  let run = 0;
  for (let x = 0; x < mp.width; x++) {
    run = !solid(x, y) && solid(x, y - 1) && solid(x, y + 1) ? run + 1 : 0;
    maxRun = Math.max(maxRun, run);
  }
}
for (let x = 0; x < mp.width; x++) {
  let run = 0;
  for (let y = 0; y < mp.height; y++) {
    run = !solid(x, y) && solid(x - 1, y) && solid(x + 1, y) ? run + 1 : 0;
    maxRun = Math.max(maxRun, run);
  }
}
check('no long straight corridors (max 1-wide run <= 5)', maxRun <= 5, maxRun);

const seenCells = new Set();
const queue = [[Math.floor(mp.spawnX), Math.floor(mp.spawnY)]];
let reachExit = false;
while (queue.length) {
  const [cx, cy] = queue.pop();
  const k = cx + ',' + cy;
  if (seenCells.has(k) || solid(cx, cy)) continue;
  seenCells.add(k);
  if (mp.cells[cy * mp.width + cx] === 'exit') reachExit = true;
  queue.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
}
check('exit reachable from spawn', reachExit, seenCells.size);

let minCeil = 9;
let maxCeil = 0;
let minFloor = 9;
let maxFloor = -9;
for (let i = 0; i < mp.cells.length; i++) {
  if (mp.cells[i] === 'wall') continue;
  minCeil = Math.min(minCeil, mp.ceilZ[i]);
  maxCeil = Math.max(maxCeil, mp.ceilZ[i]);
  minFloor = Math.min(minFloor, mp.floorZ[i]);
  maxFloor = Math.max(maxFloor, mp.floorZ[i]);
}
check('ceiling varies and stays low in tunnels', maxCeil - minCeil > 0.3 && minCeil > 0.35, { minCeil, maxCeil });
check('floor has drops', maxFloor - minFloor > 0.15, { minFloor, maxFloor });
check('eye fits under every ceiling', minCeil > 0.25 + 0.15, minCeil);
check('props placed (crate + canteen)', mp.props.some((p) => p.kind === 'crate') && mp.props.some((p) => p.kind === 'canteen'), mp.props);

// --- tripwire anchored to wall stakes ---
const tw = mp.traps[0];
const solidAt = (x, y) => solid(Math.floor(x), Math.floor(y));
const e0 = tw.axis === 'x' ? [tw.x0 - 0.1, tw.y0] : [tw.x0, tw.y0 - 0.1];
const e1 = tw.axis === 'x' ? [tw.x1 + 0.1, tw.y1] : [tw.x1, tw.y1 + 0.1];
check('tripwire ends sit just inside solid wall cells', solidAt(...e0) && solidAt(...e1), { e0, e1 });
check('tripwire mid is open floor', !solidAt(tw.x, tw.y), tw);

// --- crate blocks movement ---
const cs = createSim(true);
startMission(cs);
const crate = cs.map.props.find((p) => p.kind === 'crate');
cs.player.x = crate.x - 0.8;
cs.player.y = crate.y;
cs.player.angle = 0;
for (let i = 0; i < 240; i++) stepSim(cs, emptyInput({ forward: 1 }));
check('crate is solid', Math.hypot(cs.player.x - crate.x, cs.player.y - crate.y) >= crate.solidR + 0.17, { x: cs.player.x, y: cs.player.y });

// --- font ---
const { glyphOf, glyphAscii, hasGlyph, textWidth, drawText, wrapText, GLYPH_W, GLYPH_H, GLYPH_ADVANCE } = fontMod;
check('font is 5x7 with 6px advance', GLYPH_W === 5 && GLYPH_H === 7 && GLYPH_ADVANCE === 6, [GLYPH_W, GLYPH_H, GLYPH_ADVANCE]);
const n = glyphOf('N');
const m = glyphOf('M');
const w = glyphOf('W');
const x = glyphOf('X');
check('N glyph is 7 rows', Array.isArray(n) && n.length === 7, n);
check(
  'N is stems plus thin diagonal',
  glyphAscii('N') === ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'].join('\n'),
  glyphAscii('N'),
);
check('M W X N all distinct', new Set([m, w, x, n].map((g) => JSON.stringify(g))).size === 4);

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const seen = new Map();
let dup = null;
for (const ch of alphabet) {
  const key = JSON.stringify(glyphOf(ch));
  if (seen.has(key)) {
    dup = `${seen.get(key)}/${ch}`;
    break;
  }
  seen.set(key, ch);
}
check('all letters+digits have unique glyphs', dup === null, dup);

const punct = ".,:;!?'\"-_+=/%()<>*";
check('punctuation present', [...punct].every((c) => hasGlyph(c)), [...punct].filter((c) => !hasGlyph(c)));
check('space glyph blank', glyphOf(' ').every((r) => r === 0));

// every glyph: 7 rows, only 5 bits used, no row wider than the cell
let badShape = null;
for (const ch of alphabet + punct + ' ') {
  const g = glyphOf(ch);
  if (g.length !== 7 || g.some((r) => r < 0 || r > 0b11111)) badShape = ch;
}
check('all glyphs are 5 bits wide x 7 rows', badShape === null, badShape);

// caps use the full height and sit on the baseline; letters touch row 0 and row 6
const capsOk = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].every((ch) => {
  const g = glyphOf(ch);
  return g[0] !== 0 && g[6] !== 0;
});
check('capital letters span cap height (rows 0..6)', capsOk);

// consistent stroke width: no 2x2 solid blocks (1px strokes) in any letter or digit
let fat = null;
for (const ch of alphabet) {
  const g = glyphOf(ch);
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 4; c++) {
      const bit = (row, col) => (g[row] >> (4 - col)) & 1;
      if (bit(r, c) && bit(r, c + 1) && bit(r + 1, c) && bit(r + 1, c + 1)) fat = `${ch}@${r},${c}`;
    }
  }
}
check('strokes are 1px (no 2x2 blobs)', fat === null, fat);

// left/right ink balance for symmetric letters
const mirrorOk = [...'AHIMOTUVWXY'].every((ch) => {
  const g = glyphOf(ch);
  return g.every((row) => {
    let rev = 0;
    for (let i = 0; i < 5; i++) if (row & (1 << i)) rev |= 1 << (4 - i);
    return rev === row;
  });
});
check('symmetric letters are symmetric', mirrorOk);

check('textWidth is even-spaced', textWidth('ABC', 1) === 17 && textWidth('ABC', 2) === 34 && textWidth('', 1) === 0, textWidth('ABC', 1));
const calls = [];
drawText({ fillStyle: '', fillRect: (...a) => calls.push(a) }, 'I', 3, 4, '#fff', 2);
check('drawText scales pixels and rounds origin', calls.length > 0 && calls.every((c) => c[2] === 2 && c[3] === 2 && c[0] >= 3 && c[1] >= 4), calls.slice(0, 2));
check('wrapText respects width', wrapText('SLOW AND DELIBERATE CRAWL', 12).every((l) => l.length <= 12), wrapText('SLOW AND DELIBERATE CRAWL', 12));

// every string the sim can show is renderable
const msgs = [...new Set((await import('node:fs')).readFileSync(new URL('../src/game/sim.ts', import.meta.url), 'utf8').match(/message = '([^']+)'/g) ?? [])];
const missing = [];
for (const raw of msgs) for (const ch of raw.slice(11, -1)) if (!hasGlyph(ch)) missing.push(ch);
check('all sim messages use supported glyphs', missing.length === 0, missing);

console.log('\nN glyph:\n' + glyphAscii('N'));
console.log('M glyph:\n' + glyphAscii('M'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
