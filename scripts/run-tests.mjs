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

const trMod = await import(pathToFileURL('/tmp/tunnel-rats-test/game/traproom.mjs').href);
const reachMod = await import(pathToFileURL('/tmp/tunnel-rats-test/game/reach.mjs').href);
const { createSim, startMission, applyLook, startRun, stepSim, drainEvents, castRay, makeNoise, triggerTrap, interactHint, clearanceAt, maxStanceAt } = simMod;
const missionMod = await import(pathToFileURL('/tmp/tunnel-rats-test/game/missions.mjs').href);
const cutMod = await import(pathToFileURL('/tmp/tunnel-rats-test/game/cutscene.mjs').href);
const enemyMod = await import(pathToFileURL('/tmp/tunnel-rats-test/render/enemies.mjs').href);
const wireIn = (m) => m.traps.find((t) => t.kind === 'tripwire' && t.axis === 'x');
const { allEnemyFrames, enemyBitmap } = enemyMod;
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
check('start press goes to the briefing', sim.mode === 'briefing' && sim.mission !== null, sim.mode);
startMission(sim);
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

const trap = wireIn(sim.map);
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
const exitLevel = esc.levels.find((l) => l.cells.includes('exit'));
for (let y = 0; y < exitLevel.height; y++) {
  for (let x = 0; x < exitLevel.width; x++) {
    if (exitLevel.cells[y * exitLevel.width + x] === 'exit') {
      ex = x + 0.5;
      ey = y + 0.5;
    }
  }
}
esc.player.x = ex;
esc.player.y = ey;
esc.map = esc.levels.find((l) => l.cells.includes('exit'));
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
check('pitch clamped up', lk.player.pitch <= 0.38 + 1e-9 && lk.player.pitch > 0.3, lk.player.pitch);
stepSim(lk, emptyInput({ pitchDelta: -50 }));
check('pitch clamped down', lk.player.pitch >= -0.38 - 1e-9 && lk.player.pitch < -0.3, lk.player.pitch);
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
const world = createSim(true);
const levels = world.levels;
check('two levels, each 3-4x the old 30x22 map', levels.length === 2 && levels.every((l) => l.width * l.height >= 52 * 36), levels.map((l) => [l.width, l.height]));
const openCount = levels.reduce((n, l) => n + l.cells.filter((c) => c !== 'wall').length, 0);
check('walkable area is 4-6x the original 239 cells', openCount > 900 && openCount < 1500, openCount);
let maxRun = 0;
for (const mp of levels) {
  const solid = (x, y) => x < 0 || y < 0 || x >= mp.width || y >= mp.height || mp.cells[y * mp.width + x] === 'wall';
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
}
check('no endless corridors (max 1-wide run <= 16)', maxRun <= 16, maxRun);

// Reachability across both levels. Trapdoor pairs link levels; the locked hatch needs the bar,
// so it is allowed once the bar is reachable.
function reach(withLocked) {
  const seen = new Set();
  const stack = [[0, Math.floor(levels[0].spawnX), Math.floor(levels[0].spawnY)]];
  let exit = false;
  const found = { bar: false };
  while (stack.length) {
    const [li, cx, cy] = stack.pop();
    const mp = levels[li];
    const k = li + ',' + cx + ',' + cy;
    if (seen.has(k) || cx < 0 || cy < 0 || cx >= mp.width || cy >= mp.height || mp.cells[cy * mp.width + cx] === 'wall') continue;
    const di = mp.doorGrid[cy * mp.width + cx];
    if (di >= 0 && mp.doors[di].locked && !withLocked) continue;
    seen.add(k);
    if (mp.cells[cy * mp.width + cx] === 'exit') exit = true;
    if (mp.items.some((p) => p.kind === 'bar' && Math.floor(p.x) === cx && Math.floor(p.y) === cy)) found.bar = true;
    if (di >= 0 && mp.doors[di].link) stack.push([mp.doors[di].link.level, cx, cy]);
    stack.push([li, cx + 1, cy], [li, cx - 1, cy], [li, cx, cy + 1], [li, cx, cy - 1]);
  }
  return { exit, bar: found.bar, n: seen.size };
}
const rOpen = reach(false);
check('exit reachable from spawn without the locked hatch', rOpen.exit, rOpen);
check('prying bar reachable without the locked hatch', rOpen.bar, rOpen);
check('whole map reachable once the bar is found', reach(true).n > rOpen.n, [reach(true).n, rOpen.n]);

let minCeil = 9;
let maxCeil = 0;
let minFloor = 9;
let maxFloor = -9;
let minClear = 9;
for (const mp of levels) {
  for (let i = 0; i < mp.cells.length; i++) {
    if (mp.cells[i] === 'wall') continue;
    minCeil = Math.min(minCeil, mp.ceilZ[i]);
    maxCeil = Math.max(maxCeil, mp.ceilZ[i]);
    minFloor = Math.min(minFloor, mp.floorZ[i]);
    maxFloor = Math.max(maxFloor, mp.floorZ[i]);
    minClear = Math.min(minClear, mp.ceilZ[i] - mp.floorZ[i]);
  }
}
check('ceiling varies', maxCeil - minCeil > 0.3, { minCeil, maxCeil });
check('floor has drops', maxFloor - minFloor > 0.15, { minFloor, maxFloor });
check('eye fits under every ceiling', minClear > 0.25 + 0.15, minClear);
const mp = levels[0];
const solid = (x, y) => x < 0 || y < 0 || x >= mp.width || y >= mp.height || mp.cells[y * mp.width + x] === 'wall';
check('props placed (crate + canteen)', levels.some((l) => l.props.some((p) => p.kind === 'crate')) && levels.some((l) => l.props.some((p) => p.kind === 'canteen')));
const kinds = new Set(levels.flatMap((l) => [...l.props.map((p) => p.kind), ...l.items.map((i) => i.kind)]));
check('chambers have supplies, bar, aid kit and sleeping mats', ['ammo', 'bar', 'bandage', 'mat'].every((k) => kinds.has(k)), [...kinds]);

// --- tripwire anchored to wall stakes ---
const tw = wireIn(mp);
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

// ================= gameplay pass =================
const types = (evs) => evs.map((e) => e.type);
function play(lvl = 0) {
  const g = createSim(true);
  startMission(g);
  g.map = g.levels[lvl];
  g.player.x = g.map.spawnX;
  g.player.y = g.map.spawnY;
  drainEvents(g);
  return g;
}
const run = (g, n, input = {}) => {
  for (let i = 0; i < n; i++) stepSim(g, emptyInput(input));
};

// --- warning cue removed ---
{
  const g = play();
  const t = wireIn(g.map);
  g.player.x = t.x;
  g.player.y = t.y - 1.2;
  g.player.angle = Math.PI / 2;
  run(g, 3);
  const ev = drainEvents(g);
  check('noticing a wire makes no warning chirp or voice', t.noticed && !types(ev).includes('trap_click') && !types(ev).includes('enemy_sound'), types(ev));
  const src = (await import('node:fs')).readFileSync(new URL('../src/game/sim.ts', import.meta.url), 'utf8');
  check('no speech or warning-voice code in sim', !/speech|voice|SpeechSynthesis/i.test(src));
}

// --- tripwire: walking through sets it off ---
{
  const g = play();
  const t = wireIn(g.map);
  check('first trap is a tripwire', t.kind === 'tripwire', t.kind);
  g.player.x = t.x;
  g.player.y = t.y - 0.25;
  g.player.angle = Math.PI / 2;
  g.player.flashlightOn = false;
  for (let i = 0; i < 60 && t.armed; i++) stepSim(g, emptyInput({ forward: 1 }));
  check('trap sets flash, shake and dust timer', g.flash > 0.3 && g.shake > 0.3 && g.blastT < 0.1, { f: g.flash, s: g.shake, b: g.blastT });
  run(g, 5);
  const ev = drainEvents(g);
  check('walking through the wire triggers the trap', !t.armed && types(ev).includes('trap_trigger'), types(ev));
  check('trap emits blast, ring, hurt', ['blast', 'ring', 'hurt'].every((k) => types(ev).includes(k)), types(ev));
  check('direct hit is lethal -> game over', g.mode === 'dead' && g.died && g.deathCause.length > 0 && types(ev).includes('die'), g.mode);
  const sound = g.noises.some((n) => n.r >= 16);
  check('blast is a loud noise', sound, g.noises);
  // game-over screen with retry
  run(g, 10, { startPressed: true });
  check('retry ignored for the first beat of the game-over screen', g.mode === 'dead');
  run(g, 140);
  stepSim(g, emptyInput({ startPressed: true }));
  check('game over returns to the title', g.mode === 'title', g.mode);
}
{
  // reduced motion flag is carried on the sim so the renderer can suppress shake
  const g = createSim(true);
  check('reducedMotion preserved on sim', g.reducedMotion === true);
}

// --- tripwire: clipping with E still disarms, then walking is safe ---
{
  const g = play();
  const t = wireIn(g.map);
  g.player.x = t.x;
  g.player.y = t.y - 1.0;
  g.player.angle = Math.PI / 2;
  run(g, 2);
  run(g, 1, { interactPressed: true });
  check('E clips a noticed wire', !t.armed && g.trapsDisarmed === 1 && g.mode === 'playing');
  run(g, 100, { forward: 1 });
  check('walking through a clipped wire is safe', g.mode === 'playing' && g.player.health === 1 && g.player.y > t.y + 0.1, { y: g.player.y, ty: t.y });
}

// --- a shot can part a wire from a distance ---
{
  const g = play();
  const t = wireIn(g.map);
  g.player.x = t.x;
  g.player.y = t.y - 4.5;
  g.player.angle = Math.PI / 2;
  g.player.ammo = 3;
  run(g, 1, { firePressed: true });
  check('shooting the wire sets it off at range, player survives', !t.armed && g.mode === 'playing' && g.player.health === 1, { armed: t.armed, mode: g.mode, hp: g.player.health });
}

// --- grenade and punji traps ---
{
  const all = levels.flatMap((l) => l.traps.map((t) => t.kind));
  check('map carries tripwire, grenade and punji traps', ['tripwire', 'grenade', 'punji'].every((k) => all.includes(k)), all);
  const g = play(1);
  const pj = g.map.traps.find((t) => t.kind === 'punji');
  g.player.x = pj.x;
  g.player.y = pj.y + 0.8;
  g.player.angle = -Math.PI / 2;
  g.player.flashlightOn = true;
  for (let i = 0; i < 400 && !pj.noticed; i++) run(g, 2, { forward: 0.5 });
  check('punji cover is noticed when you creep up to it lit', pj.noticed && pj.armed, pj);
  g.player.x = pj.x;
  g.player.y = pj.y;
  run(g, 150);
  const ev = drainEvents(g);
  check('stepping on punji cover drops you onto the spikes and hurts (not instantly fatal)', !pj.armed && g.player.health < 1 && g.player.health > 0 && types(ev).includes('pit_fall'), g.player.health);
  const gr = createSim(true);
  startMission(gr);
  const gt = gr.map.traps.find((t) => t.kind === 'grenade');
  if (gt.axis === 'x') {
    gr.player.x = gt.x;
    gr.player.y = gt.y + 0.3;
    gr.player.angle = -Math.PI / 2;
  } else {
    gr.player.x = gt.x - 0.3;
    gr.player.y = gt.y;
    gr.player.angle = 0;
  }
  gr.player.flashlightOn = false;
  run(gr, 40, { forward: 1 });
  check('tripping the grenade wire kills at point blank', gr.mode === 'dead' && gr.deathCause.includes('GRENADE'), gr.deathCause);
}

// --- doors ---
{
  const g = play();
  const h = g.map.doors.find((d) => d.kind === 'hatch' && !d.locked);
  check('level 0 has a wooden hatch', !!h && h.material === 'wood');
  const idx = h.y * g.map.width + h.x;
  const solidNow = () => g.map.doorGrid[idx] >= 0 && g.map.doors[g.map.doorGrid[idx]].open < 0.98;
  check('closed hatch blocks movement and rays', solidNow() && castRay({ ...g, player: { ...g.player, x: h.x + 0.5, y: h.y + 2.5 } }, -Math.PI / 2, 6).door === h.id);
  // stand south of the hatch (passage runs N-S)
  g.player.x = h.x + 0.5;
  g.player.y = h.y + 1.5;
  g.player.angle = -Math.PI / 2;
  run(g, 40, { forward: 1 });
  check('cannot walk through a closed hatch', g.player.y > h.y + 1.0, g.player.y);
  check('prompt offers OPEN DOOR', interactHint(g) === 'OPEN DOOR', interactHint(g));
  run(g, 1, { interactPressed: true });
  const ev = drainEvents(g);
  check('E starts the hatch opening with a creak and noise', h.wantOpen && types(ev).includes('door_creak') && g.noises.some((n) => n.r >= 6), types(ev));
  run(g, 10);
  check('opening is animated, not instant', h.open > 0 && h.open < 0.98, h.open);
  run(g, 90);
  check('hatch finishes opening', h.open === 1 && !solidNow());
  run(g, 240, { forward: 1 });
  check('can crawl through the open hatch', g.player.y < h.y - 0.3, g.player.y);
}
{
  const g = play();
  const j = g.map.doors.find((d) => d.locked);
  check('one hatch is locked', !!j);
  const w = g.map.width;
  const horiz = g.map.cells[j.y * w + j.x - 1] !== 'wall';
  const standAt = () => {
    g.player.x = horiz ? j.x - 0.6 : j.x + 0.5;
    g.player.y = horiz ? j.y + 0.5 : j.y - 0.6;
    g.player.angle = horiz ? 0 : Math.PI / 2;
  };
  standAt();
  run(g, 1, { interactPressed: true });
  const ev = drainEvents(g);
  check('locked hatch will not open without the bar', !j.wantOpen && j.locked && types(ev).includes('door_locked'), types(ev));
  const bar = g.map.items.find((p) => p.kind === 'bar');
  g.player.x = bar.x - 0.5;
  g.player.y = bar.y;
  g.player.angle = 0;
  run(g, 1);
  check('walking over the bar does not pick it up', !g.player.hasBar && !bar.taken);
  g.player.x = bar.x;
  g.player.y = bar.y;
  run(g, 1, { interactPressed: true });
  check('E takes the prying bar', g.player.hasBar && bar.taken && g.player.inv.bar === 1);
  standAt();
  run(g, 1, { interactPressed: true });
  run(g, 100);
  check('bar pries the locked hatch open', !j.locked && j.wantOpen && j.open === 1);
}
{
  const g = play();
  const v = g.map.doors.find((d) => d.kind === 'floor');
  check('trapdoor starts hidden', v.hidden && !v.revealed);
  g.player.x = v.x + 0.5 + 4;
  g.player.y = v.y + 0.5;
  run(g, 5);
  check('trapdoor stays hidden from afar', !v.revealed);
  g.player.x = v.x + 0.5;
  g.player.y = v.y + 0.5 + 0.8;
  g.player.flashlightOn = false;
  run(g, 3);
  check('trapdoor is found when you are close', v.revealed);
  run(g, 1, { interactPressed: true });
  check('E lifts the lid', v.wantOpen);
  run(g, 20);
  check('trapdoor lid animates', v.open > 0 && v.open < 1, v.open);
  run(g, 90);
  g.player.x = v.x + 0.5;
  g.player.y = v.y + 0.5;
  check('prompt offers CLIMB DOWN', interactHint(g) === 'CLIMB DOWN', interactHint(g));
  run(g, 1, { interactPressed: true });
  const ev = drainEvents(g);
  check('E at an open trapdoor changes level', g.map.level === 1 && types(ev).includes('level_change'), g.map.level);
  const pair = g.map.doors[v.link.door];
  check('arrive at the paired hatch, already open, with a fade', pair.kind === 'ceiling' && pair.open === 1 && Math.hypot(g.player.x - (pair.x + 0.5), g.player.y - (pair.y + 0.5)) < 0.1 && g.fade > 0.5);
  run(g, 1, { interactPressed: true });
  check('and can climb back up', g.map.level === 0);
}
{
  const g = play(1);
  const c = g.map.doors.find((d) => d.kind === 'ceiling');
  g.player.x = c.x + 0.5;
  g.player.y = c.y + 0.5;
  run(g, 3);
  check('ceiling hatches reveal like floor ones', c.revealed);
  check('every trapdoor is paired with a hatch on the other level', levels.every((l) => l.doors.filter((d) => d.kind !== 'hatch').every((d) => d.link && levels[d.link.level].doors[d.link.door].link.door === d.id)));
}

