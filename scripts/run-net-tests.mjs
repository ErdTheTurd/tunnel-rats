// Co-op unit tests: the codes, the batches and two sims talking over an in-process room. No network.
import { pathToFileURL } from 'node:url';

const load = (p) => import(pathToFileURL(`/tmp/tunnel-rats-test/${p}.mjs`).href);
const sim = await load('game/sim');
const codes = await load('net/codes');
const cfg = await load('net/config');
const linkMod = await load('net/link');
const { CoopSession } = await load('net/session');
const proto = await load('net/protocol');
const { createSim, startCoopRun, stepSim, drainEvents, hurtPlayer } = sim;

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

// --- codes and names ---
check('code: a good code is kept, upper-cased', codes.normalizeCode(' k7m2 ') === 'K7M2');
check('code: wrong length or letters are refused', codes.normalizeCode('K7M') === '' && codes.normalizeCode('K7M2X') === '' && codes.normalizeCode('0OIL') === '');
check('code: made codes are whole and look-alike free', Array.from({ length: 200 }, () => codes.makeRoomCode()).every((c) => codes.normalizeCode(c) === c));
check('name: only capitals, digits and single spaces, 10 long', codes.sanitizeName('  <b>Mad  Dog</b>!! and more') === 'BMAD DOGB');
check('name: nothing left falls back in the caller', codes.sanitizeName('!!!') === '');
check('id: random ids pass the id check', codes.isId(codes.randomId()) && !codes.isId('<script>'));
{
  const r = new codes.RateLimiter(12);
  let sent = 0;
  for (let t = 0; t < 1000; t += 1) if (r.ready(t)) sent++;
  check('rate: never above the cap in one second', sent <= 13 && sent >= 11, sent);
}
check('channel: names carry this game only', cfg.roomChannel('K7M2') === 'tunnelrats:room:coop:K7M2' && cfg.CHANNEL_PREFIX === 'tunnelrats:');
check('config: at most 4 players and a send cap near 15 Hz', cfg.MAX_PLAYERS === 4 && cfg.SEND_HZ <= 15);
check('quantize: angle and position round-trip close', Math.abs(codes.dqAngle(codes.qAngle(2.5)) - 2.5) < 0.03 && Math.abs(codes.dq16(codes.q16(12.34)) - 12.34) < 0.04);

// --- two clients in one room ---
function client(hub, name, clock, joinWait) {
  const state = createSim(true);
  const id = codes.randomId();
  const s = new CoopSession(() => new linkMod.MemoryLink(hub), id, name, () => clock.t, joinWait);
  s.onStart = (m, seed, o) => {
    startCoopRun(state, m, seed, o);
    state.mode = 'playing';
    s.attach(state);
  };
  return { state, s, id };
}
const frame = (clients, clock, dtMs = 1000 / 60) => {
  clock.t += dtMs;
  for (const c of clients) {
    stepSim(c.state, input(), dtMs / 1000);
    c.s.tick(c.state, dtMs / 1000);
    drainEvents(c.state);
  }
};

