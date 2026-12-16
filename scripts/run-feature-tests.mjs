// Tests for the switches, digging, water, shafts, maps, marks, crafting and the non-Euclid layout.
import { pathToFileURL } from 'node:url';

const load = (p) => import(pathToFileURL(`/tmp/tunnel-rats-test/${p}.mjs`).href);
const sim = await load('game/sim');
const missions = await load('game/missions');
const items = await load('game/items');
const maps = await load('game/maps');
const craftMod = await load('game/craft');
const terrain = await load('game/terrain');
const portals = await load('game/portals');
const { createSim, startMission, stepSim, drainEvents, castRay } = sim;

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

const input = (over = {}) => ({
  forward: 0, strafe: 0, turn: 0, lookDelta: 0, flashlightPressed: false, firePressed: false,
  interactPressed: false, startPressed: false, mutePressed: false, ...over,
});

function mk(id = 'rescue_pow', seed = 1, options = {}) {
  const g = createSim(true);
  g.options = { layout: 'normal', enemies: true, ...options };
  startMission(g, { mission: id, seed });
  drainEvents(g);
  g.player.stance = 0;
  return g;
}

/** Stand on a floor cell that has a plain diggable wall to its east, facing it. */
function faceWall(g, want) {
  const m = g.map;
  for (let y = 2; y < m.height - 2; y++) {
    for (let x = 2; x < m.width - 3; x++) {
      const i = y * m.width + x;
      if (m.cells[i] !== 'floor' || m.doorGrid[i] >= 0) continue;
      if (!terrain.diggable(m, x + 1, y)) continue;
      if (want && !want(m, x + 1, y)) continue;
      g.player.x = x + 0.5;
      g.player.y = y + 0.5;
      g.player.angle = 0;
      g.player.pitch = 0;
      return { x: x + 1, y };
    }
  }
  return null;
}
const hold = (g, n, extra = {}) => {
  for (let i = 0; i < n; i++) stepSim(g, input({ interactHeld: true, ...extra }));
};

// --- enemies switch ---
{
  const ids = missions.MISSION_IDS;
  let allZero = true;
  let trapsKept = true;
  for (const id of ids) {
    const on = mk(id, 3);
    const off = mk(id, 3, { enemies: false });
    if (off.levels.some((m) => m.enemies.length > 0)) allZero = false;
    const tn = on.levels.reduce((a, m) => a + m.traps.length, 0);
    const tf = off.levels.reduce((a, m) => a + m.traps.length, 0);
    if (tf !== tn || tn === 0) trapsKept = false;
  }
  check('enemies off: no enemies in any mission', allZero);
  check('enemies off: traps stay', trapsKept);
  check('enemies on: still has enemies', mk('rescue_pow', 3).levels.some((m) => m.enemies.length > 0));
  const run = mk('rescue_pow', 3, { enemies: false });
  for (let i = 0; i < 120; i++) stepSim(run, input());
  check('enemies off: the sim runs without hunters', run.mode === 'playing' && run.levels.every((m) => m.enemies.length === 0));
}

// --- digging a wall ---
{
  const g = mk('rescue_pow', 2);
  g.player.inv.shovel = 1;
  const w = faceWall(g, (m, x, y) => !m.hard[y * m.width + x]);
  check('dig: found a plain wall to dig', !!w);
  const i = w.y * g.map.width + w.x;
  check('dig: wall starts solid', g.map.cells[i] === 'wall');
  hold(g, 60 * 3);
  check('dig: not through after 3 s', g.map.cells[i] === 'wall');
  hold(g, 60 * 7);
  check('dig: through after 10 s', g.map.cells[i] === 'floor', g.map.digs.find((d) => d.x === w.x && d.y === w.y));
}

// --- hard clay needs water ---
{
  const g = mk('rescue_pow', 2);
  g.player.inv.shovel = 1;
  const w = faceWall(g, () => true);
  const m = g.map;
  const i = w.y * m.width + w.x;
  m.hard[i] = 1;
  m.wallTex[i] = 14;
  hold(g, 60 * 14);
  check('water: dry hard clay does not give', m.cells[i] === 'wall');
  g.player.inv.canteen = 1;
  g.player.water = 3;
  stepSim(g, input({ pourPressed: true }));
  check('water: pouring wets the wall', (m.wet[i] & 1) === 1 && g.player.water === 2, [m.wet[i], g.player.water]);
  check('water: the wet cell is logged for co-op', m.wetLog.includes(i * 4 + 1));
  hold(g, 60 * 12);
  check('water: wet hard clay digs through', m.cells[i] === 'floor');
}