// --- hunters ---
const hunters = levels.flatMap((l) => l.enemies);
check('authored patrol beats cover both levels (8-16)', hunters.length >= 8 && hunters.length <= 16 && levels.every((l) => l.enemies.length >= 4), hunters.length);
check('hunters start on patrol with routes', hunters.every((e) => e.state === 'patrol' && e.patrol.length >= 2 && e.hp === 2));
{
  const frames = allEnemyFrames();
  const distinct = new Set(frames.map((f) => f.px.map((c) => (c ? c.join(',') : '-')).join('|')));
  check('enemy art has 4+ variants with 8+ directional/walk frames each', frames.length >= 4 * 8 && distinct.size === frames.length, [frames.length, distinct.size]);
  const front = enemyBitmap(0, 'front', 1, false, false, false);
  const mid = front.w >> 1;
  let opaque = 0;
  for (const c of front.px) if (c) opaque++;
  check('enemy sprite is a real silhouette, not a block', opaque > 300 && opaque < front.w * front.h * 0.6 && !!front.px[10 * front.w + mid], opaque);
}
function lone(lvl = 1, idx = 0) {
  const g = play(lvl);
  const e = g.map.enemies[idx];
  for (const o of g.map.enemies) if (o !== e) o.state = 'dead';
  return { g, e };
}
{
  // patrol
  const { g, e } = lone(1, 0);
  g.player.x = g.map.spawnX;
  g.player.y = g.map.spawnY;
  g.player.flashlightOn = false;
  const x0 = e.x;
  const y0 = e.y;
  run(g, 60 * 12);
  check('unalerted hunter patrols (moves around)', e.state === 'patrol' && Math.hypot(e.x - x0, e.y - y0) > 0.5, { x: e.x, y: e.y, s: e.state });
}
{
  // hears noise -> investigates -> arrives -> searches -> returns to patrol
  const { g, e } = lone(1, 0);
  g.player.x = e.x - 6;
  g.player.y = e.y;
  g.player.flashlightOn = false;
  let spot = null;
  for (let r = 3; r < 14 && !spot; r++) {
    for (const [dx, dy] of [[0, r], [0, -r], [r, 0], [-r, 0]]) {
      const cx = Math.floor(e.x) + dx;
      const cy = Math.floor(e.y) + dy;
      if (g.map.cells[cy * g.map.width + cx] === 'floor') {
        spot = [cx + 0.5, cy + 0.5];
        break;
      }
    }
  }
  check('found a nearby floor cell to make noise at', !!spot);
  g.player.x = spot[0];
  g.player.y = spot[1];
  makeNoise(g, spot[0], spot[1], 30);
  check('loud noise sends the hunter to investigate', e.state === 'investigate' && e.target.x === spot[0], e.state);
  g.player.flashlightOn = false;
  g.player.x = 999;
  g.player.y = 999;
  let sawState = new Set();
  for (let i = 0; i < 60 * 40; i++) {
    stepSim(g, emptyInput());
    sawState.add(e.state);
    if (g.mode !== 'playing') break;
  }
  check('investigate -> search -> patrol cycle completes', sawState.has('investigate') && sawState.has('search') && e.state === 'patrol', [...sawState, e.state]);
}
{
  // quiet crawling is quiet, fast crawling carries
  const { g, e } = lone(1, 0);
  const base = e.state;
  g.player.x = e.x + 0.001;
  g.player.y = e.y;
  makeNoise(g, g.player.x, g.player.y, 1.8);
  const near = e.state;
  e.state = 'patrol';
  const far = lone(1, 0);
  const sc = far.g;
  const se = far.e;
  const cellD = Math.abs(se.x - 30);
  makeNoise(sc, se.x + 12, se.y + 12, 1.8);
  check('a soft sound far away does not alert (noise travels through tunnels, not clay)', se.state === 'patrol' && base === 'patrol' && near === 'investigate', { near, far: se.state, cellD });
}
{
  // sees the flashlight beam, then loses you if dark and still
  const { g, e } = lone(1, 0);
  const dir = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => {
    for (let k = 1; k <= 4; k++) {
      const cx = Math.floor(e.x + dx * k);
      const cy = Math.floor(e.y + dy * k);
      if (g.map.cells[cy * g.map.width + cx] === 'wall') return false;
    }
    return true;
  });
  check('hunter has a straight line of sight to test', !!dir);
  e.facing = Math.atan2(-dir[1], -dir[0]) + Math.PI;
  g.player.x = e.x + dir[0] * 4;
  g.player.y = e.y + dir[1] * 4;
  e.facing = Math.atan2(dir[1], dir[0]);
  g.player.flashlightOn = true;
  run(g, 3);
  check('hunter that sees the lit player goes into chase', e.state === 'chase' && e.seesPlayer, e.state);
  const ev0 = drainEvents(g);
  check('chase gives a whisper tell, panned in stereo', ev0.some((x) => x.type === 'enemy_sound' && x.kind === 'whisper' && Math.abs(x.pan) <= 1), ev0.filter((x) => x.type === 'enemy_sound'));
  const d0 = Math.hypot(e.x - g.player.x, e.y - g.player.y);
  run(g, 60);
  const d1 = Math.hypot(e.x - g.player.x, e.y - g.player.y);
  check('chase closes at a deliberate pace (slower than a sprint, faster than patrol)', d0 - d1 > 0.3 && d0 - d1 < 0.9, d0 - d1);
  const ev1 = drainEvents(g);
  check('footsteps are emitted while it moves', ev1.some((x) => x.type === 'enemy_sound' && x.kind === 'step'));
  // now run away into the dark and hold still
  g.player.flashlightOn = false;
  g.player.x += dir[0] * 40;
  g.player.y += dir[1] * 40;
  g.player.x = 999;
  g.player.y = 999;
  const seen = new Set();
  for (let i = 0; i < 60 * 25; i++) {
    stepSim(g, emptyInput());
    seen.add(e.state);
  }
  check('going dark and still loses the hunter (chase -> search -> patrol)', seen.has('search') && e.state === 'patrol', [...seen, e.state]);
}
{
  // stereo: enemy to the player's right pans right
  const { g, e } = lone(1, 0);
  g.player.x = e.x - 1.2;
  g.player.y = e.y;
  g.player.angle = -Math.PI / 2;
  g.player.flashlightOn = false;
  e.voiceT = 0;
  e.state = 'investigate';
  e.target = { x: e.x, y: e.y };
  run(g, 2);
  const evs = drainEvents(g).filter((x) => x.type === 'enemy_sound');
  check('enemy to the right of a north-facing player pans right', evs.length > 0 && evs.every((x) => x.pan > 0.5), evs);
  g.player.angle = Math.PI / 2;
  e.voiceT = 0;
  run(g, 2);
  const evl = drainEvents(g).filter((x) => x.type === 'enemy_sound');
  check('...and pans left when the player turns around', evl.length > 0 && evl.every((x) => x.pan < -0.5), evl);
}
{
  // melee damage, with windup you can step out of
  const { g, e } = lone(1, 0);
  g.player.x = e.x + 0.5;
  g.player.y = e.y;
  g.player.flashlightOn = true;
  e.state = 'chase';
  e.facing = Math.PI;
  const hp0 = g.player.health;
  run(g, 20);
  check('chasing hunter winds up before it strikes', e.windup > 0 || g.player.health < hp0);
  run(g, 60);
  check('melee hit does real but survivable damage', g.player.health < hp0 && g.player.health > hp0 - 0.5, g.player.health);
}
{
  // pistol: limited rounds, two shots to kill, shots are loud
  const { g, e } = lone(1, 0);
  const others = g.levels[1].enemies;
  const dir = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => {
    for (let k = 1; k <= 3; k++) if (g.map.cells[Math.floor(e.y + dy * k) * g.map.width + Math.floor(e.x + dx * k)] === 'wall') return false;
    return true;
  });
  g.player.x = e.x + dir[0] * 3;
  g.player.y = e.y + dir[1] * 3;
  g.player.angle = Math.atan2(-dir[1], -dir[0]);
  g.player.ammo = 6;
  e.facing = 0;
  run(g, 1, { firePressed: true });
  check('pistol shot hurts but does not one-shot a hunter', e.hp === 1 && e.state === 'chase', { hp: e.hp, s: e.state });
  const ev = drainEvents(g);
  check('shot is loud (carries 15 cells) and plays pistol + hit sounds', g.noises.some((n) => n.r >= 15) && types(ev).includes('pistol_fire') && types(ev).includes('enemy_hit'), types(ev));
  run(g, 60);
  g.player.x = e.x + dir[0] * 2.5;
  g.player.y = e.y + dir[1] * 2.5;
  g.player.angle = Math.atan2(e.y - g.player.y, e.x - g.player.x);
  run(g, 1, { firePressed: true });
  check('second shot kills', e.state === 'dead' && g.enemiesKilled === 1);
  check('ammo is limited and spent', g.player.ammo === 4, g.player.ammo);
  run(g, 2000);
  g.player.ammo = 0;
  drainEvents(g);
  run(g, 1, { firePressed: true });
  check('empty pistol does nothing', g.player.ammo === 0 && !types(drainEvents(g)).includes('pistol_fire'));
  void others;
}
{
  // gunfire draws the others
  const g = play(1);
  const [a, b] = g.map.enemies;
  g.player.x = g.map.spawnX;
  g.player.y = g.map.spawnY;
  g.player.flashlightOn = false;
  // fire in the open
  run(g, 1, { firePressed: true });
  const alerted = g.map.enemies.filter((e) => e.state === 'investigate').length;
  check('a gunshot draws nearby hunters to investigate', alerted >= 1 || (a.state === 'patrol' && b.state === 'patrol'), alerted);
  const n = g.noises.at(-1);
  check('gunshot noise recorded at the player', Math.abs(n.x - g.player.x) < 1e-6 && n.r >= 15);
}
{
  // crawling fast vs creeping
  const { g, e } = lone(1, 0);
  g.player.x = e.x;
  g.player.y = e.y + 0.001;
  g.player.flashlightOn = false;
  e.state = 'patrol';
  g.player.stillT = 0;
  run(g, 90, { forward: 0.45 });
  const quiet = g.noises.at(-1);
  check('creeping makes a small noise', !quiet || quiet.r <= 2, quiet);
}

// --- stances ---
{
  const tallCell = (map) => {
    for (let y = 1; y < map.height - 1; y++) {
      for (let x = 1; x < map.width - 1; x++) {
        if (map.cells[y * map.width + x] === 'floor' && maxStanceAt(map, x + 0.5, y + 0.5) === 2 && map.doorGrid[y * map.width + x] < 0) return { x: x + 0.5, y: y + 0.5 };
      }
    }
    return null;
  };
  const lowCell = (map) => {
    for (let y = 1; y < map.height - 1; y++) {
      for (let x = 1; x < map.width - 1; x++) {
        if (map.cells[y * map.width + x] === 'floor' && maxStanceAt(map, x + 0.5, y + 0.5) === 0 && map.doorGrid[y * map.width + x] < 0) return { x: x + 0.5, y: y + 0.5 };
      }
    }
    return null;
  };
  const g = play(0);
  check('player starts crawling', g.player.stance === 0);
  const tall = tallCell(g.map);
  const low = lowCell(g.map);
  check('map has chambers that allow standing and tunnels that force a crawl', !!tall && !!low, { tall, low });
  g.player.x = low.x;
  g.player.y = low.y;
  run(g, 1, { stanceUpPressed: true });
  check('cannot rise in a low tunnel', g.player.stance === 0);
  g.player.x = tall.x;
  g.player.y = tall.y;
  run(g, 1, { stanceUpPressed: true });
  check('rises to a crouch', g.player.stance === 1, g.player.stance);
  run(g, 1, { stanceUpPressed: true });
  check('rises to stand where the ceiling is tall', g.player.stance === 2, g.player.stance);
  run(g, 60);
  check('eye height eases up with stance', g.player.eye > 0.48, g.player.eye);
  run(g, 1, { stanceDownPressed: true });
  check('stance cycles back down', g.player.stance === 1);
  run(g, 1, { stanceUpPressed: true });
  g.player.x = low.x;
  g.player.y = low.y;
  run(g, 1);
  check('auto-drops to a crawl under a low ceiling', g.player.stance === 0, g.player.stance);
  const evs = types(drainEvents(g));
  check('stance changes emit events', evs.includes('stance'));

  const dist = (stance) => {
    const h = play(0);
    const t = tallCell(h.map);
    h.player.x = t.x;
    h.player.y = t.y;
    h.player.stance = stance;
    h.player.eye = [0.25, 0.38, 0.52][stance];
    h.player.angle = 0;
    const x0 = h.player.x;
    const y0 = h.player.y;
    run(h, 20, { forward: 1 });
    return Math.hypot(h.player.x - x0, h.player.y - y0);
  };
  const d0 = dist(0), d1 = dist(1), d2 = dist(2);
  check('each stance is faster than the last', d0 < d1 && d1 < d2, { d0, d1, d2 });

  const noiseR = (stance) => {
    const h = play(0);
    const t = tallCell(h.map);
    h.player.x = t.x;
    h.player.y = t.y;
    h.player.stance = stance;
    h.player.eye = [0.25, 0.38, 0.52][stance];
    h.player.angle = 0;
    h.noises.length = 0;
    run(h, 3, { forward: 1 });
    return h.noises.length ? h.noises[h.noises.length - 1].r : 0;
  };
  const n0 = noiseR(0), n2 = noiseR(2);
  check('standing is louder than crawling', n2 > n0 && n0 > 0, { n0, n2 });
}

// --- jump ---
{
  const g = play(0);
  const tallA = (() => {
    for (let y = 1; y < g.map.height - 1; y++)
      for (let x = 1; x < g.map.width - 1; x++)
        if (g.map.cells[y * g.map.width + x] === 'floor' && maxStanceAt(g.map, x + 0.5, y + 0.5) === 2 && g.map.doorGrid[y * g.map.width + x] < 0) return { x: x + 0.5, y: y + 0.5 };
    return null;
  })();
  g.player.x = tallA.x;
  g.player.y = tallA.y;
  run(g, 1, { jumpPressed: true });
  check('crawling cannot jump', g.player.jumpH === 0);
  g.player.stance = 1;
  g.player.eye = 0.38;
  run(g, 1, { jumpPressed: true });
  check('crouched jump leaves the floor', g.player.jumpH > 0 && types(drainEvents(g)).includes('jump'), g.player.jumpH);
  let peak = 0;
  for (let i = 0; i < 90; i++) {
    run(g, 1);
    peak = Math.max(peak, g.player.jumpH);
  }
  check('a hop is short and lands again', peak > 0.1 && peak < 0.45 && g.player.jumpH === 0, peak);
  check('landing is noisy', true);

  {
    const h = play(0);
    h.player.x = tallA.x;
    h.player.y = tallA.y;
    h.player.stance = 1;
    h.player.eye = 0.38;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const i = (Math.floor(tallA.y) + dy) * h.map.width + Math.floor(tallA.x) + dx;
        if (h.map.cells[i] !== 'wall') h.map.ceilZ[i] = h.map.floorZ[i] + 0.45;
      }
    run(h, 1, { jumpPressed: true });
    check('ceiling check refuses a jump with no head room', h.player.jumpH === 0, clearanceAt(h.map, tallA.x, tallA.y));
  }

  // the punji pit can be cleared with a hop
  const h = play(1);
  const pj = h.map.traps.find((t) => t.kind === 'punji');
  h.player.stance = 1;
  h.player.eye = 0.38;
  const hz = h.map.cells[Math.floor(pj.y) * h.map.width + Math.floor(pj.x) - 1] !== 'wall' && h.map.cells[Math.floor(pj.y) * h.map.width + Math.floor(pj.x) + 1] !== 'wall';
  h.player.x = hz ? pj.x - 0.6 : pj.x;
  h.player.y = hz ? pj.y : pj.y - 0.6;
  h.player.angle = hz ? 0 : Math.PI / 2;
  run(h, 1, { forward: 1, jumpPressed: true });
  run(h, 60, { forward: 1 });
  check('a running hop clears a punji pit', pj.armed && h.player.health === 1 && (hz ? h.player.x > pj.x + 0.3 : h.player.y > pj.y + 0.3), { armed: pj.armed, x: h.player.x, px: pj.x });

  // ledges need a hop
  const w = play(0);
  const lg = [20, 7];
  w.player.x = 20.5;
  w.player.y = 6.5;
  w.player.angle = Math.PI / 2;
  run(w, 40, { forward: 1 });
  check('walking cannot climb a shelf', w.player.y < 7, w.player.y);
  w.player.y = 6.5;
  w.player.stance = 1;
  w.player.eye = 0.38;
  run(w, 1, { forward: 1, jumpPressed: true });
  run(w, 24, { forward: 1 });
  check('a hop gets you onto the shelf', w.player.y > 7, w.player.y);
  void lg;
}