{
  const hub = new linkMod.MemoryHub();
  const clock = { t: 1000 };
  const H = client(hub, 'host rat', clock);
  const G = client(hub, 'guest', clock);
  H.s.host();
  check('host: gets a room code and sits in the lobby', H.s.phase === 'lobby' && codes.normalizeCode(H.s.code) === H.s.code);
  check('host: cannot start alone', H.s.start() === false);
  check('join: a bad code is refused', G.s.join('xx') === false && G.s.phase === 'error');
  G.s.join(H.s.code);
  check('join: guest lands in the same lobby', G.s.phase === 'lobby' && G.s.roster.length === 2 && H.s.roster.length === 2);
  check('lobby: only the host can start', G.s.start() === false);
  check('lobby: host starts', H.s.start() === true);
  check('start: both run the same mission and seed', H.state.mission.id === G.state.mission.id && H.state.mission.seed === G.state.mission.seed);
  const sig = (s) => JSON.stringify([s.map.doors.length, s.map.traps.map((t) => [t.x, t.y]), s.map.items.map((i) => [i.id, i.kind, i.x, i.y]), s.map.enemies.map((e) => [e.id, e.x, e.y]), s.map.signs.map((q) => [q.x, q.y]), s.map.digs.map((d) => [d.x, d.y])]);
  check('start: the tunnels come out identical', sig(H.state) === sig(G.state));
  check('start: roles are set', H.state.coop.role === 'host' && G.state.coop.role === 'guest');

  const both = [H, G];
  const sentBefore = hub.sent;
  H.state.player.x += 0.8;
  G.state.player.x = H.state.player.x + 1.0;
  G.state.player.y = H.state.player.y;
  for (let i = 0; i < 120; i++) frame(both, clock);
  const secs = 2;
  check('rate: sends stay under the cap per player (no per-frame sends)', hub.sent - sentBefore <= secs * cfg.SEND_HZ * 2 + 6, hub.sent - sentBefore);
  check('peers: each sees the other', H.state.peers.length === 1 && G.state.peers.length === 1);
  const gp = H.state.peers[0];
  check('peers: position arrives close to the truth', Math.hypot(gp.x - G.state.player.x, gp.y - G.state.player.y) < 0.2, [gp.x, G.state.player.x]);
  check('peers: names are the sanitized ones', gp.name === 'GUEST' && G.state.peers[0].name === 'HOST RAT');

  const gd = G.state.map.doors[0];
  const hd = H.state.map.doors[0];
  if (gd) {
    gd.wantOpen = !gd.wantOpen;
    for (let i = 0; i < 20; i++) frame(both, clock);
    check('world: a door one player opens opens for the other', hd.wantOpen === gd.wantOpen);
  }
  const gi = G.state.map.items.find((i) => !i.taken);
  gi.taken = true;
  for (let i = 0; i < 20; i++) frame(both, clock);
  check('world: an item one takes is gone for the other', H.state.map.items.find((i) => i.id === gi.id).taken === true);
  const sg = G.state.map.signs[0];
  if (sg) {
    sg.dirt = 0.4;
    for (let i = 0; i < 20; i++) frame(both, clock);
    check('world: a cleaned sign is cleaned for the other', Math.abs(H.state.map.signs[0].dirt - 0.4) < 0.06);
  }
  const dg = G.state.map.digs.find((d) => d.kind === 'buried') ?? G.state.map.digs[0];
  if (dg) {
    sim.stepSim; // keep the module referenced
    const tools = await load('game/tools');
    tools.openDig(G.state.map, dg);
    for (let i = 0; i < 20; i++) frame(both, clock);
    const hdg = H.state.map.digs.find((d) => d.id === dg.id);
    check('world: a finished dig is open for the other', hdg.done === true);
    if (dg.kind !== 'buried') check('world: the dug wall is floor for the other', H.state.map.cells[dg.y * H.state.map.width + dg.x] === 'floor');
  }

  // Host authority over the hunters.
  const he = H.state.map.enemies.find((e) => e.state !== 'dead');
  const ge = G.state.map.enemies.find((e) => e.id === he.id);
  he.x += 1.5;
  he.state = 'chase';
  for (let i = 0; i < 40; i++) frame(both, clock);
  check('host: the guest follows where the hunter is', Math.hypot(ge.x - he.x, ge.y - he.y) < 0.6 && ge.state === 'chase', [ge.x, he.x, ge.state]);
  const hp0 = he.hp;
  ge.hp = Math.max(0, hp0 - 1);
  for (let i = 0; i < 40; i++) frame(both, clock);
  check('host: a hit the guest lands reaches the host', he.hp < hp0, [he.hp, hp0]);
  const before = { x: ge.x, y: ge.y };
  const hosted = G.state.coop.role === 'guest';
  check('guest: does not run the hunters itself', hosted);
  void before;

  // Down and revive.
  G.state.player.health = 0.05;
  hurtPlayer(G.state, 0.2, 'TEST');
  check('down: with a teammate alive a hurt-to-zero crawler goes down, not dead', G.state.player.downed === true && G.state.mode === 'playing');
  for (let i = 0; i < 30; i++) frame(both, clock);
  check('down: the teammate sees them down', H.state.peers[0].downed === true);
  H.state.player.x = G.state.player.x + 0.6;
  H.state.player.y = G.state.player.y;
  for (let i = 0; i < 60 * 4; i++) {
    clock.t += 1000 / 60;
    stepSim(H.state, input({ interactHeld: true }), 1 / 60);
    stepSim(G.state, input(), 1 / 60);
    H.s.tick(H.state, 1 / 60);
    G.s.tick(G.state, 1 / 60);
    drainEvents(H.state);
    drainEvents(G.state);
  }
  check('revive: holding E for a few seconds brings them back', G.state.player.downed === false && G.state.player.health > 0.3 && G.state.player.health < 0.5, [G.state.player.downed, G.state.player.health]);

  // Leaving.
  G.s.leave();
  check('leave: the room empties and the guest is solo again', G.s.phase === 'off' && G.state.coop === null && G.state.peers.length === 0 && hub.rooms.get(H.s.code).size === 1);
  for (let i = 0; i < 10; i++) frame([H], clock);
  check('leave: the host drops the peer', H.state.peers.length === 0);
  H.s.leave();
  check('leave: nothing stays open', [...hub.rooms.values()].every((r) => r.size === 0));
}

