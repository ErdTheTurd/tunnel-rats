// Node unit tests for pure sim + save (no DOM).
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);

// Minimal localStorage polyfill for save tests.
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

const {
  loadSave,
  saveSave,
  normalizeSave,
  recordRunResult,
  SAVE_KEY_PROBE,
} = {
  loadSave: saveMod.loadSave,
  saveSave: saveMod.saveSave,
  normalizeSave: saveMod.normalizeSave,
  recordRunResult: saveMod.recordRunResult,
};

const { createSim, startMission, stepSim, drainEvents, castRay } = simMod;
const { SAVE_KEY, SAVE_BACKUP_KEY } = await import(
  pathToFileURL('/tmp/tunnel-rats-test/save.mjs').href
).then(async () => {
  // Re-import constants via save bundle side — read keys from constants by probing writes.
  return { SAVE_KEY: 'tunnel_rats_save_v1', SAVE_BACKUP_KEY: 'tunnel_rats_save_v1_bak' };
});

void SAVE_KEY_PROBE;
void require;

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

// Trap notice path: teleport near armed trap with light + facing
const trap = sim.map.traps[0];
check('map has tripwire', !!trap && trap.armed, trap);
if (trap) {
  sim.player.x = trap.x;
  sim.player.y = trap.y + 1.0;
  sim.player.angle = -Math.PI / 2; // look north toward trap
  sim.player.flashlightOn = true;
  stepSim(sim, emptyInput());
  check('tripwire can be noticed', trap.noticed === true, trap);

  // Disarm
  stepSim(sim, emptyInput({ interactPressed: true }));
  check('tripwire disarmed with E', trap.armed === false && sim.trapsDisarmed === 1, {
    armed: trap.armed,
    n: sim.trapsDisarmed,
  });
}

// Listen cue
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

// Exit
const esc = createSim(true);
startMission(esc);
// Find exit cell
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

// Branch exists: more than one open direction from junction-ish area
const branchSim = createSim(true);
startMission(branchSim);
let floorCount = 0;
for (const c of branchSim.map.cells) if (c !== 'wall') floorCount++;
check('map has branching floor space', floorCount > 40, floorCount);

// --- font glyphs ---
const { glyphOf } = fontMod;
const n = glyphOf('N');
const m = glyphOf('M');
check('N glyph exists', Array.isArray(n) && n.length === 5, n);
check('N differs from M', JSON.stringify(n) !== JSON.stringify(m), { n, m });
check('N has diagonal pattern', n[1] === 0b110 && n[2] === 0b101 && n[3] === 0b011 && n[0] === 0b101 && n[4] === 0b101, n);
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
check('W differs from M', JSON.stringify(glyphOf('W')) !== JSON.stringify(m), glyphOf('W'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