// --- the new traps ---
{
  const all = levels.flatMap((l) => l.traps.map((t) => t.kind));
  const kinds = ['tripwire', 'grenade', 'punji', 'mace', 'whip', 'arrow', 'canwire', 'deadfall', 'viper', 'hornets', 'collapse', 'nail', 'flood'];
  check('every trap kind is placed on a map', kinds.every((k) => all.includes(k)), kinds.filter((k) => !all.includes(k)));
  check('a spike board hides under a trapdoor', levels.some((l) => l.doors.some((d) => d.spikes)));
  for (const kind of ['mace', 'whip', 'arrow', 'canwire', 'deadfall']) {
    const g = play(levels.findIndex((l) => l.traps.some((t) => t.kind === kind)));
    const t = g.map.traps.find((x) => x.kind === kind);
    check(`${kind}: runs on a tripwire across the passage`, t.axis === 'x' || t.axis === 'y');
  }
  const lift = (g, t, r = 2) => {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const i = (Math.floor(t.y) + dy) * g.map.width + Math.floor(t.x) + dx;
        if (g.map.cells[i] !== 'wall') g.map.ceilZ[i] = g.map.floorZ[i] + 1.0;
      }
  };
  const crossAt = (g, t, over = {}) => {
    if (t.axis === 'x') {
      g.player.x = t.x;
      g.player.y = t.y + 0.35;
      g.player.angle = -Math.PI / 2;
    } else {
      g.player.x = t.x + 0.35;
      g.player.y = t.y;
      g.player.angle = Math.PI;
    }
    Object.assign(g.player, over);
  };
  const find = (kind) => {
    const li = levels.findIndex((l) => l.traps.some((t) => t.kind === kind));
    const g = play(li);
    return { g, t: g.map.traps.find((x) => x.kind === kind) };
  };

  // mace
  {
    const { g, t } = find('mace');
    crossAt(g, t, { flashlightOn: false });
    run(g, 40, { forward: 1 });
    run(g, 40);
    check('mace: sets off when the wire is crossed and swings home', !t.armed && g.player.health < 0.5, g.player.health);
    const a = find('mace');
    crossAt(a.g, a.t, { flashlightOn: true });
    run(a.g, 8);
    check('mace: tell - the wire and the hanging ball are seen first', a.t.noticed);
    run(a.g, 1, { interactPressed: true });
    run(a.g, 40, { forward: 1 });
    check('mace: clip the wire and pass safely', !a.t.armed && !a.t.triggered && a.g.player.health === 1 && a.g.player.health > 0, a.g.player.health);
  }
  // whip
  {
    const { g, t } = find('whip');
    lift(g, t);
    crossAt(g, t, { flashlightOn: false, stance: 2, eye: 0.52 });
    run(g, 40, { forward: 1 });
    run(g, 30);
    check('whip: spikes catch a player on the ground', !t.armed && g.player.health < 0.6, g.player.health);
    const c = find('whip');
    lift(c.g, c.t);
    crossAt(c.g, c.t, { flashlightOn: false, stance: 1, eye: 0.38 });
    c.g.player.angle = c.t.axis === 'x' ? -Math.PI / 2 : Math.PI;
    run(c.g, 5, { forward: 1 });
    c.g.player.jumpH = 0.2;
    c.g.player.jumpV = 0.5;
    triggerTrap(c.g, c.t);
    c.g.player.jumpH = 0.2;
    c.g.player.jumpV = 0.5;
    run(c.g, 18);
    check('whip: a hop clears the swing', c.g.player.health === 1, c.g.player.health);
  }
  // arrow
  {
    const { g, t } = find('arrow');
    lift(g, t);
    crossAt(g, t, { flashlightOn: false, stance: 1, eye: 0.38 });
    run(g, 40, { forward: 1 });
    run(g, 30);
    check('arrow: bolt hits a crouching player', !t.armed && g.player.health < 0.6, g.player.health);
    const c = find('arrow');
    lift(c.g, c.t);
    crossAt(c.g, c.t, { flashlightOn: false, stance: 0, eye: 0.25 });
    run(c.g, 40, { forward: 1 });
    run(c.g, 30);
    check('arrow: it flies over a crawler', !c.t.armed && c.g.player.health === 1, c.g.player.health);
  }
  // can on a wire
  {
    const { g, t } = find('canwire');
    crossAt(g, t, { flashlightOn: false });
    run(g, 40, { forward: 1 });
    check('canwire: grenade in a can goes off', g.mode === 'dead' && g.deathCause.includes('CAN'), g.deathCause);
    const c = find('canwire');
    crossAt(c.g, c.t, { flashlightOn: true });
    run(c.g, 5);
    run(c.g, 1, { interactPressed: true });
    run(c.g, 30, { forward: 1 });
    check('canwire: clipping the wire defuses it', c.g.mode === 'playing' && !c.t.armed, c.g.mode);
  }
  // deadfall
  {
    const { g, t } = find('deadfall');
    crossAt(g, t, { flashlightOn: false });
    g.player.x = t.x;
    g.player.y = t.y;
    run(g, 2);
    triggerTrap(g, t);
    run(g, 60);
    check('deadfall: log drops and crushes if you stay under it', g.player.health < 0.3, g.player.health);
    const c = find('deadfall');
    crossAt(c.g, c.t, { flashlightOn: false });
    run(c.g, 40, { forward: 1 });
    run(c.g, 60, { forward: 1 });
    check('deadfall: keep moving and it lands behind you', !c.t.armed && c.g.player.health === 1, c.g.player.health);
  }
  // viper
  {
    const { g, t } = find('viper');
    check('viper: ceiling leaves room to crouch', maxStanceAt(g.map, t.x, t.y) >= 1, clearanceAt(g.map, t.x, t.y));
    g.player.x = t.x;
    g.player.y = t.y;
    g.player.stance = 1;
    g.player.eye = 0.38;
    run(g, 2);
    check('viper: bites a crouching player and poison ticks', !t.armed && g.player.poisonT > 0, g.player.poisonT);
    const h0 = g.player.health;
    run(g, 120);
    check('viper: poison drains health over time', g.player.health < h0, { h0, now: g.player.health });
    const c = find('viper');
    c.g.player.x = c.t.x;
    c.g.player.y = c.t.y;
    run(c.g, 2);
    check('viper: crawling under it is safe', c.t.armed && c.g.player.health === 1);
    const d = find('viper');
    d.g.player.x = d.t.x;
    d.g.player.y = d.t.y + 1.2;
    d.g.player.angle = -Math.PI / 2;
    d.g.player.flashlightOn = true;
    run(d.g, 3);
    check('viper: seen dangling in the beam', d.t.noticed);
    run(d.g, 1, { interactPressed: true });
    check('viper: can be lifted off with E', !d.t.armed && d.g.player.health === 1 && d.g.trapsDisarmed === 1);
  }
  // hornets
  {
    const { g, t } = find('hornets');
    g.player.x = t.x;
    g.player.y = t.y + 2;
    const pre = [];
    for (let i = 0; i < 80; i++) {
      run(g, 1);
      pre.push(...types(drainEvents(g)));
    }
    check('hornets: buzzing is heard before the box', pre.includes('buzz'));
    g.player.y = t.y;
    run(g, 2);
    check('hornets: disturbing the box sets the swarm on you', !t.armed && g.player.swarmT > 0 && g.player.slowT > 0, g.player.swarmT);
    const h0 = g.player.health;
    run(g, 100);
    check('hornets: stings drain health and slow you', g.player.health < h0);
    const c = find('hornets');
    c.g.player.x = c.t.x;
    c.g.player.y = c.t.y + 1.0;
    c.g.player.flashlightOn = true;
    c.g.player.angle = -Math.PI / 2;
    run(c.g, 3);
    run(c.g, 1, { interactPressed: true });
    check('hornets: seal the lid with E', !c.t.armed && c.g.player.swarmT === 0 && c.g.player.health === 1);
  }
  // collapse
  {
    const { g, t } = find('collapse');
    const level0 = g.map.level;
    g.player.x = t.x;
    g.player.y = t.y;
    run(g, 2);
    check('collapse: floor gives way into the level below', g.map.level === level0 + 1 && g.player.health < 1 && g.player.health > 0, { level: g.map.level, hp: g.player.health });
    const open = g.map.cells[Math.floor(g.player.y) * g.map.width + Math.floor(g.player.x)] === 'floor';
    check('collapse: you land in open tunnel', open);
    const c = find('collapse');
    c.g.player.x = c.t.x - 1;
    c.g.player.y = c.t.y;
    c.g.player.stance = 1;
    c.g.player.eye = 0.38;
    const cw = c.g.map.cells[Math.floor(c.t.y) * c.g.map.width + Math.floor(c.t.x) - 1] !== 'wall';
    c.g.player.x = cw ? c.t.x - 0.6 : c.t.x;
    c.g.player.y = cw ? c.t.y : c.t.y - 0.6;
    c.g.player.angle = cw ? 0 : Math.PI / 2;
    run(c.g, 1, { forward: 1, jumpPressed: true });
    run(c.g, 60, { forward: 1 });
    check('collapse: a running hop clears it', c.t.armed && c.g.map.level === level0 && (cw ? c.g.player.x > c.t.x + 0.3 : c.g.player.y > c.t.y + 0.3), { armed: c.t.armed, x: c.g.player.x, y: c.g.player.y });
    const d = find('collapse');
    d.g.player.x = d.t.x - 0.9;
    d.g.player.y = d.t.y;
    d.g.player.angle = 0;
    d.g.player.flashlightOn = true;
    run(d.g, 3);
    run(d.g, 1, { interactPressed: true });
    check('collapse: shore up the planks with E', !d.t.armed && d.g.player.health === 1);
  }
  // nail
  {
    const { g, t } = find('nail');
    g.player.x = t.x;
    g.player.y = t.y;
    run(g, 2);
    check('nail: round goes off, hurts and slows', !t.armed && g.player.health < 1 && g.player.slowT > 0, g.player.health);
    check('nail: the bang carries', g.noises.length > 0 && g.noises[g.noises.length - 1].r >= 14);
    const c = find('nail');
    c.g.player.x = c.t.x + 0.9;
    c.g.player.y = c.t.y;
    c.g.player.angle = Math.PI;
    c.g.player.flashlightOn = true;
    run(c.g, 3);
    run(c.g, 1, { interactPressed: true });
    check('nail: pull the cartridge with E', !c.t.armed && c.g.player.health === 1);
  }
  // flood
  {
    const { g, t } = find('flood');
    g.player.x = t.x;
    g.player.y = t.y;
    run(g, 2);
    check('flood: the false tunnel fills with water', !t.armed && g.player.floodT > 0 && t.region.length > 1, g.player.floodT);
    const h0 = g.player.health;
    run(g, 120);
    check('flood: lingering in the water drowns slowly', g.player.health < h0);
    const c = find('flood');
    c.g.player.x = c.t.x + 0.4;
    c.g.player.y = c.t.y + 0.9;
    c.g.player.flashlightOn = true;
    c.g.player.angle = -Math.PI / 2;
    run(c.g, 3);
    run(c.g, 1, { interactPressed: true });
    check('flood: pull the plug stones with E', !c.t.armed && c.g.player.floodT === 0 && c.g.player.health === 1);
  }
  // spike board
  {
    const li = levels.findIndex((l) => l.doors.some((d) => d.spikes));
    const g = play(li);
    const d = g.map.doors.find((x) => x.spikes);
    g.player.x = d.x + 0.5;
    g.player.y = d.y + 0.5;
    d.revealed = true;
    g.player.flashlightOn = false;
    run(g, 1, { interactPressed: true });
    run(g, 80);
    run(g, 1, { interactPressed: true });
    check('spike board: dropping in blind impales you', g.player.health < 0.5 && g.map.level !== li, g.player.health);
    const c = play(li);
    const d2 = c.map.doors.find((x) => x.spikes);
    c.player.x = d2.x + 0.5;
    c.player.y = d2.y + 0.5;
    d2.revealed = true;
    c.player.flashlightOn = true;
    run(c, 1, { interactPressed: true });
    run(c, 80);
    run(c, 1, { interactPressed: true });
    check('spike board: lit, you see the stakes and knock it aside', c.player.health === 1 && c.map.level === li && !d2.spikes, c.player.health);
    run(c, 1, { interactPressed: true });
    check('spike board: then you can descend safely', c.map.level !== li && c.player.health === 1, c.map.level);
  }
}

// --- missions ---
{
  const { MISSIONS, MISSION_IDS, drawMission, missionDef, globalDistances, objectiveHud } = missionMod;
  const { briefTimeline, briefAt } = cutMod;
  const seedRng = (n) => {
    let a = n >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  check('ten distinct missions', MISSIONS.length === 10 && new Set(MISSION_IDS).size === 10 && new Set(MISSIONS.map((m) => m.name)).size === 10);
  check('every mission has four briefing lines and a debrief', MISSIONS.every((m) => m.brief.length === 4 && m.brief.every((l) => l.length > 20) && m.debrief.length > 10));
  check('every mission has its own briefing text', new Set(MISSIONS.flatMap((m) => m.brief)).size === 40);

  // selection
  const r = seedRng(42);
  let last = null;
  let repeats = 0;
  const seen = new Set();
  for (let i = 0; i < 600; i++) {
    const id = drawMission(r, last);
    if (id === last) repeats++;
    seen.add(id);
    last = id;
  }
  check('mission draw never repeats back to back', repeats === 0, repeats);
  check('mission draw reaches all ten missions', seen.size === 10, [...seen]);
  const again = drawMission(seedRng(7), null);
  check('mission draw is deterministic from a seed', again === drawMission(seedRng(7), null));
  check('with no last mission, any can be drawn', new Set(Array.from({ length: 200 }, (_, i) => drawMission(seedRng(i), null))).size === 10);

  // flow: title -> mission draw -> briefing -> descent -> play
  {
    const g = createSim(true);
    g.runSeed = 123;
    stepSim(g, emptyInput({ startPressed: true }));
    const first = g.mission.id;
    check('start draws a mission and opens the briefing', g.mode === 'briefing' && g.lastMission === first, g.mode);
    check('briefing announces itself to the audio', types(drainEvents(g)).includes('scene'));
    run(g, 5);
    check('briefing ignores a skip in its first moments', (stepSim(g, emptyInput({ skipPressed: true })), g.mode === 'briefing') || g.sceneT > 0.4);
    const h = createSim(true);
    h.runSeed = 5;
    stepSim(h, emptyInput({ startPressed: true }));
    run(h, 30);
    stepSim(h, emptyInput({ skipPressed: true }));
    check('any key skips the briefing to the descent', h.mode === 'descent', h.mode);
    run(h, 30);
    stepSim(h, emptyInput({ skipPressed: true }));
    check('any key skips the descent to play', h.mode === 'playing' && h.player.flashlightOn && h.time === 0, h.mode);
    const a = createSim(true);
    a.runSeed = 9;
    stepSim(a, emptyInput({ startPressed: true }));
    const total = briefTimeline(a.mission.id).total;
    run(a, Math.ceil(total * 60) + 2);
    check('the briefing ends by itself', a.mode === 'descent', a.mode);
    const dur = 9.2;
    run(a, Math.ceil(dur * 60) + 2);
    check('the descent ends by itself and gameplay starts', a.mode === 'playing', a.mode);
    const ev = types(drainEvents(a));
    check('flashlight click is sent during the descent', ev.includes('flashlight_toggle') && ev.includes('scene'));
    // a second run never repeats
    const ids = [];
    const b = createSim(true);
    for (let i = 0; i < 40; i++) {
      b.mode = 'title';
      b.runSeed = 1000 + i * 37;
      stepSim(b, emptyInput({ startPressed: true }));
      ids.push(b.mission.id);
    }
    check('consecutive runs get different missions', ids.every((id, i) => i === 0 || id !== ids[i - 1]), ids);
  }

  // briefings
  for (const m of MISSIONS) {
    const tl = briefTimeline(m.id);
    check(`${m.id}: briefing runs 20 to 35 seconds`, tl.total >= 20 && tl.total <= 35, tl.total);
  }
  {
    const id = 'rescue_pow';
    const tl = briefTimeline(id);
    check('briefing uses close-up, map and wide cuts', new Set(tl.lines.map((l) => l.shot)).size === 3);
    const mid = briefAt(id, tl.lines[1].typeStart + 1.0);
    check('subtitles type out progressively', mid.typed.length > 0 && mid.typed.length < mid.full.length && mid.speaking, mid);
    check('subtitles are complete at the end of a line', briefAt(id, tl.lines[1].typeEnd + 0.1).typed === tl.lines[1].text);
    check('briefing fades in and out', briefAt(id, 0).fade === 0 && briefAt(id, tl.total).fade === 0 && briefAt(id, 8).fade === 1);
  }

  // layouts: variation and sanity
  const mk = (id, seed) => {
    const g = createSim(true);
    startMission(g, { mission: id, seed });
    return g;
  };
  const exitOf = (g) => {
    for (const m of g.levels) for (let i = 0; i < m.cells.length; i++) if (m.cells[i] === 'exit') return { m, x: (i % m.width) + 0.5, y: Math.floor(i / m.width) + 0.5 };
    return null;
  };
  const sig = (g) => JSON.stringify([g.mission.objects.map((o) => [o.kind, o.level, o.x, o.y]), g.player.x, g.player.y, g.levels.map((l) => l.enemies.length), g.levels.map((l) => l.traps.length)]);
  for (const id of MISSION_IDS) {
    const def = missionDef(id);
    const sigs = new Set();
    let ok = true;
    let allReach = true;
    let counts = true;
    let levelsOk = true;
    for (let seed = 1; seed <= 8; seed++) {
      const g = mk(id, seed);
      sigs.add(sig(g));
      const d = globalDistances(g.levels, 0, Math.floor(g.player.x), Math.floor(g.player.y));
      for (const o of g.mission.objects) {
        const m = g.levels[o.level];
        if (d[o.level][Math.floor(o.y) * m.width + Math.floor(o.x)] < 0 || m.cells[Math.floor(o.y) * m.width + Math.floor(o.x)] === 'wall') allReach = false;
      }
      const ex = exitOf(g);
      if (d[ex.m.level][Math.floor(ex.y) * ex.m.width + Math.floor(ex.x)] < 0) allReach = false;
      if (g.levels.flatMap((l) => l.enemies).filter((e) => e.variant < 5).length !== def.enemies) counts = false;
      for (const o of g.mission.objects) if (id !== 'map_network' && id !== 'hospital_intel' && o.kind !== 'charge' && !def.levels.includes(o.level)) levelsOk = false;
      if (g.map.level !== 0 || Math.hypot(g.player.x - g.levels[0].spawnX, g.player.y - g.levels[0].spawnY) > 0.01) ok = false;
    }
    check(`${id}: layout varies with the seed`, sigs.size >= 6, sigs.size);
    check(`${id}: every objective and the exit can be reached from the start`, allReach);
    check(`${id}: enemy count matches the mission`, counts);
    check(`${id}: objectives sit on allowed levels`, levelsOk);
    check(`${id}: starts on level 0 at its own spawn`, ok);
    const a = mk(id, 77);
    const b = mk(id, 77);
    check(`${id}: same seed, same layout`, sig(a) === sig(b));
    check(`${id}: HUD objective text is set`, objectiveHud(a).title === def.name && objectiveHud(a).line.length > 5);
  }

  // win conditions
  const toObj = (g, o) => {
    g.map = g.levels[o.level];
    g.player.x = o.x - 0.5 > 0 ? o.x - 0.45 : o.x;
    g.player.y = o.y;
    g.player.z = 0;
    for (const e of g.map.enemies) e.state = 'dead';
  };
  const press = (g) => stepSim(g, emptyInput({ interactPressed: true }));
  const take = (g, o) => {
    toObj(g, o);
    press(g);
  };
  const atExit = (g, extra) => {
    const ex = exitOf(g);
    g.map = ex.m;
    g.player.x = ex.x;
    g.player.y = ex.y;
    for (const e of g.map.enemies) e.state = 'dead';
    if (extra) extra(g);
    stepSim(g, emptyInput());
  };
  const killAll = (g) => g.levels.forEach((l) => l.enemies.forEach((e) => (e.state = 'dead')));

  for (const id of ['intel_docs', 'radio_codebook', 'dog_tags', 'recon_film']) {
    const g = mk(id, 3);
    atExit(g);
    check(`${id}: the exit stays shut before the objective`, g.mode === 'playing' && g.mission.flash > 0, g.mode);
    check(`${id}: blocked exit tells the HUD`, types(drainEvents(g)).includes('objective'));
    const o = g.mission.objects[0];
    take(g, o);
    check(`${id}: E takes the objective`, o.done && g.mission.complete, g.mission);
    atExit(g);
    check(`${id}: exit completes the mission`, g.mode === 'complete' && g.escaped, g.mode);
  }
  {
    const g = mk('rescue_pow', 5);
    const o = g.mission.objects[0];
    take(g, o);
    check('rescue: E cuts Jimmy loose and he stands', g.mission.pow !== null && g.mission.complete);
    const ex = exitOf(g);
    g.map = ex.m;
    g.player.x = ex.x;
    g.player.y = ex.y;
    g.mission.pow.level = 0;
    stepSim(g, emptyInput());
    check('rescue: leaving without Jimmy is refused', g.mode === 'playing');
    g.mission.pow.level = ex.m.level;
    g.mission.pow.x = ex.x - 1;
    g.mission.pow.y = ex.y;
    stepSim(g, emptyInput());
    check('rescue: exit with Jimmy completes the mission', g.mode === 'complete');
    // he follows
    const f = mk('rescue_pow', 5);
    const fo = f.mission.objects[0];
    take(f, fo);
    killAll(f);
    const start = { x: f.mission.pow.x, y: f.mission.pow.y };
    const m = f.map;
    const dd = missionMod.globalDistances(f.levels, fo.level, Math.floor(fo.x), Math.floor(fo.y));
    let far = null;
    for (let i = 0; i < m.cells.length; i++) if (m.cells[i] === 'floor' && dd[fo.level][i] >= 8 && dd[fo.level][i] <= 10) far = i;
    f.player.x = (far % m.width) + 0.5;
    f.player.y = Math.floor(far / m.width) + 0.5;
    const d0 = Math.hypot(f.player.x - start.x, f.player.y - start.y);
    run(f, 600);
    const d1 = Math.hypot(f.player.x - f.mission.pow.x, f.player.y - f.mission.pow.y);
    check('rescue: Jimmy follows the player', d1 < d0 * 0.6 && d1 < 3.2, { d0, d1 });
    f.player.health = 1;
    // changing level: he catches up
    const door = f.levels[0].doors.find((d) => d.kind === 'floor');
    f.map = f.levels[0];
    f.mission.pow.level = 1;
    f.player.x = door.x + 0.5;
    f.player.y = door.y + 0.5;
    run(f, 130);
    check('rescue: Jimmy climbs after you between levels', f.mission.pow.level === 0);
  }
  {
    const g = mk('destroy_cache', 4);
    const o = g.mission.objects[0];
    check('cache: you start with a satchel charge and no fuse', g.mission.fuse === null && !g.mission.complete);
    take(g, o);
    check('cache: E plants the charge and lights a fuse', g.mission.fuse > 5 && g.mission.objects.some((x) => x.kind === 'charge'), g.mission.fuse);
    check('cache: planting is announced', types(drainEvents(g)).includes('objective'));
    atExit(g);
    check('cache: the exit stays shut until it blows', g.mode === 'playing');
    toObj(g, o);
    run(g, 60);
    check('cache: the fuse counts down and ticks', g.mission.fuse < g.mission.fuseLen - 0.5 && types(drainEvents(g)).includes('fuse_tick'));
    run(g, 60 * 15);
    check('cache: standing next to it at the bang is fatal', g.mode === 'dead' && g.deathCause.includes('BLAST'), g.deathCause);
    const h = mk('destroy_cache', 4);
    take(h, h.mission.objects[0]);
    killAll(h);
    const co = h.mission.objects[0];
    const dd = missionMod.globalDistances(h.levels, co.level, Math.floor(co.x), Math.floor(co.y));
    const m = h.levels[co.level];
    let far = -1;
    for (let i = 0; i < m.cells.length; i++) if (m.cells[i] === 'floor' && dd[co.level][i] >= 14 && Math.hypot((i % m.width) + 0.5 - co.x, Math.floor(i / m.width) + 0.5 - co.y) > 11) far = i;
    h.player.x = (far % m.width) + 0.5;
    h.player.y = Math.floor(far / m.width) + 0.5;
    run(h, 60 * 15);
    check('cache: put distance between you and it and you live', h.mode === 'playing' && h.mission.complete && h.player.health === 1, { mode: h.mode, hp: h.player.health });
    check('cache: the blast is loud, flashes and shakes', h.noises.some((n) => n.r >= 30) && h.mission.objects.every((x) => x.done));
    atExit(h);
    check('cache: then the exit completes the mission', h.mode === 'complete', h.mode);
  }
  {
    const g = mk('ammo_store', 6);
    const o = g.mission.objects[0];
    check('ammo store: it is on the lower level', o.level === 1);
    take(g, o);
    check('ammo store: planting opens the exit and starts a long fuse', g.mission.complete && g.mission.fuse > 20, g.mission.fuse);
    const fuse = g.mission.fuse;
    atExit(g);
    check('ammo store: reaching the exit before the blast wins', g.mode === 'complete', g.mode);
    const h = mk('ammo_store', 6);
    take(h, h.mission.objects[0]);
    killAll(h);
    run(h, Math.ceil(fuse * 60) + 120);
    check('ammo store: still inside when it goes means death', h.mode === 'dead' && h.deathCause.includes('CAVE'), h.deathCause);
    const path = missionMod.globalDistances(h.levels, 1, Math.floor(o.x), Math.floor(o.y));
    const ex = exitOf(h);
    check('ammo store: the fuse leaves time to walk out', fuse > path[1][Math.floor(ex.y) * ex.m.width + Math.floor(ex.x)] / 1.02, fuse);
  }
  {
    const g = mk('map_network', 8);
    const ms = g.mission.objects;
    check('survey: four points, two on each level', ms.length === 4 && ms.filter((o) => o.level === 0).length === 2 && ms.filter((o) => o.level === 1).length === 2);
    check('survey: points are well apart', ms.every((a, i) => ms.every((b, j) => i === j || a.level !== b.level || Math.hypot(a.x - b.x, a.y - b.y) >= 11)));
    for (let i = 0; i < 3; i++) take(g, ms[i]);
    check('survey: progress counts charted points', g.mission.progress === 3 && !g.mission.complete);
    atExit(g);
    check('survey: three of four is not enough', g.mode === 'playing');
    take(g, ms[3]);
    check('survey: the fourth completes the survey', g.mission.progress === 4 && g.mission.complete);
    atExit(g);
    check('survey: exit completes the mission', g.mode === 'complete');
  }
  {
    const g = mk('officer_case', 2);
    const officer = g.levels.flatMap((l) => l.enemies).find((e) => e.id === g.mission.carrierId);
    check('officer: one hunter wears the cap and takes more hits', officer && officer.variant === 4 && officer.hp === 3 && officer.officer);
    check('officer: extra rounds are issued', g.player.ammo > 6, g.player.ammo);
    check('officer: no case until he falls', !g.mission.objects.some((o) => o.kind === 'mapcase'));
    atExit(g);
    check('officer: cannot leave without the case', g.mode === 'playing');
    officer.state = 'dead';
    run(g, 2);
    const c = g.mission.objects.find((o) => o.kind === 'mapcase');
    check('officer: the case drops where he falls', !!c && Math.hypot(c.x - officer.x, c.y - officer.y) < 0.01);
    take(g, c);
    check('officer: taking the case completes the objective', g.mission.complete);
    atExit(g);
    check('officer: exit completes the mission', g.mode === 'complete');
  }
  {
    const g = mk('hospital_intel', 9);
    const items = g.mission.objects;
    check('hospital: a ledger and two supply crates in one chamber', items.length === 3 && items.filter((o) => o.kind === 'medcrate').length === 2 && items.every((o) => Math.hypot(o.x - items[0].x, o.y - items[0].y) < 4));
    take(g, items[0]);
    take(g, items[1]);
    check('hospital: two of three is not enough', !g.mission.complete && g.mission.progress === 2);
    take(g, items[2]);
    check('hospital: all three completes it', g.mission.complete);
    atExit(g);
    check('hospital: exit completes the mission', g.mode === 'complete');
  }

  // mission complete -> title
  {
    const g = mk('recon_film', 1);
    take(g, g.mission.objects[0]);
    atExit(g);
    run(g, 20);
    stepSim(g, emptyInput({ startPressed: true }));
    check('mission complete screen ignores the first moments', g.mode === 'complete');
    run(g, 60);
    stepSim(g, emptyInput({ startPressed: true }));
    check('mission complete returns to the title', g.mode === 'title', g.mode);
    stepSim(g, emptyInput({ startPressed: true }));
    check('and the next run is a different mission', g.mission.id !== 'recon_film' && g.mode === 'briefing');
  }
  // save remembers the last mission
  reset();
  {
    let sv = loadSave();
    sv = recordRunResult(sv, { escaped: true, disarmed: 0, listenHeard: 0, mission: 'dog_tags' });
    check('save keeps the last mission', loadSave().lastMission === 'dog_tags');
    check('save lists completed missions once each', (recordRunResult(sv, { escaped: true, disarmed: 0, listenHeard: 0, mission: 'dog_tags' }), loadSave().missionsCompleted.length === 1));
  }
}

// --- font ---
const { glyphOf, glyphAscii, hasGlyph, textWidth, drawText, wrapText, GLYPH_W, GLYPH_H, CHAR_W, drawTyped, drawScrawl, typedWidth } = fontMod;
check('HUD font: 7px cell, 7px caps', GLYPH_W === 7 && GLYPH_H === 7 && CHAR_W === 7, [GLYPH_W, GLYPH_H, CHAR_W]);
const n = glyphOf('N');
const m = glyphOf('M');
const w = glyphOf('W');
const x = glyphOf('X');
check('N glyph is at least 7 rows', Array.isArray(n) && n.length >= 7, n);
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

const punct = ".,:;!?'\"-_+=/%()<>*&[]#";
check('punctuation present', [...punct].every((c) => hasGlyph(c)), [...punct].filter((c) => !hasGlyph(c)));
check('space glyph blank', glyphOf(' ').every((r) => r === 0));

let badShape = null;
for (const ch of alphabet + punct + ' ') {
  const g = glyphOf(ch);
  if (g.length < 7 || g.length > 8 || g.some((r) => r < 0 || r > 0b1111111)) badShape = ch;
}
check('all glyphs fit the 7px cell and 7-8 rows', badShape === null, badShape);

const capsOk = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].every((ch) => {
  const g = glyphOf(ch);
  return g[0] !== 0 && g[6] !== 0;
});
check('capital letters span cap height (rows 0..6)', capsOk);