// --- ceiling to the surface, ladder ---
{
  const g = mk('rescue_pow', 2);
  g.player.inv.shovel = 1;
  const m = g.map;
  const sp = { x: Math.floor(g.player.x), y: Math.floor(g.player.y) };
  m.hardCeil[sp.y * m.width + sp.x] = 0;
  const key = Object.keys(g.map).length;
  void key;
  g.player.pitch = 0.38;
  hold(g, 60 * 13, { pitchDelta: 0 });
  check('ceiling: digging up opens a shaft', m.shafts.some((s) => s.x === sp.x && s.y === sp.y), m.shafts);
  const sh = m.shafts.find((s) => s.x === sp.x && s.y === sp.y);
  g.player.x = sp.x + 0.5;
  g.player.y = sp.y + 0.5;
  g.player.pitch = 0;
  stepSim(g, input({ interactPressed: true }));
  check('ladder: no ladder, no climb', !sh.ladder && g.player.climbDir === 0);
  g.player.inv.ladder = 1;
  stepSim(g, input({ interactPressed: true }));
  check('ladder: set in the shaft', sh.ladder === true && !g.player.inv.ladder);
  stepSim(g, input({ interactPressed: true }));
  check('ladder: E starts a climb', g.player.climbDir === 1);
  for (let i = 0; i < 60 * 4; i++) stepSim(g, input());
  check('ladder: the climb ends at the surface or back down', g.player.climbDir !== 1);
}

// --- tap hints ---
{
  const g = mk('rescue_pow', 4);
  const m = g.map;
  const nb = (i) => [i - 1, i + 1, i - m.width, i + m.width].some((j) => m.cells[j] === 'floor');
  const sec = m.secrets.findIndex((v, i) => v === 1 && m.cells[i] === 'wall' && nb(i));
  check('hints: a secret wall opens onto a tunnel', sec >= 0);
  if (sec >= 0) {
    const sx = sec % m.width;
    const sy = Math.floor(sec / m.width);
    for (const [dx, dy, a] of [[-1, 0, 0], [1, 0, Math.PI], [0, -1, Math.PI / 2], [0, 1, -Math.PI / 2]]) {
      const nx = sx + dx;
      const ny = sy + dy;
      if (m.cells[ny * m.width + nx] === 'floor') {
        g.player.x = nx + 0.5;
        g.player.y = ny + 0.5;
        g.player.angle = a;
        g.player.pitch = 0;
        break;
      }
    }
    stepSim(g, input({ interactPressed: true }));
    const ev = drainEvents(g);
    check('hints: tapping a secret rings hollow', ev.some((e) => e.type === 'tap' && e.hollow), ev.map((e) => e.type));
  }
}

// --- light ---
{
  const g = mk('rescue_pow', 2);
  const hooks = { push: () => {}, say: () => {} };
  const l0 = g.player.lightLevel;
  items.grantItem(g, 'bulb', 1, 1, hooks);
  check('light: a bulb adds one level', g.player.lightLevel === l0 + 1);
  items.grantItem(g, 'lamp', 1, 1, hooks);
  check('light: a flashlight adds two', g.player.lightLevel === Math.min(items.LIGHT_MAX, l0 + 3));
  for (let i = 0; i < 6; i++) items.grantItem(g, 'bulb', 1, 1, hooks);
  check('light: capped', g.player.lightLevel === items.LIGHT_MAX);
}

// --- maps, crafting, marks ---
{
  const g = mk('rescue_pow', 2);
  const p = g.player;
  const ri = (id) => craftMod.RECIPES.findIndex((r) => r.id === id);
  const hooks = { push: () => {}, say: () => {} };
  check('craft: the new recipes exist', ['ladder', 'canteen', 'bucket', 'torch', 'bandage', 'map', 'combine', 'brace', 'kit'].every((id) => ri(id) >= 0) && craftMod.RECIPES.length >= 10);
  p.inv.parchment = 3;
  check('craft: a map needs 4 parchment', craftMod.craft(g, ri('map'), hooks) === false && p.sheets.length === 0);
  p.inv.parchment = 4;
  check('craft: 4 parchment make a live map', craftMod.craft(g, ri('map'), hooks) === true && p.sheets.length === 1 && p.sheets[0].live && !p.inv.parchment);
  const sheet = p.sheets[0];
  const covered = (s) => s.cover.reduce((a, c) => a + c.reduce((b, v) => b + v, 0), 0);
  const c0 = covered(sheet);
  p.x += 0;
  maps.updateSeen(g);
  check('map: exploring fills the live sheet', covered(sheet) > 0 && covered(sheet) >= c0);
  const found = maps.foundSheet(g, 5);
  check('map: a found sheet is partly filled', covered(found) > 0 && covered(found) < g.levels.reduce((a, m) => a + m.width * m.height, 0) * 0.9);
  maps.addSheet(p, found);
  const before = [covered(sheet), covered(found)];
  const ok = craftMod.craft(g, ri('combine'), hooks);
  check('craft: two maps combine into one', ok && p.sheets.length === 1 && p.inv.map === 1, [p.sheets.length, p.inv.map]);
  check('craft: the combined sheet holds both areas', covered(p.sheets[0]) >= Math.max(...before));
  p.inv.charcoal = 1;
  const text = maps.placeMark(g, p.sheets[0], 'trap');
  check('marks: a mark is placed at the player', p.sheets[0].marks.length === 1 && /TRAP/.test(text), text);
  const mk0 = p.sheets[0].marks[0];
  check('marks: stored on the right level and position', mk0.level === g.map.level && Math.abs(mk0.x - p.x) < 0.3);
  const other = maps.emptySheet(g.levels, false);
  const merged = maps.mergeSheets(p.sheets[0], other);
  check('marks: they survive a merge', merged.marks.length === 1);
  check('marks: erase removes it', maps.eraseMark(g, p.sheets[0]) && p.sheets[0].marks.length === 0);
  for (let i = 0; i < maps.MARK_LIMIT + 5; i++) {
    p.x += 1.1;
    maps.placeMark(g, p.sheets[0], 'sign');
  }
  check('marks: capped per sheet', p.sheets[0].marks.length <= maps.MARK_LIMIT);
}