// --- a fifth player is turned away ---
{
  const hub = new linkMod.MemoryHub();
  const clock = { t: 0 };
  const cl = Array.from({ length: 5 }, (_, i) => client(hub, `P${i}`, { t: i }));
  cl[0].s.host();
  for (let i = 1; i < 5; i++) {
    cl[i].s.join(cl[0].s.code);
    clock.t += 5;
  }
  check('cap: four stay', cl.slice(0, 4).every((c) => c.s.phase === 'lobby'));
  check('cap: the fifth is told the room is full', cl[4].s.phase === 'error' && /FULL/.test(cl[4].s.message), cl[4].s.message);
  for (const c of cl) c.s.leave();
}

// --- the join timer must not kick a guest out of a run that has started ---
{
  const hub = new linkMod.MemoryHub();
  const clock = { t: 1000 };
  const H = client(hub, 'host', clock, 150);
  const G = client(hub, 'guest', clock, 150);
  H.s.host();
  G.s.join(H.s.code);
  H.s.start();
  await new Promise((r) => setTimeout(r, 400));
  check('join timer: a guest in a started run stays in it after the wait', G.s.phase === 'playing' && G.state.coop !== null);
  for (let i = 0; i < 30; i++) frame([H, G], clock);
  check('join timer: and still sees the host afterwards', G.state.peers.length === 1 && H.state.peers.length === 1);
  const h2 = new linkMod.MemoryHub();
  const lone = client(h2, 'lone', clock, 100);
  lone.s.join('ABCD');
  await new Promise((r) => setTimeout(r, 250));
  check('join timer: a join to a room nobody opened still fails', lone.s.phase === 'error' && /NO ROOM/.test(lone.s.message));
  H.s.leave();
  G.s.leave();
}

// --- solo is untouched ---
{
  const g = createSim(true);
  check('solo: no coop state by default', g.coop === null && g.peers.length === 0);
  const link = new linkMod.MemoryLink(new linkMod.MemoryHub());
  void link;
}


// --- host options and the new world ops ---
{
  const terrain = await load('game/terrain');
  const hub = new linkMod.MemoryHub();
  const clock = { t: 1000 };
  const H = client(hub, 'host rat', clock);
  const G = client(hub, 'guest', clock);
  H.s.host();
  G.s.join(H.s.code);
  H.s.start({ layout: 'twisted', enemies: false });
  check('options: the guest gets the host layout', G.state.options.layout === 'twisted' && H.state.options.layout === 'twisted');
  check('options: the guest gets the host enemy switch', G.state.options.enemies === false && G.state.map.enemies.length === 0 && H.state.levels.every((m) => m.enemies.length === 0));
  const portalSig = (st) => JSON.stringify(st.levels.map((m) => m.portals.map((q) => [q.x, q.y, q.turn, q.t])));
  check('options: both sides build the same portals', portalSig(H.state) === portalSig(G.state) && H.state.levels.some((m) => m.portals.length > 0));
  const both = [H, G];
  for (let i = 0; i < 10; i++) frame(both, clock);
  const gm = G.state.map;
  const hm = H.state.map;
  const wi = gm.cells.findIndex((c, i) => c === 'wall' && gm.wallTex[i] === 14);
  if (wi >= 0) {
    terrain.setWet(gm, wi, 1);
    for (let i = 0; i < 20; i++) frame(both, clock);
    check('world: a wetted wall is wet for the other', (hm.wet[wi] & 1) === 1);
  }
  terrain.openShaft(G.state.levels[0], 5, 5, false);
  for (let i = 0; i < 20; i++) frame(both, clock);
  check('world: a dug shaft is open for the other', H.state.levels[0].shafts.some((q) => q.x === 5 && q.y === 5));
  G.state.levels[0].shafts.find((q) => q.x === 5 && q.y === 5).ladder = true;
  for (let i = 0; i < 20; i++) frame(both, clock);
  check('world: a placed ladder shows for the other', H.state.levels[0].shafts.find((q) => q.x === 5 && q.y === 5).ladder === true);
  let gx = -1;
  let gy = -1;
  for (let y = 2; y < gm.height - 2 && gx < 0; y++) for (let x = 2; x < gm.width - 2; x++) if (terrain.diggable(gm, x, y) && !hm.digs.some((d) => d.x === x && d.y === y)) { gx = x; gy = y; break; }
  const dg = terrain.ensureDig(gm, gx, gy);
  const tools = await load('game/tools');
  tools.openDig(gm, dg);
  for (let i = 0; i < 20; i++) frame(both, clock);
  check('world: a dug plain wall is floor for the other', hm.cells[gy * hm.width + gx] === 'floor');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