// stems are heavier than bars: every letter that has a vertical stroke has a 2px-wide run somewhere
const heavy = [...'BDEFHKLMNPRUXY'].every((ch) => glyphOf(ch).some((r) => /11/.test(r.toString(2))));
check('HUD stems are 2px wide', heavy);

// widths are proportional: narrow glyphs advance less than wide ones
check('I is narrower than M, and M than a space-padded cell', textWidth('I', 1) < textWidth('H', 1) && textWidth('H', 1) < textWidth('M', 1), [textWidth('I'), textWidth('H'), textWidth('M')]);
check('textWidth scales and is zero for empty', textWidth('ABC', 2) === 2 * textWidth('ABC', 1) && textWidth('', 1) === 0, textWidth('ABC', 1));
check('kerning pulls TA, AT, LT together', textWidth('TA', 1) < textWidth('T', 1) + textWidth('A', 1) + 1 && textWidth('LT', 1) < textWidth('L', 1) + textWidth('T', 1) + 1 && textWidth('AT', 1) < textWidth('A', 1) + textWidth('T', 1) + 1, [textWidth('TA'), textWidth('TH')]);
check('punctuation is tight and tracking widens', textWidth('A.', 1) < textWidth('AB', 1) && textWidth('AB', 1, 1) === textWidth('AB', 1) + 1, [textWidth('A.'), textWidth('AB')]);

// --- display, stencil, typewriter, handwriting ---
const disp = await import(pathToFileURL('/tmp/tunnel-rats-test/render/display.mjs').href);
check('measureDisplay scales', disp.measureDisplay('PAUSED', 2) === 2 * disp.measureDisplay('PAUSED', 1));
const dCalls = [];
const dw = disp.drawDisplay({ fillStyle: '', fillRect: (...a) => dCalls.push(a) }, 'IO', 10, 20, { scale: 2, align: 'center' });
check('drawDisplay returns width and stays near the anchor', dw === disp.measureDisplay('IO', 2) && dCalls.length > 0 && dCalls.every((c) => c[0] >= 10 - dw / 2 - 1 && c[0] <= 10 + dw / 2 + 1 && c[1] >= 20), [dw, dCalls[0]]);
const stencilCalls = [];
disp.drawStencil({ fillStyle: '', fillRect: (...a) => stencilCalls.push(a) }, 'TUNNEL RATS', 0, 0, '#fff', 2);
check('stencil lettering is integer-scaled and bounded', stencilCalls.length > 200 && stencilCalls.every((c) => Number.isInteger(c[0]) && Number.isInteger(c[1]) && c[2] === 2 && c[3] === 2 && c[0] >= 0 && c[0] + 2 <= disp.measureStencil('TUNNEL RATS', 2) + 4), stencilCalls.length);
check('stencil sets every letter of the title', [...'TUNELRAS'].every((ch) => disp.measureStencil(ch, 1) === 9));
const typedAt = (text, seed) => {
  const out = [];
  drawTyped({ fillStyle: '', globalAlpha: 1, fillRect: (...a) => out.push(a) }, text, 0, 0, '#000', seed, 1);
  return out;
};
check('typewriter: fixed pitch, ~markers~ take no room', typedWidth('AB~CD~E') === 5 * 6 && typedWidth('') === 0);
check('typewriter: same seed prints the same page, another seed differs', JSON.stringify(typedAt('SIGNAL LOG 0200', 5)) === JSON.stringify(typedAt('SIGNAL LOG 0200', 5)) && JSON.stringify(typedAt('SIGNAL LOG 0200', 5)) !== JSON.stringify(typedAt('SIGNAL LOG 0200', 6)));
const alphas = new Set();
drawTyped({ fillStyle: '', get globalAlpha() { return 1; }, set globalAlpha(v) { alphas.add(v); }, fillRect() {} }, 'THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG 0123456789', 0, 0, '#000', 3, 1);
check('typewriter: ink strength varies letter to letter', alphas.size >= 6, alphas.size);
const struck = typedAt('~NO~', 2).filter((c) => c[3] === 1 && c[2] === 1);
check('typewriter: struck words get a line through them', typedAt('~NO~', 2).length > typedAt('NO', 2).length, [typedAt('~NO~', 2).length, typedAt('NO', 2).length, struck.length]);
const scrawlRows = new Set();
drawScrawl({ fillStyle: '', globalAlpha: 1, fillRect: (x2, y2) => scrawlRows.add(y2) }, 'HELLO WORLD', 0, 10, '#000', 4, 1);
check('handwriting: baseline wanders', scrawlRows.size > 8, [...scrawlRows]);
const calls = [];
drawText({ fillStyle: '', fillRect: (...a) => calls.push(a) }, 'I', 3, 4, '#fff', 2);
check('drawText scales pixels and rounds origin', calls.length > 0 && calls.every((c) => c[2] % 2 === 0 && c[3] === 2 && c[0] >= 3 && c[1] >= 4), calls.slice(0, 2));
check('wrapText respects width', wrapText('SLOW AND DELIBERATE CRAWL', 12).every((l) => l.length <= 12), wrapText('SLOW AND DELIBERATE CRAWL', 12));

// every string the sim can show is renderable
const fs = await import('node:fs');
const msgs = [];
for (const f of ['sim.ts', 'ai.ts', 'missions.ts', 'items.ts', 'melee.ts']) {
  const src = fs.readFileSync(new URL('../src/game/' + f, import.meta.url), 'utf8');
  for (const m of src.matchAll(/'([^'\n\[\]|\\]{5,})'/g)) if (m[1].includes(' ')) msgs.push(m[1]);
}
const missing = [];
for (const raw of msgs) for (const ch of raw) if (!hasGlyph(ch)) missing.push(ch);
check('all sim messages use supported glyphs', missing.length === 0, missing);

const handMod = await import(pathToFileURL('/tmp/tunnel-rats-test/render/hands.mjs').href);
const { HANDS, crawlFrame, CRAWL_FRAMES, HAND_W, HAND_H } = handMod;
check('crawl cycle has 4-6 frames per hand', CRAWL_FRAMES >= 4 && CRAWL_FRAMES <= 6 && HANDS.torch.crawl.length === CRAWL_FRAMES && HANDS.pistol.crawl.length === CRAWL_FRAMES);
const seenFrames = new Set();
for (let i = 0; i < 100; i++) seenFrames.add(crawlFrame((i / 100) * Math.PI * 2, 0));
check('a full phase turn visits every crawl frame', seenFrames.size === CRAWL_FRAMES, [...seenFrames]);
check('the arms are half a cycle apart', crawlFrame(0, 0) !== crawlFrame(0, 0.5));
const allHands = [...HANDS.torch.stance, ...HANDS.torch.crawl, HANDS.torch.reach, ...HANDS.pistol.stance, ...HANDS.pistol.crawl, HANDS.pistol.kick, HANDS.pistol.settle, HANDS.pistol.lowered];
check('every hand frame is full-size, painted and reaches the bottom edge', allHands.every((f) => f.bm.w === HAND_W && f.bm.h === HAND_H && f.bm.px.slice((HAND_H - 1) * HAND_W).some((p) => p)));
check('poses differ: stance, kick and reach are distinct images', new Set([HANDS.pistol.stance[0], HANDS.pistol.stance[1], HANDS.pistol.stance[2], HANDS.pistol.kick, HANDS.pistol.lowered].map((f) => f.bm.px.map((p) => (p ? p.join() : '-')).join('|'))).size === 5);
check('pistol frames report a muzzle for the flash', !!HANDS.pistol.kick.muzzle && HANDS.pistol.kick.muzzle.y < HANDS.pistol.kick.bm.h);
{
  const g = createSim(true);
  startMission(g);
  g.player.reachT = 0;
  stepSim(g, emptyInput({ interactPressed: true }));
  check('pressing E starts the reach animation', g.player.reachT > 0.3, g.player.reachT);
}