// --- recipes that need a well, ingredients exist in the world ---
{
  const found = new Set();
  for (let seed = 1; seed < 6; seed++) {
    const g = mk('rescue_pow', seed);
    for (const m of g.levels) for (const it of m.items) found.add(it.kind);
  }
  check('supplies: parts are scattered', ['bamboo', 'vine', 'cloth', 'stick', 'parchment', 'bulb'].every((k) => found.has(k)), [...found]);
}

// --- non-Euclid layout ---
{
  const sig = (g) => JSON.stringify(g.levels.map((m) => m.portals.map((q) => [q.x, q.y, q.turn, q.t])));
  const a = mk('rescue_pow', 7, { layout: 'twisted' });
  const b = mk('rescue_pow', 7, { layout: 'twisted' });
  check('twisted: portals are made and deterministic', a.levels.some((m) => m.portals.length > 0) && sig(a) === sig(b));
  check('normal: no portals', mk('rescue_pow', 7).levels.every((m) => m.portals.length === 0));
  let solvable = true;
  let tried = 0;
  for (const id of missions.MISSION_IDS) {
    for (const seed of [1, 2, 3]) {
      const g = mk(id, seed, { layout: 'twisted' });
      tried++;
      const m = g.levels[0];
      const seen = portals.reachWithPortals(m, Math.floor(m.spawnX), Math.floor(m.spawnY));
      const real = (() => {
        const d = new Uint8Array(m.width * m.height);
        const q = [Math.floor(m.spawnY) * m.width + Math.floor(m.spawnX)];
        d[q[0]] = 1;
        for (let h = 0; h < q.length; h++) {
          const c = q[h];
          for (const n of [c + 1, c - 1, c + m.width, c - m.width]) if (n >= 0 && n < d.length && !d[n] && m.cells[n] !== 'wall') { d[n] = 1; q.push(n); }
        }
        return d;
      })();
      for (let i = 0; i < real.length; i++) if (real[i] && !seen[i]) solvable = false;
      const ex = g.levels.flatMap((l) => l.cells.map((c, i) => (c === 'exit' ? i : -1)).filter((i) => i >= 0));
      void ex;
    }
  }
  check(`twisted: every walkable cell stays reachable (${tried} layouts)`, solvable);
  const g = mk('rescue_pow', 7, { layout: 'twisted' });
  const lv = g.levels.findIndex((m) => m.portals.length > 0);
  const m = g.levels[lv];
  g.map = m;
  const pt = m.portals[0];
  let stand = null;
  for (const [dx, dy, a] of [[-1, 0, 0], [1, 0, Math.PI], [0, -1, Math.PI / 2], [0, 1, -Math.PI / 2]]) {
    if (m.cells[(pt.y + dy) * m.width + pt.x + dx] === 'floor') stand = { x: pt.x + dx + 0.5, y: pt.y + dy + 0.5, a };
  }
  check('twisted: a portal sits at the end of an open corridor', !!stand);
  if (stand) {
    g.player.x = stand.x;
    g.player.y = stand.y;
    g.player.angle = stand.a;
    const hit = castRay(g, stand.a, 30);
    check('twisted: a ray through the link reports a segment', Array.isArray(hit.segs) && hit.segs.length >= 1);
    check('twisted: the ray lands on a real wall elsewhere', m.cells[hit.mapY * m.width + hit.mapX] === 'wall' && !(hit.mapX === pt.x && hit.mapY === pt.y));
    for (let i = 0; i < 60 * 3; i++) stepSim(g, input({ forward: 1 }));
    const far = Math.hypot(g.player.x - stand.x, g.player.y - stand.y);
    check('twisted: walking into the link comes out somewhere else', far > 4 || g.player.angle !== stand.a, [far, g.player.angle, stand.a]);
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