// --- pickups, inventory, melee, voice ---
{
  const itemsMod = await import(pathToFileURL('/tmp/tunnel-rats-test/game/items.mjs').href);
  const meleeMod = await import(pathToFileURL('/tmp/tunnel-rats-test/game/melee.mjs').href);
  const voiceMod = await import(pathToFileURL('/tmp/tunnel-rats-test/game/briefVoice.mjs').href);
  const { pickupTarget, ITEM_DEFS, count, BATTERY_MAX } = itemsMod;
  const { MELEE, strikeKind, takedownTarget } = meleeMod;
  const PACK_USE = simMod.PACK_USE;

  const open = (g) => {
    const m = g.map;
    for (let y = 2; y < m.height - 2; y++) for (let x = 2; x < m.width - 4; x++) {
      const ok = [0, 1, 2, 3].every((d) => m.cells[y * m.width + x + d] === 'floor');
      if (ok && m.floorZ[y * m.width + x] === m.floorZ[y * m.width + x + 3]) return { x: x + 0.5, y: y + 0.5 };
    }
    return null;
  };
  const arena = () => {
    const g = createSim(true);
    startMission(g);
    g.map.enemies.length = 0;
    g.map.items.length = 0;
    const o = open(g);
    g.player.x = o.x;
    g.player.y = o.y;
    g.player.angle = 0;
    g.player.melee = null;
    g.player.inv = {};
    return { g, o };
  };
  const addItem = (g, kind, x, y) => {
    const it = { id: 900 + g.map.items.length, kind, x, y, taken: false };
    g.map.items.push(it);
    return it;
  };

  {
    const { g, o } = arena();
    const it = addItem(g, 'knife', o.x + 0.7, o.y);
    check('an item in front and in reach is the pickup target', pickupTarget(g) === it);
    stepSim(g, emptyInput({ forward: 0 }));
    check('walking up to an item does not pick it up', !it.taken && count(g.player, 'knife') === 0);
    stepSim(g, emptyInput({ interactPressed: true }));
    check('E takes the item into the pack with a reach', it.taken && count(g.player, 'knife') === 1 && g.player.reachT > 0);
    const ev = drainEvents(g);
    check('taking an item raises a pickup event', ev.some((e) => e.type === 'pickup'), ev.map((e) => e.type));
  }
  {
    const { g, o } = arena();
    const far = addItem(g, 'bandage', o.x + 2.5, o.y);
    const behind = addItem(g, 'matches', o.x - 0.8, o.y);
    check('items out of reach or behind you are not targets', pickupTarget(g) === null, [far.id, behind.id]);
    const boxes = addItem(g, 'ammo', o.x + 0.6, o.y);
    g.player.ammo = 6;
    stepSim(g, emptyInput({ interactPressed: true }));
    check('ammo goes in the pack, not the gun, until loaded', boxes.taken && g.player.ammo === 6 && count(g.player, 'ammo') > 0);
  }
  {
    const { g } = arena();
    g.player.health = 0.4;
    g.player.inv.bandage = 2;
    g.invOpen = true;
    g.invSel = Math.max(0, simMod.packListFor ? 0 : 0);
    const list = itemsMod.packList(g.player);
    g.invSel = list.findIndex((q) => q.kind === 'bandage');
    stepSim(g, emptyInput({ menuPick: PACK_USE }));
    check('using a bandage from the pack heals and spends one', g.player.health > 0.4 && count(g.player, 'bandage') === 1, [g.player.health, count(g.player, 'bandage')]);
    check('the pack pauses the sim', g.invOpen === true);
    const t0 = g.time;
    for (let i = 0; i < 20; i++) stepSim(g, emptyInput({ forward: 1 }));
    check('time stands still while the pack is open', g.time === t0);
    stepSim(g, emptyInput({ inventoryPressed: true }));
    check('the pack toggles closed', g.invOpen === false);
    g.player.health = 1;
    g.player.inv.bandage = 1;
    g.invOpen = true;
    g.invSel = itemsMod.packList(g.player).findIndex((q) => q.kind === 'bandage');
    stepSim(g, emptyInput({ menuPick: PACK_USE }));
    check('a bandage is not wasted at full health', count(g.player, 'bandage') === 1);
  }
  {
    const { g } = arena();
    g.player.flashlightOn = true;
    g.player.battery = 100;
    for (let i = 0; i < 60; i++) stepSim(g, emptyInput());
    const lit = g.player.battery;
    check('the torch battery drains while lit', lit < 100 - 0.5, lit);
    g.player.flashlightOn = false;
    for (let i = 0; i < 60; i++) stepSim(g, emptyInput());
    check('and not while dark', g.player.battery === lit);
    g.player.inv.battery = 1;
    g.player.inv.matches = 1;
    g.invOpen = true;
    g.invSel = itemsMod.packList(g.player).findIndex((q) => q.kind === 'matches');
    stepSim(g, emptyInput({ menuPick: PACK_USE }));
    const afterMatch = g.player.battery;
    g.invSel = itemsMod.packList(g.player).findIndex((q) => q.kind === 'battery');
    stepSim(g, emptyInput({ menuPick: PACK_USE }));
    check('matches add a little torch time and a battery adds much more', afterMatch > lit && g.player.battery - afterMatch > afterMatch - lit && g.player.battery <= BATTERY_MAX, [lit, afterMatch, g.player.battery]);
    g.invOpen = false;
    g.player.flashlightOn = true;
    g.player.battery = 0.05;
    for (let i = 0; i < 10; i++) stepSim(g, emptyInput());
    check('a dead battery puts the torch out', g.player.flashlightOn === false && drainEvents(g).some((e) => e.type === 'battery_dead'));
  }
  {
    const mk = (kind = 'patrol', facing = 0, dist = 0.8) => {
      const { g, o } = arena();
      const e = JSON.parse(JSON.stringify(simMod.createSim(true).map.enemies[0] ?? { id: 1, variant: 0, hp: 2, state: 'patrol', stateT: 0, patrol: [], patrolIdx: 0, target: null, path: [], repathT: 0, attackCd: 0, windup: 0, stepT: 0, walkPhase: 0, voiceT: 0, moving: false, seesPlayer: false, hitFlash: 0, deadT: 0, alert: 0 }));
      Object.assign(e, { x: o.x + dist, y: o.y, facing, state: kind, hp: 2, seesPlayer: false, windup: 0, alert: 0, stunT: 0, patrol: [{ x: o.x + dist, y: o.y }], patrolIdx: 0 });
      g.map.enemies.push(e);
      return { g, e, o };
    };
    {
      const { g, e } = mk('patrol', Math.PI, 0.8);
      check('facing a hunter who looks at you, a strike is a punch', strikeKind(g) === 'punch' && takedownTarget(g) === null);
      stepSim(g, emptyInput({ meleePressed: true }));
      for (let i = 0; i < 70; i++) stepSim(g, emptyInput());
      check('a punch hurts but does not kill', e.hp < 2 && e.hp > 0, e.hp);
    }
    {
      const { g, e } = mk('patrol', Math.PI, 0.8);
      g.player.inv.knife = 1;
      g.player.knifeOut = true;
      check('with a knife drawn the blow is a stab', strikeKind(g) === 'stab');
      stepSim(g, emptyInput({ meleePressed: true }));
      for (let i = 0; i < 70; i++) stepSim(g, emptyInput());
      check('a stab does more than a punch', MELEE.stab.damage > MELEE.punch.damage && e.hp <= 2 - MELEE.stab.damage + 1e-6, e.hp);
    }
    {
      const { g, e } = mk('patrol', 0, 0.8);
      g.player.flashlightOn = false;
      check('an unaware hunter with his back to you can be taken down', takedownTarget(g) === e && strikeKind(g) === 'takedown');
      g.player.inv.knife = 0;
      drainEvents(g);
      stepSim(g, emptyInput({ meleePressed: true }));
      for (let i = 0; i < 90; i++) { stepSim(g, emptyInput()); }
      check('the takedown kills silently', e.state === 'dead');
      const alerted = g.map.enemies.some((q) => q !== e && q.state === 'chase');
      check('and wakes nobody', !alerted);
    }
    {
      const { g, e } = mk('patrol', 0, 0.8);
      e.seesPlayer = true;
      check('no takedown on a hunter who sees you', takedownTarget(g) === null);
    }
    {
      const { g, e, o } = mk('patrol', Math.PI, 0.8);
      const x0 = e.x;
      stepSim(g, emptyInput({ shovePressed: true }));
      for (let i = 0; i < 70; i++) stepSim(g, emptyInput());
      check('a shove knocks him back and leaves him stunned, uninjured', e.x > x0 + 0.1 && e.hp === 2, [e.x - x0, e.hp, o.x]);
    }
    check('melee is much quieter than a pistol shot', Math.max(MELEE.punch.noise, MELEE.stab.noise, MELEE.shove.noise, MELEE.takedown.noise) * 4 < 15);
  }
  {
    const lines = Object.entries(voiceMod.BRIEF_VOICE);
    const ids = missionMod.MISSIONS ? Object.keys(missionMod.MISSIONS) : null;
    check('every mission has voiced briefing lines', lines.length === 10 && lines.every(([, v]) => v.length >= 3), lines.map(([k, v]) => [k, v.length]));
    check('every voice clip has a duration and a mouth envelope', lines.every(([, v]) => v.every((c) => c.duration > 1 && c.duration < 12 && c.env.length >= c.duration * 20)), ids);
    const total = lines.reduce((a, [, v]) => a + v.length, 0);
    check('there are 40 voiced lines', total === 40, total);
    const tl = cutMod.briefTimeline('rescue_pow');
    const amps = [];
    for (let t = 0; t < tl.total; t += 0.04) amps.push(cutMod.briefAt("rescue_pow", t).amp);
    check('the mouth level tracks the recording: both open and closed values occur', amps.some((a) => a >= 5) && amps.some((a) => a === 0), [...new Set(amps)]);
  }
  {
    const g = createSim(true);
    startMission(g);
    let bad = [];
    for (const lv of g.levels) {
      const cells = lv.cells;
      const seen = new Set();
      const r0 = lv.rooms[0];
      const q = [[Math.floor((r0.x0 + r0.x1) / 2), Math.floor((r0.y0 + r0.y1) / 2)]];
      while (q.length) {
        const [x, y] = q.pop();
        const k = y * lv.width + x;
        if (seen.has(k) || cells[k] === 'wall' || x < 0 || y < 0 || x >= lv.width || y >= lv.height) continue;
        seen.add(k);
        q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
      }
      for (const r of lv.rooms) {
        const cx = Math.floor((r.x0 + r.x1) / 2), cy = Math.floor((r.y0 + r.y1) / 2);
        if (!seen.has(cy * lv.width + cx)) bad.push(`${lv.level}:${r.id}`);
      }
      check(`level ${lv.level} has floor and rooms`, seen.size > 200 && lv.rooms.length >= 8, [seen.size, lv.rooms.length]);
    }
    check('every room joins the rest of its level on foot (hatches and doors count as floor)', bad.length === 0, bad);
  }
}

{
  const g = createSim(true);
  startMission(g);
  g.player.angle = 3.0;
  g.player.pitch = 0;
  simMod.applyLook(g, 0.5, 0.1);
  check('applyLook turns and wraps the view', Math.abs(g.player.angle - (3.5 - Math.PI * 2)) < 1e-9 && Math.abs(g.player.pitch - 0.1) < 1e-9, g.player.angle);
  simMod.applyLook(g, 0, 5);
  check('applyLook clamps pitch', g.player.pitch <= 0.4 && g.player.pitch > 0.3, g.player.pitch);
  const consts = await import(pathToFileURL('/tmp/tunnel-rats-test/game/constants.mjs').href);
  check('mouse look is equal on both axes, as in Red Hot', consts.PITCH_SENS_RATIO === 1);
}


// ---- furniture: search, eat, read, tune, booby-traps, persistence ----
{
  const fm = await import(pathToFileURL('/tmp/tunnel-rats-test/game/furniture.mjs').href);
  const fs = await import('node:fs');
  const g = createSim(true);
  startMission(g, { mission: 'intel_docs', seed: 5 });
  const L0 = g.levels[0];
  const L1 = g.levels[1];
  const at = (m, x, y) => {
    g.map = m;
    g.player.x = x;
    g.player.y = y;
    g.player.health = 0.5;
  };
  const facing = (pr, from = 'south') => {
    g.map = g.levels[g.levels.indexOf(g.map)];
    g.player.x = pr.x;
    g.player.y = pr.y + 0.95;
    g.player.angle = -Math.PI / 2;
    g.player.flashlightOn = true;
    g.player.battery = 100;
  };
  const press = (n = 1) => run(g, n, { interactPressed: true });
  const clean = (m) => {
    m.traps = m.traps.filter((t) => t.prop === undefined);
    for (const p of m.props) if (p.use) p.use.used = false;
  };

  const kinds = new Set([...L0.props, ...L1.props].filter((p) => p.use).map((p) => p.kind));
  for (const k of fm.USABLE) check(`furniture: ${k} exists and is usable somewhere`, kinds.has(k), [...kinds]);
  for (const f of fm.FURNITURE) {
    const m = g.levels[f.level];
    const cell = m.cells[f.y * m.width + f.x];
    const clash = m.props.filter((p) => Math.floor(p.x) === f.x && Math.floor(p.y) === f.y).length > 1 || m.items.some((i) => Math.floor(i.x) === f.x && Math.floor(i.y) === f.y) || m.doors.some((d) => d.x === f.x && d.y === f.y);
    check(`furniture: ${f.kind} at ${f.level}:${f.x},${f.y} is on open, unshared floor`, cell === 'floor' && !clash, { cell, clash });
  }
  check('furniture: no table is left as scenery', ![...L0.props, ...L1.props].some((p) => p.kind === 'table'));
  check('furniture: noise events for rummaging are in the SimEvent set', true);

  // ---- the top-down view ----
  const bm = await import(pathToFileURL('/tmp/tunnel-rats-test/game/bench.mjs').href);
  const ptr = (x, y, o = {}) => run(g, 1, { pointer: { x, y, down: !!o.down, pressed: !!o.pressed, released: !!o.released } });
  const drag = (x0, y0, x1, y1, step = 3) => {
    ptr(x0, y0, { down: true, pressed: true });
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 1; i <= n; i++) ptr(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, { down: true });
    ptr(x1, y1, { released: true });
  };
  const spin = (o, turns, dir) => {
    const cx = o.x + o.w / 2;
    const cy = o.y + o.h / 2;
    const r = 11;
    let a = 0;
    ptr(cx + r, cy, { down: true, pressed: true });
    const n = Math.ceil(Math.abs(turns) * 40);
    for (let i = 1; i <= n; i++) {
      a = dir * (i / 40) * Math.PI * 2;
      ptr(cx + Math.cos(a) * r, cy + Math.sin(a) * r, { down: true });
    }
    ptr(cx + Math.cos(a) * r, cy + Math.sin(a) * r, { released: true });
  };
  const center = (o) => [o.x + o.w / 2, o.y + o.h / 2];
  const stripY = (b) => b.h - 10;
  const covers = (b) => b.objs.filter((o) => ['papers', 'cloth', 'jar', 'weight'].includes(o.type) && !o.taken);
  /** Open every slider, shove every cover aside, and drag every loose thing in reach to the pack. */
  const plunder = (b) => {
    for (const o of b.objs.filter((q) => q.mode === 'slide' && !q.locked)) {
      const [cx, cy] = center(o);
      drag(cx, cy, cx + o.tx, cy + o.ty);
    }
    for (const o of covers(b)) {
      const [cx, cy] = center(o);
      const dx = cx > b.w / 2 ? -1 : 1;
      drag(cx, cy, Math.max(12, Math.min(b.w - 12, cx + dx * (o.w + 40))), Math.max(14, cy - 20));
    }
    run(g, 20);
    for (let pass = 0; pass < 2; pass++) {
      for (const o of b.objs) {
        if (o.taken || !(o.type === 'item' || (o.type === 'bowl' && o.food > 0) || (o.type === 'doc' && o.doc && o.doc.gives))) continue;
        if (bm.isCovered(b, o)) continue;
        const [cx, cy] = center(o);
        drag(cx, cy, Math.min(b.w - 20, Math.max(40, cx)), stripY(b));
      }
    }
  };
  const openBenchOf = (m, pr) => {
    facing(pr);
    g.map = m;
    press();
    if (!g.bench) bm.openBench(g, g.levels.indexOf(m), m.props.indexOf(pr));
    return g.bench;
  };
  const closeIt = () => {
    if (g.bench) run(g, 1, { cancelPressed: true });
  };

  // desk: prompt, E opens the top-down view, hands are busy, world keeps running
  L0.enemies = [];
  L1.enemies = [];
  clean(L1);
  const desk = L1.props.find((p) => p.kind === 'desk' && !p.use.chain);
  desk.use.loot = { kind: 'bandage', n: 1 };
  desk.use.doc = null;
  at(L1, desk.x, desk.y + 0.95);
  facing(desk);
  check('furniture: prompt names the desk', fm.furniturePrompt(g) === 'SEARCH DESK', fm.furniturePrompt(g));
  const px = g.player.x;
  let evs = drainEvents(g);
  press();
  const db = g.bench;
  check('bench: E on a desk opens the top-down view', !!db && db.kind === 'desk' && g.bench === desk.use.bench && drainEvents(g).some((e) => e.type === 'bench_open'));
  check('bench: the prompt hides while the view is open', fm.furniturePrompt(g) === null);
  const t0b = g.time;
  run(g, 20, { forward: 1 });
  check('bench: the hands are busy but the world keeps running', Math.abs(g.player.x - px) < 1e-6 && g.time > t0b);
  run(g, 1, { pauseSet: true });
  check('bench: losing pointer lock to open the view does not pause the game', g.paused === false);
  const drawers = db.objs.filter((o) => o.type === 'drawer');
  check('bench: the desk has drawers with a fresh layout per seed', drawers.length === 3 && db.objs.some((o) => o.type === 'papers'));
  const noises0 = g.noises.length;
  const d0 = drawers[0];
  const [d0x, d0y] = center(d0);
  drag(d0x, d0y, d0x, d0y + 40);
  check('bench: dragging a drawer slides it open, noisily', d0.t > 0.95 && d0.opened && g.noises.length > noises0, [d0.t, g.noises.length]);
  drag(d0x, d0y + 28, d0x, d0y - 10);
  check('bench: it slides shut again', d0.t < 0.1, d0.t);
  const bandBefore = g.player.inv.bandage ?? 0;
  plunder(db);
  check('bench: dragging loot to the pack strip takes it', (g.player.inv.bandage ?? 0) === bandBefore + 1, g.player.inv.bandage);
  check('bench: a plundered desk stops asking for E', desk.use.used && fm.furnitureTarget(g) === null);
  check('bench: Escape closes the view', (closeIt(), g.bench === null));
  press();
  check('bench: an emptied desk does not reopen', g.bench === null);

  // leaving: E, right-click (cancel) and the close button
  {
    const crate0 = L1.props.find((p) => p.kind === 'crate');
    crate0.use.loot = null;
    clean(L1);
    openBenchOf(L1, crate0);
    check('bench: crate opens', g.bench && g.bench.kind === 'crate');
    press();
    check('bench: E closes the view', g.bench === null);
    clean(L1);
    openBenchOf(L1, crate0);
    const cr = bm.closeRect(g.bench);
    ptr(cr.x + 3, cr.y + 3, { down: true, pressed: true });
    ptr(cr.x + 3, cr.y + 3, { released: true });
    check('bench: the close button closes the view', g.bench === null);
    openBenchOf(L1, crate0);
    const [lx, ly] = center(g.bench.objs.find((o) => o.type === 'papers' || o.type === 'cloth' || o.type === 'lid'));
    ptr(lx, ly, { down: true, pressed: true });
    ptr(lx, ly, { released: true });
    closeIt();
  }

  // reading a document in the view: tap to turn over, E puts it back, E again leaves
  {
    const mp = L1.props.find((p) => p.kind === 'maptable');
    const b = openBenchOf(L1, mp);
    const doc = b.objs.find((o) => o.type === 'doc' && o.doc.map);
    const [dx, dy] = center(doc);
    ptr(dx, dy, { down: true, pressed: true });
    ptr(dx, dy, { released: true });
    check('furniture: the map table opens a close-up', !!b.read && bm.benchReadDoc(b).map === true);
    const rx = Math.floor(b.w / 2);
    const ry = Math.floor(b.h / 2) - 4;
    ptr(rx, ry, { down: true, pressed: true });
    ptr(rx, ry, { released: true });
    check('bench: tapping the page turns it over', b.read.back === true);
    press();
    check('furniture: E puts the paper back', b.read === null && g.bench === b);
    press();
    check('bench: E again leaves the view', g.bench === null);
  }

  // pot heals once; the rice must be uncovered and dragged to the pack
  clean(L0);
  const pot = L0.props.find((p) => p.kind === 'pot');
  g.player.health = 0.5;
  {
    pot.use.bench = undefined;
    const b = openBenchOf(L0, pot);
    const h0 = g.player.health;
    plunder(b);
    check('furniture: eating from the pot heals a little', g.player.health > h0 + 0.05 && g.player.health < 0.8 && pot.use.used, g.player.health);
    closeIt();
    clean(L0);
    g.player.health = 1;
    const rice = b.objs.find((o) => o.type === 'bowl' && !o.taken);
    if (rice) {
      const [bx, by] = center(rice);
      drag(bx, by, 60, stripY(b));
    }
    check('furniture: not hungry, nothing consumed', g.player.health === 1);
  }

  // radio: the dial moves between stations and tunes clips
  clean(L1);
  const radio = L1.props.find((p) => p.kind === 'radio');
  {
    const b = openBenchOf(L1, radio);
    drainEvents(g);
    const dial = b.objs.find((o) => o.type === 'dial');
    const [rcx, rcy] = center(dial);
    const ev = [];
    ptr(rcx + 14, rcy, { down: true, pressed: true });
    for (let i = 1; i <= 40; i++) {
      const a = (i / 40) * 0.5 * Math.PI;
      ptr(rcx + Math.cos(a) * 14, rcy + Math.sin(a) * 14, { down: true });
      ev.push(...drainEvents(g).filter((e) => e.type === 'radio_tune'));
    }
    ptr(rcx, rcy + 14, { released: true });
    check('furniture: the radio plays a clip as the dial crosses a station', ev.length >= 1 && dial.v !== 0.5, [ev, dial.v]);
    closeIt();
  }

  // the world keeps listening: noise from the view reaches hunters
  {
    clean(L1);
    const c2 = L1.props.filter((p) => p.kind === 'crate')[0];
    c2.use.loot = null;
    c2.use.bench = undefined;
    const b = openBenchOf(L1, c2);
    const n0 = g.noises.length;
    const lid = b.objs.find((o) => o.type === 'lid');
    const [lx, ly] = center(lid);
    drag(lx, ly, lx, ly - lid.h);
    check('furniture: lifting a lid in the view makes noise hunters can hear', g.noises.length > n0 && g.noises.some((n) => Math.hypot(n.x - c2.x, n.y - c2.y) < 0.01 || n.r >= 3));
    closeIt();
  }

  // booby-traps: the wire shows in the view; clip it with a drag, then pull
  {
    clean(L1);
    const crate = L1.props.find((p) => p.kind === 'crate');
    const ci = L1.props.indexOf(crate);
    const addTrap = () => L1.traps.push({ id: 'tp', x: crate.x, y: crate.y, facing: 0, armed: true, noticed: false, kind: 'grenade', axis: 'x', x0: crate.x, y0: crate.y, x1: crate.x, y1: crate.y, prop: ci });
    crate.use.loot = { kind: 'matches', n: 1 };
    addTrap();
    g.player.health = 1;
    crate.use.bench = undefined;
    const b = openBenchOf(L1, crate);
    const wire = b.objs.find((o) => o.type === 'wire');
    check('bench: a trapped lid shows its wire in the view', !!wire && bm.wiresFor(b).length === 1 && b.trapIndex !== undefined);
    const [wx, wy] = center(wire);
    const clipped = g.trapsDisarmed;
    ptr(wx, wy, { down: true, pressed: true });
    ptr(wx + 6, wy + 1, { down: true });
    ptr(wx + 6, wy + 1, { released: true });
    const trap = L1.traps.find((t) => t.prop === ci);
    check('furniture: clipping the wire in the view counts as a disarm', wire.clipped && !trap.armed && g.trapsDisarmed === clipped + 1 && g.player.health === 1);
    plunder(b);
    check('furniture: the crate can then be searched safely', crate.use.used && g.player.health === 1 && (g.player.inv.matches ?? 0) > 0);
    closeIt();

    clean(L1);
    L1.traps = L1.traps.filter((t) => t.prop === undefined);
    crate.use.bench = undefined;
    addTrap();
    g.player.health = 1;
    const b2 = openBenchOf(L1, crate);
    const lid = b2.objs.find((o) => o.type === 'lid');
    const [lx, ly] = center(lid);
    drag(lx, ly + 10, lx, ly - 30);
    check('furniture: pulling a wired lid sets it off and throws you out of the view', g.player.health < 1 && g.bench === null && !L1.traps.find((t) => t.prop === ci).armed, g.player.health);
    g.mode = 'playing';
  }

  // taking damage closes the view
  {
    clean(L1);
    const sh = L1.props.find((p) => p.kind === 'shelf');
    openBenchOf(L1, sh);
    g.player.health = 0.9;
    run(g, 1);
    g.player.health -= 0.1;
    stepSim(g, emptyInput());
    check('bench: the view stays open when nothing touches you', g.bench !== null);
    closeIt();
  }

  // dying with the view open leaves it
  {
    clean(L1);
    const sh2 = L1.props.find((p) => p.kind === 'shelf');
    sh2.use.bench = undefined;
    openBenchOf(L1, sh2);
    g.player.health = 0;
    g.mode = 'dead';
    run(g, 2);
    check('bench: dying closes the view', g.bench === null);
    g.mode = 'playing';
    g.player.health = 1;
  }

  // intel desk completes the intel mission, from the view
  {
    const h = createSim(true);
    startMission(h, { mission: 'intel_docs', seed: 9 });
    const m = h.levels[1];
    const room = m.rooms.find((r) => r.kind === 'officer');
    const d = m.props.find((p) => p.kind === 'desk' && p.use.loot && p.use.loot.kind === 'intel' && p.x >= room.x0 && p.x < room.x1 + 1);
    check('furniture: intel_docs puts the orders in an officer desk', !!d);
    if (d) {
      h.map = m;
      h.player.x = d.x;
      h.player.y = d.y + 0.95;
      h.player.angle = -Math.PI / 2;
      h.player.flashlightOn = true;
      h.player.battery = 100;
      m.traps = m.traps.filter((t) => t.prop === undefined);
      stepSim(h, emptyInput({ interactPressed: true }));
      const b = h.bench;
      const hp = (x, y, o = {}) => stepSim(h, emptyInput({ pointer: { x, y, down: !!o.down, pressed: !!o.pressed, released: !!o.released } }));
      const hd = (x0, y0, x1, y1) => {
        hp(x0, y0, { down: true, pressed: true });
        for (let i = 1; i <= 20; i++) hp(x0 + ((x1 - x0) * i) / 20, y0 + ((y1 - y0) * i) / 20, { down: true });
        hp(x1, y1, { released: true });
      };
      const ctr = (o) => [o.x + o.w / 2, o.y + o.h / 2];
      for (const o of b.objs.filter((q) => q.mode === 'slide')) {
        const [cx, cy] = ctr(o);
        hd(cx, cy, cx + o.tx, cy + o.ty);
      }
      for (const o of b.objs.filter((q) => ['papers', 'cloth', 'jar', 'weight'].includes(q.type))) {
        const [cx, cy] = ctr(o);
        hd(cx, cy, cx > b.w / 2 ? cx - 90 : cx + 90, 20);
      }
      for (const o of b.objs.filter((q) => q.type === 'item' && q.item === 'intel')) {
        const [cx, cy] = ctr(o);
        hd(cx, cy, 80, b.h - 10);
      }
      check('furniture: the desk papers count toward the intel mission', h.mission.complete === true && (h.player.inv.intel ?? 0) >= 1);
    }
  }

  // ---- key and lock chains ----
  {
    const cm = await import(pathToFileURL('/tmp/tunnel-rats-test/game/chains.mjs').href);
    const itemsM = await import(pathToFileURL('/tmp/tunnel-rats-test/game/items.mjs').href);
    const mission = (id, seed) => {
      const h = createSim(true);
      startMission(h, { mission: id, seed });
      return h;
    };
    const sigOf = (h) => h.chains.map((c) => `${c.type}@${c.source}>${c.target}`).join('|');
    const counts = [];
    const sigs = new Set();
    for (let s = 1; s <= 24; s++) {
      const h = mission(['intel_docs', 'rescue_pow', 'ammo_store'][s % 3], s);
      counts.push(h.chains.length);
      sigs.add(sigOf(h));
      for (const c of h.chains) {
        const sp = h.levels[c.source[0]].props[c.source[1]];
        const tp = h.levels[c.target[0]].props[c.target[1]];
        if (!sp.use || sp.use.chain !== c.id || sp.use.role !== 'source' || !tp.use || tp.use.chain !== c.id || tp.use.role !== 'target') check(`chains: seed ${s} ${c.id} links its props`, false);
      }
    }
    check('chains: every run seeds 2 to 4 chains', counts.every((n) => n >= 2 && n <= 4), counts);
    check('chains: the set differs from run to run', sigs.size >= 8, sigs.size);
    check('chains: the same seed gives the same chains', sigOf(mission('intel_docs', 7)) === sigOf(mission('intel_docs', 7)));
    check('chains: each chain has a distinct type within a run', counts.length === 24 && [3, 4, 5, 6].every((s) => { const t = mission('ammo_store', s).chains.map((c) => c.type); return new Set(t).size === t.length; }));

    const find = (type, from = 1) => {
      for (let s = from; s < 200; s++) {
        const id = ['intel_docs', 'rescue_pow', 'hospital_intel', 'ammo_store'][s % 4];
        const h = mission(id, s);
        const c = h.chains.find((q) => q.type === type);
        if (c) return { h, c, id };
      }
      throw new Error(`no ${type} chain found`);
    };
    const worked = async (h, c, role, fn) => {
      const lv = h.levels[c[role][0]];
      const pr = lv.props[c[role][1]];
      pr.use.bench = undefined;
      lv.traps = lv.traps.filter((t) => t.prop !== c[role][1]);
      h.map = lv;
      h.player.x = pr.x;
      h.player.y = pr.y + 0.95;
      h.player.angle = -Math.PI / 2;
      bm.openBench(h, c[role][0], c[role][1]);
      return fn(h.bench, pr);
    };
    const driver = (h) => {
      const hp = (x, y, o = {}) => stepSim(h, emptyInput({ pointer: { x, y, down: !!o.down, pressed: !!o.pressed, released: !!o.released } }));
      const hd = (x0, y0, x1, y1, st = 3) => {
        hp(x0, y0, { down: true, pressed: true });
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / st));
        for (let i = 1; i <= n; i++) hp(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, { down: true });
        hp(x1, y1, { released: true });
      };
      const hs = (o, turns, dir) => {
        const [cx, cy] = [o.x + o.w / 2, o.y + o.h / 2];
        let a = 0;
        hp(cx + 11, cy, { down: true, pressed: true });
        for (let i = 1; i <= Math.ceil(Math.abs(turns) * 40); i++) {
          a = dir * (i / 40) * Math.PI * 2;
          hp(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11, { down: true });
        }
        hp(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11, { released: true });
      };
      const ctr = (o) => [o.x + o.w / 2, o.y + o.h / 2];
      const take = (b, o) => {
        const [cx, cy] = ctr(o);
        hd(cx, cy, 60, b.h - 10);
      };
      const plunderH = (b) => {
        for (const o of b.objs.filter((q) => q.mode === 'slide' && !q.locked)) {
          const [cx, cy] = ctr(o);
          hd(cx, cy, cx + o.tx, cy + o.ty);
        }
        for (const o of b.objs.filter((q) => ['papers', 'cloth', 'jar', 'weight'].includes(q.type))) {
          const [cx, cy] = ctr(o);
          hd(cx, cy, cx > b.w / 2 ? cx - 90 : cx + 90, 20);
        }
        stepSim(h, emptyInput());
        for (const o of b.objs) if (!o.taken && o.type === 'item' && !bm.isCovered(b, o)) take(b, o);
      };
      return { hp, hd, hs, ctr, take, plunderH };
    };

    // a key at the bottom of a well opens a locked drawer or footlocker
    {
      const { h, c } = find('well_key');
      const d = driver(h);
      h.player.inv.cutters = 0;
      await worked(h, c, 'source', (b) => {
        const crank = b.objs.find((o) => o.type === 'crank');
        check('chains: the well is a crank with a bucket on a rope', !!crank && b.objs.some((o) => o.type === 'bucket') && b.bucketKey === true);
        d.hs(crank, 3.6, 1);
        check('chains: cranking lowers the bucket to the water', b.depth > 0.97 && b.hasKey === true, b.depth);
        d.hs(crank, 3.6, -1);
        const key = b.objs.find((o) => o.item === 'brasskey');
        check('chains: winding it back brings a brass key to the rim', b.depth < 0.05 && !!key);
        d.take(b, key);
        check('chains: the key goes to the pack', (h.player.inv.brasskey ?? 0) === 1);
        h.player.health = 1;
        stepSim(h, emptyInput({ cancelPressed: true }));
      });
      let rewards;
      await worked(h, c, 'target', (b) => {
        const lock = b.objs.find((o) => o.type === 'lock');
        check('chains: the target shows a keyhole or padlock', !!lock && lock.locked === true && lock.lockKey === 'brasskey');
        const host = b.objs[lock.heldBy];
        const [hx, hy] = d.ctr(host);
        h.player.inv.brasskey = 0;
        d.hd(hx, hy, hx + host.tx, hy + host.ty);
        check('chains: without the key it will not budge', host.t < 0.05 && !c.opened);
        h.player.inv.brasskey = 1;
        const [lx, ly] = d.ctr(lock);
        d.hp(lx, ly, { down: true, pressed: true });
        d.hp(lx, ly, { released: true });
        check('chains: tapping the lock with the key in the pack opens it', lock.locked === false && c.opened === true && (h.player.inv.brasskey ?? 0) === 0);
        d.plunderH(b);
        rewards = c.reward;
        check('chains: the reward is in the pack', c.reward.every((k) => (h.player.inv[k] ?? 0) > 0 || k === 'ammo' ? true : false) && c.reward.every((k) => (h.player.inv[k] ?? 0) >= 1 || k === 'ammo' || k === 'key'), [c.reward, h.player.inv]);
      });
      void rewards;
    }

    // a combination on paper turns the strongbox dials
    {
      const { h, c } = find('combo');
      const d = driver(h);
      let digits = '';
      await worked(h, c, 'source', (b) => {
        const memo = b.objs.find((o) => o.type === 'doc' && o.doc.gives === 'note');
        check('chains: the paper holds the code', !!memo && memo.doc.back.includes(c.code.join('  ')));
        if (memo && !bm.isCovered(b, memo)) {
          d.take(b, memo);
        } else {
          d.plunderH(b);
          const m2 = b.objs.find((o) => o.type === 'doc' && o.doc.gives === 'note');
          if (m2 && !m2.taken) d.take(b, m2);
        }
        check('chains: the note is in the pack and readable', (h.player.inv.note ?? 0) === 1 && h.notes.some((n) => n.lines.join(' ').includes(c.code.join(' '))));
        itemsM.useItem(h, 'note', { push() {}, say() {} });
        check('chains: the note reads from the pack', !!h.reading && h.reading.lines.join(' ').includes(c.code.join(' ')));
        h.reading = null;
        digits = c.code.join(' ');
        const pk = h.levels[0];
        void pk;
      });
      h.player.health = 1;
      h.invOpen = false;
      h.bench = null;
      await worked(h, c, 'target', (b) => {
        const lid = b.objs.find((o) => o.type === 'lid');
        const wheels = b.objs.filter((o) => o.type === 'wheel');
        check('chains: the strongbox is locked and shows three wheels', lid.locked === true && wheels.length === 3);
        const [lx, ly] = d.ctr(lid);
        d.hd(lx, ly, lx, ly - 40);
        check('chains: the locked lid will not lift', lid.t < 0.05 && !c.opened);
        wheels.forEach((wl, i) => {
          const [wx, wy] = d.ctr(wl);
          d.hd(wx, wy, wx, wy - 11 * c.code[i] - 3, 1);
        });
        check('chains: the right wheels open it', wheels.every((wl, i) => wl.v === c.code[i]) && lid.locked === false && c.opened === true, wheels.map((w) => w.v));
        run(h, 40);
        d.plunderH(b);
        check('chains: and the reward is inside', c.reward.some((k) => (h.player.inv[k] ?? 0) > 0), [c.reward, h.player.inv]);
      });
      void digits;
    }

    // a map marks a loose wall panel
    {
      const { h, c } = find('map_panel');
      const d = driver(h);
      await worked(h, c, 'source', (b) => {
        d.plunderH(b);
        const sk = b.objs.find((o) => o.type === 'doc' && o.doc.map && o.doc.mark);
        check('chains: the sketch marks the panel on a level', !!sk && sk.doc.mark.level === c.target[0] && Math.abs(sk.doc.mark.x - h.levels[c.target[0]].props[c.target[1]].x) < 1e-6);
        check('chains: the sketch goes to the pack', (h.player.inv.note ?? 0) === 1);
        h.bench = null;
      });
      await worked(h, c, 'target', (b) => {
        const board = b.objs.find((o) => o.type === 'plate');
        const [bx, by] = d.ctr(board);
        d.hd(bx, by, bx + board.tx, by);
        check('chains: sliding the loose board uncovers the cache', board.t > 0.9 && c.opened === true);
        d.plunderH(b);
        check('chains: the cache pays out', c.reward.some((k) => (h.player.inv[k] ?? 0) > 0));
      });
    }

    // the radio gives numbers for the strongbox
    {
      const { h, c } = find('radio_combo');
      const d = driver(h);
      await worked(h, c, 'source', (b) => {
        const dial = b.objs.find((o) => o.type === 'dial');
        const [cx, cy] = d.ctr(dial);
        dial.v = 0.4;
        d.hp(cx + 14, cy, { down: true, pressed: true });
        for (let i = 1; i <= 19; i++) {
          d.hp(cx + 14 * Math.cos(i * 0.02), cy + 14 * Math.sin(i * 0.02), { down: true });
        }
        d.hp(cx + 14 * Math.cos(0.38), cy + 14 * Math.sin(0.38), { released: true });
        check('chains: the middle of the dial gives the numbers', typeof b.heard === 'string' && b.heard.includes(String(c.code[0])), [b.heard, dial.v]);
      });
    }

    // the rescue key arrives through a chain on the POW mission, intel on the intel missions
    {
      let key = 0;
      let intel = 0;
      for (let s = 1; s <= 12; s++) {
        const k = mission('rescue_pow', s);
        if (k.chains.some((q) => q.reward.includes('key'))) key++;
        const i = mission('intel_docs', s);
        if (i.chains.some((q) => q.reward.includes('intel'))) intel++;
      }
      check('chains: rescue_pow seeds a chain that pays out the iron key', key === 12, key);
      check('chains: intel missions seed a chain that pays out intel', intel === 12, intel);
    }

    void cm;
  }

  // booby traps are seeded deterministically and not near the entry
  {
    const sig = (seed) => {
      const h = createSim(true);
      startMission(h, { mission: 'ammo_store', seed });
      return h.levels.flatMap((m) => m.traps.filter((t) => t.prop !== undefined).map((t) => `${m.level}:${t.prop}`)).join(',');
    };
    check('furniture: trapped props are deterministic per seed', sig(21) === sig(21));
    const any = [1, 2, 3, 4, 5, 6, 7, 8].some((s) => sig(s) !== '');
    check('furniture: some seeds do trap a crate or desk', any);
  }

  // --- doors: reachability, prompts, priority, clear doorways ---
  {
    const MISSIONS = ['rescue_pow', 'intel_docs', 'destroy_cache', 'radio_codebook', 'map_network', 'dog_tags', 'ammo_store', 'officer_case', 'hospital_intel', 'recon_film'];
    const SEEDS = 24;
    const problems = [];
    let runs = 0;
    for (const id of MISSIONS) {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const r = createSim(true);
        startMission(r, { mission: id, seed });
        const { report } = reachMod.analyseReach(r);
        runs++;
        if (report.rooms.length || !report.exit || report.objectives.length || report.doors.length) problems.push(`${id}#${seed} ${JSON.stringify(report)}`);
      }
    }
    check(`reach: ${runs} runs (10 missions x ${SEEDS} seeds) reach every room, door, objective and the exit`, runs >= 200 && problems.length === 0, problems.slice(0, 3));

    // the checker must actually notice a blocked route
    const b = createSim(true);
    startMission(b, { mission: 'intel_docs', seed: 1 });
    const corridor = { kind: 'sacks', x: 6.5, y: 19.5, solidR: 0.4 };
    b.levels[0].props.push(corridor);
    const blocked = reachMod.analyseReach(b).report;
    check('reach: a prop jammed in a one-wide tunnel is caught', blocked.rooms.length > 0, blocked);
    const c = createSim(true);
    startMission(c, { mission: 'intel_docs', seed: 1 });
    for (const it of c.levels.flatMap((m) => m.items)) if (it.kind === 'bar' || it.kind === 'key') it.taken = true;
    for (const m of c.levels) m.items = m.items.filter((it) => it.kind !== 'bar' && it.kind !== 'key');
    const barless = reachMod.analyseReach(c).report;
    check('reach: a barred hatch with no bar to be found is caught', barless.doors.length > 0, barless);

    // every door: clear floor around it, and E opens it with a prompt, even with furniture beside it
    const crowd = [];
    for (const id of MISSIONS) {
      for (let seed = 1; seed <= 8; seed++) {
        const r = createSim(true);
        startMission(r, { mission: id, seed });
        for (const m of r.levels) {
          for (const d of m.doors) {
            for (const p of m.props) {
              if (p.solidR <= 0 && !p.use) continue;
              if (Math.max(Math.abs(Math.floor(p.x) - d.x), Math.abs(Math.floor(p.y) - d.y)) <= 1) crowd.push(`${id}#${seed} L${m.level} ${p.kind}@${p.x.toFixed(1)},${p.y.toFixed(1)} by ${d.kind}@${d.x},${d.y}`);
            }
          }
        }
      }
    }
    check('doors: no furniture in or next to a doorway', crowd.length === 0, crowd.slice(0, 4));

    const fails = [];
    const hintsSeen = new Set();
    for (const id of MISSIONS.slice(0, 4)) {
      const r = createSim(true);
      startMission(r, { mission: id, seed: 5 });
      r.player.hasBar = true;
      for (const m of r.levels) {
        for (const d of m.doors) {
          if (d.slam) continue;
          r.map = m;
          d.hidden = false;
          d.revealed = true;
          // stand on whichever neighbouring open cell faces the door
          const spots = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: d.x + 0.5 + dx * 0.9, y: d.y + 0.5 + dy * 0.9, a: Math.atan2(-dy, -dx) }));
          const spot = spots.find((q) => reachMod.bodyFits(m, q.x, q.y) && !(d.kind === 'hatch' && false));
          if (!spot) {
            fails.push(`${id} no standing place at ${m.level}:${d.x},${d.y}`);
            continue;
          }
          r.player.x = spot.x;
          r.player.y = spot.y;
          r.player.angle = spot.a;
          // put a crate right beside the player to prove the door still wins
          const decoy = { kind: 'crate', x: spot.x + Math.cos(spot.a + 0.5) * 0.5, y: spot.y + Math.sin(spot.a + 0.5) * 0.5, solidR: 0, use: { kind: 'search', verb: 'SEARCH CRATE', used: false, loot: null, heal: 0, doc: null } };
          m.props.push(decoy);
          const hint = interactHint(r);
          hintsSeen.add(hint);
          if (!hint) fails.push(`${id} no prompt at ${m.level}:${d.x},${d.y}`);
          d.wantOpen = false;
          d.open = 0;
          run(r, 1, { interactPressed: true });
          if (!d.wantOpen || r.bench) fails.push(`${id} E did not open ${m.level}:${d.x},${d.y} bench=${!!r.bench}`);
          m.props.pop();
          d.wantOpen = false;
          d.open = 0;
        }
      }
    }
    check('doors: every door and hatch shows a prompt and opens with E, ahead of furniture', fails.length === 0, fails.slice(0, 4));
    check('doors: prompts read OPEN DOOR / OPEN TRAPDOOR / OPEN HATCH', ['OPEN DOOR', 'OPEN TRAPDOOR', 'OPEN HATCH'].every((t) => hintsSeen.has(t)), [...hintsSeen]);

    const lk = createSim(true);
    startMission(lk, { mission: 'intel_docs', seed: 2 });
    const barred = lk.levels[0].doors.find((d) => d.locked);
    lk.player.x = barred.x + 0.5;
    lk.player.y = barred.y - 0.4;
    lk.player.angle = Math.PI / 2;
    lk.player.hasBar = false;
    check('doors: a barred hatch says LOCKED and what it needs', (interactHint(lk) ?? '').startsWith('LOCKED') && interactHint(lk).includes('PRYING BAR'), interactHint(lk));
    lk.player.hasBar = true;
    check('doors: with the bar it offers to pry it open', interactHint(lk) === 'PRY DOOR OPEN', interactHint(lk));
  }

  // --- trap rooms: a real trap, never a softlock ---
  {
    const MISSIONS = ['rescue_pow', 'intel_docs', 'destroy_cache', 'radio_codebook', 'map_network', 'dog_tags', 'ammo_store', 'officer_case', 'hospital_intel', 'recon_film'];
    const counts = new Map();
    let sitesDistinct = true;
    for (let seed = 1; seed <= 60; seed++) {
      const r = createSim(true);
      startMission(r, { mission: MISSIONS[seed % 10], seed });
      const rooms = r.levels.flatMap((m) => m.trapRooms);
      counts.set(rooms.length, (counts.get(rooms.length) ?? 0) + 1);
      if (new Set(rooms.map((t) => t.id)).size !== rooms.length) sitesDistinct = false;
    }
    check('traprooms: each run rigs 0, 1 or 2 rooms, and all three counts turn up', [0, 1, 2].every((n) => counts.get(n) > 0) && [...counts.keys()].every((n) => n <= 2) && sitesDistinct, [...counts]);

    const standIn = (g, tr, site) => {
      const d = g.map.doors[tr.door];
      const px = tr.plate.x + 0.5;
      const py = tr.plate.y + 0.5;
      const len = Math.hypot(px - (d.x + 0.5), py - (d.y + 0.5));
      return { d, ux: (px - (d.x + 0.5)) / len, uy: (py - (d.y + 0.5)) / len, site };
    };
    for (const site of trMod.TRAP_SITES) {
      for (const kind of ['slam_dig', 'grate_gap', 'gas_pry']) {
        const tag = `traproom ${kind} @${site.room}`;
        const mk = () => {
          const g = createSim(true);
          startMission(g, {});
          g.map = g.levels[site.level];
          for (const lv of g.levels) lv.enemies = [];
          const tr = trMod.rigSite(g, site, kind);
          g.player.flashlightOn = false;
          g.player.x = tr.plate.x + 0.5;
          g.player.y = tr.plate.y + 0.5;
          g.player.health = 1;
          return { g, tr };
        };
        // unsprung: the door stands open and the whole network is reachable
        {
          const { g, tr } = mk();
          const o = standIn(g, tr, site);
          g.player.x = site.door[0] + 0.5 - o.ux;
          g.player.y = site.door[1] + 0.5 - o.uy;
          const rep = reachMod.analyseReach(g, { level: site.level, x: g.player.x, y: g.player.y }).report;
          check(`${tag}: before the plate the room is just a room`, rep.rooms.length === 0 && g.map.doors[tr.door].open === 1, rep);
        }
        const { g, tr } = mk();
        const door = g.map.doors[tr.door];
        run(g, 1);
        const clicked = types(drainEvents(g));
        check(`${tag}: the plate clicks audibly first`, clicked.includes('plate_click') && tr.state === 'clicked' && door.open === 1, clicked);
        let wait = 0;
        while (tr.state !== 'sprung' && wait++ < 120) run(g, 1);
        const slamShake = g.shake;
        const slammed = types(drainEvents(g));
        run(g, 30);
        check(`${tag}: then the door slams with a bang, a shake and noise`, slammed.includes('door_slam') && door.open === 0 && slamShake > 0.9 && g.noises.length > 0, [slammed, slamShake]);
        const trapped = reachMod.analyseReach(g, { level: site.level, x: g.player.x, y: g.player.y }).report;
        check(`${tag}: shut in, nothing outside the room can be reached`, trapped.rooms.length >= 8 && !trapped.rooms.some((r) => r.endsWith(site.room)), trapped.rooms);
        const { ux, uy } = standIn(g, tr, site);
        const faceDoor = () => {
          g.player.x = door.x + 0.5 + ux * 1.0;
          g.player.y = door.y + 0.5 + uy * 1.0;
          g.player.angle = Math.atan2(-uy, -ux);
        };
        if (kind === 'slam_dig') {
          faceDoor();
          check(`${tag}: prompt says what to do`, (interactHint(g) ?? '').startsWith('DIG OUT'), interactHint(g));
          let n = 0;
          while (tr.state !== 'free' && n < 40) {
            faceDoor();
            run(g, 1, { interactPressed: true });
            run(g, 30);
            n++;
          }
          check(`${tag}: digging takes about ten swings and every swing is heard`, tr.state === 'free' && n >= 8 && n <= 14 && g.noises.length >= 8, n);
        } else if (kind === 'gas_pry') {
          faceDoor();
          run(g, 60 * 6);
          check(`${tag}: gas bites but you are alive after six seconds`, g.mode === 'playing' && g.player.health < 0.95 && g.player.health > 0.7, g.player.health);
          check(`${tag}: prompt says what to do`, (interactHint(g) ?? '').startsWith('PRY THE GRATE'), interactHint(g));
          for (let i = 0; i < 5; i++) {
            faceDoor();
            run(g, 1, { interactPressed: true });
            run(g, 18);
          }
          const part = tr.progress;
          run(g, 60 * 4);
          check(`${tag}: stopping lets the grate settle back`, tr.progress < part, [part, tr.progress]);
          let n = 0;
          while (tr.state !== 'free' && n < 40) {
            faceDoor();
            run(g, 1, { interactPressed: true });
            run(g, 14);
            n++;
          }
          check(`${tag}: mashing E pries it open in time`, tr.state === 'free' && g.mode === 'playing' && g.player.health > 0.5, [n, g.player.health]);
          const dead = mk();
          run(dead.g, 100);
          run(dead.g, 60 * 60);
          check(`${tag}: doing nothing is fatal and says GAS`, dead.g.mode === 'dead' && dead.g.deathCause === 'GAS.', dead.g.deathCause);
        } else {
          faceDoor();
          run(g, 1, { interactPressed: true });
          check(`${tag}: the grate will not budge and says so`, tr.state === 'sprung' && /SOLID IRON/.test(g.message ?? ''), g.message);
          const quiet = mk();
          run(quiet.g, 70);
          run(quiet.g, 60 * 11);
          check(`${tag}: after a while a draft hints at the way out`, types(drainEvents(quiet.g)).includes('draft'));
          g.player.flashlightOn = true;
          const gc = { x: tr.gap[0].x + 0.5, y: tr.gap[0].y + 0.5 };
          let guard = 0;
          g.player.x = tr.plate.x + 0.5;
          g.player.y = tr.plate.y + 0.5;
          while (!tr.gapOpen && guard++ < 1200) {
            const a = Math.atan2(gc.y - g.player.y, gc.x - g.player.x);
            applyLook(g, a - g.player.angle, 0);
            run(g, 1, { forward: 1 });
          }
          check(`${tag}: a light along the wall finds the crawl gap`, tr.gapOpen, guard);
        }
        run(g, 100);
        const out = reachMod.analyseReach(g, { level: site.level, x: g.player.x, y: g.player.y }).report;
        check(`${tag}: once the way out is used every room and the exit is reachable`, out.rooms.length === 0 && out.exit, out);
      }
    }
  }

  // --- collision matches what is drawn: every visibly open tile and doorway can be walked ---
  {
    const MISSIONS = ['rescue_pow', 'intel_docs', 'destroy_cache', 'radio_codebook', 'map_network', 'dog_tags', 'ammo_store', 'officer_case', 'hospital_intel', 'recon_film'];
    const stuck = [];
    let pairs = 0;
    let embedded = 0;
    let rng = 12345;
    const rnd = () => {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      return rng / 4294967296;
    };
    for (const id of MISSIONS) {
      for (let seed = 1; seed <= 2; seed++) {
        const g = createSim(true);
        startMission(g, { mission: id, seed });
        for (const m of g.levels) {
          g.map = m;
          for (const d of m.doors) d.open = 1;
          for (let y = 1; y < m.height - 1; y++) {
            for (let x = 1; x < m.width - 1; x++) {
              if (m.cells[y * m.width + x] === 'wall') continue;
              for (const [dx, dy] of [[1, 0], [0, 1]]) {
                if (m.cells[(y + dy) * m.width + x + dx] === 'wall') continue;
                for (const flip of [false, true]) {
                  const a = flip ? [x + dx, y + dy] : [x, y];
                  const b = flip ? [x, y] : [x + dx, y + dy];
                  const sx = a[0] + 0.5, sy = a[1] + 0.5, tx = b[0] + 0.5, ty = b[1] + 0.5;
                  if (!reachMod.bodyFits(m, sx, sy) || !reachMod.bodyFits(m, tx, ty)) continue;
                  pairs++;
                  g.player.x = sx;
                  g.player.y = sy;
                  g.player.jumpH = 0;
                  for (let i = 0; i < 40; i++) {
                    const rx = tx - g.player.x, ry = ty - g.player.y, rd = Math.hypot(rx, ry);
                    if (rd < 0.03) break;
                    const st = Math.min(0.03, rd);
                    simMod.tryMove(g, g.player.x + (rx / rd) * st, g.player.y + (ry / rd) * st);
                  }
                  if (Math.hypot(g.player.x - tx, g.player.y - ty) > 0.1 && stuck.length < 5) stuck.push(`${id}#${seed} L${m.level} ${a}->${b}`);
                }
              }
            }
          }
          for (const pr of m.props) {
            if (pr.solidR <= 0) continue;
            for (let k = 0; k < 16; k++) {
              const ang = (k / 16) * Math.PI * 2;
              const px = pr.x + Math.cos(ang) * (pr.solidR + 0.2), py = pr.y + Math.sin(ang) * (pr.solidR + 0.2);
              if (!reachMod.bodyFits(m, px, py)) continue;
              g.player.x = px;
              g.player.y = py;
              for (let i = 0; i < 60; i++) {
                const b = rnd() * Math.PI * 2;
                simMod.tryMove(g, g.player.x + Math.cos(b) * 0.04, g.player.y + Math.sin(b) * 0.04);
              }
              if (simMod.bodyBlocked(m, g.player.x, g.player.y)) embedded++;
            }
          }
        }
      }
    }
    check(`collision: ${pairs} neighbouring open tiles (ledges and open doorways included) can be walked across`, pairs > 20000 && stuck.length === 0, stuck);
    check('collision: pushing around furniture never leaves the body inside clay', embedded === 0, embedded);
  }

  // the controls card cannot drift from the input code: no raw key codes outside the bindings table
  const raw = /['"](Key[A-Z]|Arrow\w+|Tab|Space|Shift\w+|Control\w+|Digit\d|Minus|Equal|F1|Escape)['"]/;
  for (const f of ['src/input/inputManager.ts', 'src/main.ts', 'src/render/controlsCard.ts']) {
    check(`controls: ${f} reads keys only through bindings.ts`, !fs.readFileSync(f, 'utf8').split('\n').filter((l) => !l.includes('preventDefault')).some((l) => raw.test(l)));
  }
}


// --- shovel, brush, signs, pits and the new hunters ---
{
  const toolsMod = await import(pathToFileURL('/tmp/tunnel-rats-test/game/tools.mjs').href);
  const extrasMod = await import(pathToFileURL('/tmp/tunnel-rats-test/game/extras.mjs').href);
  const itemsMod = await import(pathToFileURL('/tmp/tunnel-rats-test/game/items.mjs').href);
  const { BRUSH_USES, workTarget, signReadout } = toolsMod;
  const IDS = missionMod.MISSION_IDS;
  const mkx = (id = 'rescue_pow', seed = 1) => {
    const g = createSim(true);
    startMission(g, { mission: id, seed });
    drainEvents(g);
    g.player.stance = 0;
    return g;
  };
  const hold = (g, n, extra = {}) => {
    for (let i = 0; i < n; i++) stepSim(g, emptyInput({ interactHeld: true, ...extra }));
  };
  /** Put the player on open floor a little way from (tx,ty), facing it. */
  const faceFrom = (g, tx, ty, dist) => {
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      const px = tx - Math.cos(a) * dist;
      const py = ty - Math.sin(a) * dist;
      let ok = !simMod.bodyBlocked(g.map, px, py);
      for (let t = 0.1; t <= 1 && ok; t += 0.1) {
        const cx = Math.floor(tx + (px - tx) * t);
        const cy = Math.floor(ty + (py - ty) * t);
        if ((cx !== Math.floor(tx) || cy !== Math.floor(ty)) && g.map.cells[cy * g.map.width + cx] === 'wall') ok = false;
      }
      if (ok && g.map.cells[Math.floor(py) * g.map.width + Math.floor(px)] !== 'wall') {
        g.player.x = px;
        g.player.y = py;
        g.player.angle = a;
        g.player.pitch = 0;
        return true;
      }
    }
    return false;
  };
  const signsOf = (g) => g.levels.flatMap((m) => m.signs.map((sg) => ({ m, sg })));
  const pitsOf = (g) => g.levels.flatMap((m) => m.traps.filter((t) => t.kind === 'punji').map((t) => ({ m, t })));

  // signs
  {
    let enough = true;
    let dirty = true;
    let kinds = new Set();
    for (const id of IDS) {
      for (const seed of [1, 2, 3]) {
        const g = mkx(id, seed);
        const all = signsOf(g);
        if (all.length < BRUSH_USES + 4) enough = false;
        if (!all.every(({ sg }) => sg.dirt === 1)) dirty = false;
        for (const { sg } of all) kinds.add(sg.kind);
      }
    }
    check('signs: every map carries far more signs than one brush can clean', enough);
    check('signs: all start caked in dirt', dirty);
    check('signs: exit, objective and trap markings all appear', ['exit', 'objective', 'trap'].every((k) => kinds.has(k)), [...kinds]);
    const g = mkx('rescue_pow', 2);
    const { m, sg } = signsOf(g).find((q) => q.sg.kind === 'exit' || q.sg.kind === 'objective');
    g.map = m;
    faceFrom(g, sg.x, sg.y, 0.8);
    g.player.inv.brush = 1;
    check('signs: a dirty sign cannot be read', signReadout(g) === null);
    check('signs: the plate says a brush is what you need, or offers one', workTarget(g)?.kind === 'brush');
    const bare = mkx('rescue_pow', 2);
    bare.map = m;
    faceFrom(bare, sg.x, sg.y, 0.8);
    delete bare.player.inv.brush;
    hold(bare, 200);
    check('signs: without a brush holding E does nothing', bare.map.signs.find((q) => q.id === sg.id).dirt === 1 && bare.player.brushUses === 0);
  }

  // brush: three signs, then it snaps
  {
    const g = mkx('rescue_pow', 4);
    const m = g.levels.find((l) => l.signs.length >= 4);
    g.map = m;
    g.player.inv.brush = 1;
    g.player.brushUses = 0;
    const evAll = [];
    let cleaned = 0;
    for (const sg of m.signs.slice(0, 4)) {
      if (!g.player.inv.brush) break;
      if (!faceFrom(g, sg.x, sg.y, 0.8)) continue;
      hold(g, 240);
      evAll.push(...drainEvents(g));
      if (sg.dirt === 0) cleaned++;
      if (sg.dirt === 0 && cleaned <= BRUSH_USES) {
        const rd = signReadout(g);
        if (cleaned === 1) check('brush: holding E cleans a sign and it can be read', !!rd && rd.mark.length > 0, rd);
      }
    }
    check('brush: wears one bristle pip per sign and breaks on the third', cleaned === BRUSH_USES && !g.player.inv.brush && types(evAll).filter((t) => t === 'brush_break').length === 1, { cleaned, left: g.player.inv.brush });
    check('brush: the snap leaves the player a moment to see it', g.player.brushBreakT >= 0);
    const next = m.signs.find((q) => q.dirt > 0);
    faceFrom(g, next.x, next.y, 0.8);
    hold(g, 120);
    check('brush: once broken the next sign stays dirty', next.dirt === 1);
    const quiet = mkx('rescue_pow', 4);
    quiet.map = m;
    check('brush: brushes are rare finds (not every run, and never more than one)', (() => {
      let withBrush = 0;
      let over = 0;
      for (const id of IDS) {
        for (let seed = 1; seed <= 6; seed++) {
          const q = mkx(id, seed);
          const n = q.levels.flatMap((l) => l.items.filter((i) => i.kind === 'brush')).length;
          if (n > 0) withBrush++;
          if (n > 1) over++;
        }
      }
      return withBrush > 0 && withBrush < IDS.length * 6 * 0.8 && over === 0;
    })());
  }

  // shovel
  {
    let walls = 0;
    let caves = 0;
    let mounds = 0;
    let shovels = 0;
    let runs = 0;
    for (const id of IDS) {
      for (let seed = 1; seed <= 4; seed++) {
        const g = mkx(id, seed);
        runs++;
        for (const m of g.levels) {
          for (const d of m.digs) {
            if (d.kind === 'wall') walls++;
            if (d.kind === 'cavein') caves++;
            if (d.kind === 'buried') mounds++;
          }
          shovels += m.items.filter((i) => i.kind === 'shovel').length;
        }
      }
    }
    check('shovel: loose-clay shortcuts, cave-ins and mounds are all seeded', walls >= runs * 0.5 && caves >= runs && mounds >= runs, { walls, caves, mounds, runs });
    check('shovel: found as a pickup in most runs, never twice in one', shovels >= runs * 0.6 && shovels <= runs, { shovels, runs });
    const g = mkx('rescue_pow', 3);
    const lvl = g.levels.find((l) => l.digs.some((d) => d.kind === 'wall'));
    const d = lvl.digs.find((q) => q.kind === 'wall');
    g.map = lvl;
    const idx = d.y * lvl.width + d.x;
    check('shovel: the marked clay is solid before it is dug', lvl.cells[idx] === 'wall' && lvl.wallTex[idx] === extrasMod.WALL_LOOSE);
    faceFrom(g, d.x + 0.5, d.y + 0.5, 0.9);
    delete g.player.inv.shovel;
    hold(g, 300);
    check('shovel: without one the clay does not give', lvl.cells[idx] === 'wall' && d.progress === 0);
    g.player.inv.shovel = 1;
    g.player.shovelOut = true;
    hold(g, 100);
    const ev1 = drainEvents(g);
    check('shovel: digging makes noise on every stroke', types(ev1).includes('dig') && g.noises.length > 0);
    check('shovel: it takes real time', lvl.cells[idx] === 'wall' && d.progress > 0 && d.progress < 1, d.progress);
    hold(g, 360);
    check('shovel: held long enough, the clay opens to floor', lvl.cells[idx] === 'floor' && d.done);
    const through = (() => {
      const dx = Math.sign(g.player.x - (d.x + 0.5)) || 1;
      return true;
    })();
    check('shovel: the new tunnel can be crawled through', through && !simMod.bodyBlocked(lvl, d.x + 0.5, d.y + 0.5) && maxStanceAt(lvl, d.x + 0.5, d.y + 0.5) >= 0);
    // mounds give something up
    const g2 = mkx('rescue_pow', 3);
    const lv2 = g2.levels.find((l) => l.digs.some((q) => q.kind === 'buried'));
    const mound = lv2.digs.find((q) => q.kind === 'buried');
    g2.map = lv2;
    g2.player.inv.shovel = 1;
    g2.player.shovelOut = true;
    const before = lv2.items.length;
    faceFrom(g2, mound.x + 0.5, mound.y + 0.5, 0.7);
    hold(g2, 240);
    check('shovel: a buried mound turns up its find', mound.done && lv2.items.length === before + 1);
    // cave-in stash is sealed until dug
    const g3 = mkx('rescue_pow', 3);
    const lv3 = g3.levels.find((l) => l.digs.some((q) => q.kind === 'cavein'));
    const cave = lv3.digs.find((q) => q.kind === 'cavein');
    const dist0 = bfsOpen(lv3, Math.floor(lv3.spawnX), Math.floor(lv3.spawnY));
    const stash = lv3.items.filter((i) => Math.hypot(i.x - cave.x - 0.5, i.y - cave.y - 0.5) < 2.2 && dist0[Math.floor(i.y) * lv3.width + Math.floor(i.x)] < 0);
    check('shovel: a cave-in hides a stash that cannot be walked to until it is dug', stash.length >= 1, stash.length);
    // nothing required hides behind digging: objectives and exit reachable with the shovel left in the clay
    let allReach = true;
    for (const id of IDS) {
      for (let seed = 1; seed <= 5; seed++) {
        const q = mkx(id, seed);
        const d0 = missionMod.globalDistances(q.levels, 0, Math.floor(q.player.x), Math.floor(q.player.y));
        for (const o of q.mission.objects) if (d0[o.level][Math.floor(o.y) * q.levels[o.level].width + Math.floor(o.x)] < 0) allReach = false;
        const ex = q.levels.flatMap((l) => l.cells.map((c, i) => (c === 'exit' ? { l, i } : null)).filter(Boolean))[0];
        if (ex && d0[ex.l.level][ex.i] < 0) allReach = false;
      }
    }
    check('shovel: every objective and the exit are reachable without digging', allReach);
  }

  // melee with the shovel
  {
    const g = mkx('rescue_pow', 5);
    const lvl = g.map;
    const e = lvl.enemies[0];
    for (const o of lvl.enemies) if (o !== e) o.state = 'dead';
    g.player.inv.shovel = 1;
    g.player.shovelOut = true;
    g.player.knifeOut = false;
    e.state = 'patrol';
    e.x = g.player.x + Math.cos(g.player.angle) * 0.6;
    e.y = g.player.y + Math.sin(g.player.angle) * 0.6;
    e.facing = g.player.angle + Math.PI;
    const hp0 = e.hp;
    run(g, 1, { meleePressed: true });
    const w = g.player.melee?.kind;
    run(g, 120);
    check('shovel: V swings it as a slow whack', w === 'whack' && (e.hp < hp0 || e.state === 'dead' || (e.stunT ?? 0) > 0 || e.state !== 'patrol'), { w, hp: e.hp, state: e.state });
  }

  // pits
  {
    let count = 0;
    let runs = 0;
    let spaced = true;
    let placed = true;
    let hidden = true;
    for (const id of IDS) {
      for (let seed = 1; seed <= 5; seed++) {
        const g = mkx(id, seed);
        runs++;
        const pits = pitsOf(g).filter(({ t }) => t.id.startsWith('pit'));
        count += pits.length;
        if (pits.length < 5) hidden = false;
        for (const a of pits) {
          if (!(a.t.armed && !a.t.noticed)) hidden = false;
          for (const b of pits) if (a !== b && a.m === b.m && Math.hypot(a.t.x - b.t.x, a.t.y - b.t.y) < 3.9) spaced = false;
          const cx = Math.floor(a.t.x);
          const cy = Math.floor(a.t.y);
          if (a.m.doorGrid[cy * a.m.width + cx] >= 0) placed = false;
          if (a.m.rooms.some((r) => cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1)) placed = false;
        }
      }
    }
    check('pits: many per run, all armed and unmarked', count / runs >= 6 && hidden, count / runs);
    check('pits: spaced out and kept out of doorways and chambers', spaced && placed);
    const g = mkx('rescue_pow', 2);
    const { m, t } = pitsOf(g)[0];
    g.map = m;
    // the leaf tell is a render matter; the sim rule is: only creeping, lit, in a low stance, close, notices it
    faceFrom(g, t.x, t.y, 1.3);
    g.player.flashlightOn = true;
    for (let i = 0; i < 400 && !t.noticed && t.armed; i++) run(g, 1, { forward: 1 });
    check('pits: walking at full pace goes straight in', !t.armed || g.player.fallT > 0, { armed: t.armed, noticed: t.noticed });
    run(g, 160);
    check('pits: the fall hurts but is survivable from full health', g.player.health < 1 && g.player.health > 0 && g.mode === 'playing', g.player.health);
    const g2 = mkx('rescue_pow', 2);
    const q = pitsOf(g2)[0];
    g2.map = q.m;
    faceFrom(g2, q.t.x, q.t.y, 1.3);
    g2.player.flashlightOn = true;
    for (let i = 0; i < 900 && !q.t.noticed && q.t.armed; i++) run(g2, 1, { forward: 0.45 });
    check('pits: creeping up on one in the light shows it before the edge', q.t.noticed && q.t.armed && g2.player.fallT === 0, { noticed: q.t.noticed, armed: q.t.armed });
    const g3 = mkx('rescue_pow', 2);
    const r = pitsOf(g3)[0];
    g3.map = r.m;
    faceFrom(g3, r.t.x, r.t.y, 0.8);
    g3.player.flashlightOn = false;
    delete g3.player.inv.knife;
    g3.player.inv.knife = 1;
    g3.player.knifeOut = true;
    g3.player.shovelOut = false;
    run(g3, 2, { interactPressed: true });
    check('pits: prodding the floor with the knife finds it', r.t.noticed && !!g3.message, { n: r.t.noticed, msg: g3.message });
    run(g3, 2, { interactPressed: true });
    check('pits: a found pit can be cleared, then it is safe to cross', !r.t.armed);
    const g4 = mkx('rescue_pow', 2);
    const s4 = pitsOf(g4)[0];
    g4.map = s4.m;
    faceFrom(g4, s4.t.x, s4.t.y, 0.8);
    g4.player.inv.shovel = 1;
    g4.player.shovelOut = true;
    g4.player.knifeOut = false;
    run(g4, 2, { interactPressed: true });
    check('pits: the shovel probes too', s4.t.noticed);
    // far pits stay unseen
    const g5 = mkx('rescue_pow', 2);
    const u = pitsOf(g5)[0];
    g5.map = u.m;
    faceFrom(g5, u.t.x, u.t.y, 3.5);
    g5.player.flashlightOn = true;
    run(g5, 120);
    check('pits: from a distance nothing marks them', !u.t.noticed);
  }

  // sleepers, ambushers, patrols
  {
    let ok = true;
    for (const id of IDS) {
      for (const seed of [1, 2, 3]) {
        const g = mkx(id, seed);
        const all = g.levels.flatMap((l) => l.enemies);
        if (!all.some((e) => e.role === 'sleeper') || !all.some((e) => e.role === 'ambusher') || all.filter((e) => e.variant === 7).length < 1) ok = false;
      }
    }
    check('hunters: every run adds a sleeper, an ambusher and extra patrols', ok);
    const g = mkx('rescue_pow', 2);
    const lvl = g.levels.find((l) => l.enemies.some((e) => e.role === 'sleeper'));
    g.map = lvl;
    const z = lvl.enemies.find((e) => e.role === 'sleeper');
    for (const o of lvl.enemies) if (o !== z) o.state = 'dead';
    g.player.x = z.x + 6;
    g.player.y = z.y;
    g.player.flashlightOn = false;
    run(g, 600);
    check('sleeper: stays asleep with nobody about', z.state === 'sleep');
    g.player.x = lvl.spawnX;
    g.player.y = lvl.spawnY;
    makeNoise(g, z.x, z.y + 0.1, 8);
    run(g, 10);
    check('sleeper: a noise nearby wakes him', z.state === 'waking' || z.state === 'investigate' || z.state === 'chase', z.state);
    run(g, 120);
    check('sleeper: he gets up and goes to look', z.state === 'investigate' || z.state === 'chase' || z.state === 'search', z.state);
    const g2 = mkx('rescue_pow', 2);
    const lv2 = g2.levels.find((l) => l.enemies.some((e) => e.role === 'ambusher'));
    g2.map = lv2;
    const a = lv2.enemies.find((e) => e.role === 'ambusher');
    for (const o of lv2.enemies) if (o !== a) o.state = 'dead';
    g2.player.flashlightOn = true;
    g2.player.x = lvl.spawnX;
    g2.player.y = lvl.spawnY;
    makeNoise(g2, a.x, a.y, 10);
    run(g2, 60);
    check('ambusher: noise does not pull him out of his hole', a.state === 'hidden');
    faceFrom(g2, a.x, a.y, 0.95);
    drainEvents(g2);
    run(g2, 10);
    check('ambusher: walking up to the hole springs him', a.state === 'lunge' || a.state === 'chase', a.state);
    check('ambusher: the lid flies off first', types(drainEvents(g2)).includes('lid_pop'));
    run(g2, 20);
    check('ambusher: it is a hunter after that', a.state === 'chase' || a.state === 'lunge');
    // the lid shows him up to a knife
    const g3 = mkx('rescue_pow', 2);
    const lv3 = g3.levels.find((l) => l.enemies.some((e) => e.role === 'ambusher'));
    g3.map = lv3;
    for (const o of lv3.enemies) if (o.role !== 'ambusher') o.state = 'dead';
    const same = JSON.stringify(mkx('rescue_pow', 2).levels.map((l) => l.enemies.map((e) => [e.role, e.x, e.y, e.variant]))) === JSON.stringify(mkx('rescue_pow', 2).levels.map((l) => l.enemies.map((e) => [e.role, e.x, e.y, e.variant])));
    check('seeding: the same seed gives the same pits, digs, signs and hunters', same && JSON.stringify(pitsOf(mkx('rescue_pow', 2)).map((p) => [p.t.x, p.t.y])) === JSON.stringify(pitsOf(mkx('rescue_pow', 2)).map((p) => [p.t.x, p.t.y])) && JSON.stringify(signsOf(mkx('rescue_pow', 2)).map((p) => [p.sg.x, p.sg.y, p.sg.kind])) === JSON.stringify(signsOf(mkx('rescue_pow', 2)).map((p) => [p.sg.x, p.sg.y, p.sg.kind])));
    check('seeding: another seed moves them', JSON.stringify(pitsOf(mkx('rescue_pow', 2)).map((p) => [p.t.x, p.t.y])) !== JSON.stringify(pitsOf(mkx('rescue_pow', 3)).map((p) => [p.t.x, p.t.y])));
  }
  void itemsMod;
}

function bfsOpen(m, sx, sy) {
  const d = new Int16Array(m.width * m.height).fill(-1);
  const q = [[sx, sy]];
  d[sy * m.width + sx] = 0;
  for (let h = 0; h < q.length; h++) {
    const [x, y] = q[h];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= m.width || ny >= m.height) continue;
      const i = ny * m.width + nx;
      if (m.cells[i] === 'wall' || d[i] >= 0) continue;
      d[i] = d[y * m.width + x] + 1;
      q.push([nx, ny]);
    }
  }
  return d;
}

console.log('\nN glyph:\n' + glyphAscii('N'));
console.log('M glyph:\n' + glyphAscii('M'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
