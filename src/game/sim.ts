import {
  DESCENT_CLICK,
  DESCENT_DURATION,
  DT,
  SKIP_GRACE,
  FLASHLIGHT_RANGE,
  LISTEN_TRIGGER_DIST,
  PISTOL_AMMO_START,
  PISTOL_COOLDOWN,
  PITCH_LIMIT,
  JUMP_GRAVITY,
  JUMP_VELOCITY,
  PLAYER_RADIUS,
  STANCE_EYE,
  STANCE_NOISE_LOUD,
  STANCE_NOISE_SOFT,
  STANCE_SPEED,
  MAX_SLOPE,
  STRAFE_SPEED,
  TURN_SPEED,
} from './constants';
import { exitAllowed, missionInteract, drawMission, setupMission, updateMission, type MissionHooks } from './missions';
import { mulberry32 } from './rng';
import { alertEnemies, enemyStereo, updateEnemies, updateEnemiesGuest, type AiHooks } from './ai';
import { bfsDistances, createLevels } from './levels';
import { clearanceAt, floorAt, isExit, isSolid, maxStanceAt } from './map';
import { IDENTITY, applyX, composeX } from './portals';
import { briefTimeline } from './cutscene';
import { TUT_BACK, TUT_NEXT, TUT_NO, TUT_SKIP, TUT_YES, tutLineDone, tutTyped, tutorialFor } from './tutorial';
import { BATTERY_START, packList, pickupNearest, take as takeItem, updateBattery, useItem, waterCap, count as itemCount, type ItemHooks } from './items';
import { RECIPES, craft } from './craft';
import { MARK_KINDS, eraseMark, placeMark, resetSeen, updateSeen } from './maps';
import { fillAtWell, placeLadder, pour, shaftOverhead, type TerrainHooks } from './terrain';
import { startMelee, strikeKind, updateMelee, type MeleeHooks } from './melee';
import { startFurniture } from './furniture';
import { doorTarget } from './doors';
import { probe, updateWork, workPress, type ToolHooks } from './tools';
import { trapRoomInteract, trapRoomPrompt, updateTrapRooms, type TrapRoomHooks } from './traproom';
import { closeBench, stepBench, type BenchHooks } from './bench';
import type { Door, Enemy, GameOptions, InputFrame, Xform, MissionId, PlayerState, SimEvent, SimState, Trap, TrapKind, TunnelMap } from './types';

function freshPlayer(map: TunnelMap): PlayerState {
  return {
    x: map.spawnX,
    y: map.spawnY,
    angle: map.spawnAngle,
    health: 1,
    ammo: PISTOL_AMMO_START,
    flashlightOn: true,
    pistolCd: 0,
    reachT: 0,
    inv: {},
    battery: BATTERY_START,
    melee: null,
    meleeCd: 0,
    knifeOut: false,
    pickT: 0,
    crawling: false,
    pitch: 0,
    z: floorAt(map, map.spawnX, map.spawnY),
    crawlPhase: 0,
    hasBar: false,
    stillT: 0,
    noiseT: 0,
    stance: 0,
    eye: STANCE_EYE[0],
    jumpH: 0,
    jumpV: 0,
    poisonT: 0,
    slowT: 0,
    swarmT: 0,
    floodT: 0,
    shovelOut: false,
    brushUses: 0,
    work: null,
    brushBreakT: 0,
    fallT: 0,
    downed: false,
    reviveT: 0,
    downedT: 0,
    creeping: false,
    lightLevel: 0,
    water: 0,
    climbT: 0,
    climbDir: 0,
    braced: false,
    sheets: [],
    seen: [],
    pourT: 0,
    tapT: 0,
  };
}

export function createSim(reducedMotion = false, askTutorial = false): SimState {
  const levels = createLevels();
  const map = levels[0]!;
  return {
    mode: 'title',
    map,
    levels,
    tut: null,
    tutAnswer: askTutorial ? null : 'no',
    player: freshPlayer(map),
    time: 0,
    events: [],
    message: null,
    messageT: 0,
    reducedMotion,
    escaped: false,
    died: false,
    trapsDisarmed: 0,
    listenHeard: 0,
    flash: 0,
    shake: 0,
    blastT: 99,
    fade: 0,
    deadT: 0,
    deathCause: '',
    enemiesKilled: 0,
    noises: [],
    peers: [],
    coop: null,
    mission: null,
    lastMission: null,
    sceneT: 0,
    runSeed: 1,
    invOpen: false,
    bench: null,
    chains: [],
    notes: [],
    view: { w: 320, h: 200 },
    reading: null,
    card: false,
    paused: false,
    pickKind: null,
    roomId: '',
    roomT: 0,
    invSel: 0,
    options: { layout: 'normal', enemies: true },
    packTab: 0,
    craftSel: 0,
    mapOpen: false,
    bookOpen: false,
    bookPage: 0,
    mapSel: 0,
    mapLevel: 0,
    markSel: 0,
    pourQ: false,
  };
}

export interface StartOptions {
  mission?: MissionId;
  seed?: number;
}

/**
 * Builds a fresh set of levels and drops the player in. With a mission, the layout is
 * varied from the seed; without one it is the plain escape map used by the tests.
 */
export function startMission(state: SimState, opts: StartOptions = {}): void {
  state.levels = createLevels();
  state.map = state.levels[0]!;
  state.player = freshPlayer(state.map);
  state.mode = 'playing';
  state.time = 0;
  state.escaped = false;
  state.died = false;
  state.trapsDisarmed = 0;
  state.listenHeard = 0;
  state.flash = 0;
  state.shake = 0;
  state.blastT = 99;
  state.fade = 0;
  state.deadT = 0;
  state.deathCause = '';
  state.enemiesKilled = 0;
  state.noises = [];
  state.message = null;
  state.messageT = 0;
  state.mission = null;
  state.sceneT = 0;
  state.invOpen = false;
  state.bench = null;
  state.chains = [];
  state.notes = [];
  state.reading = null;
  state.card = false;
  state.paused = false;
  state.pickKind = null;
  state.roomId = '';
  state.roomT = 0;
  state.invSel = 0;
  state.packTab = 0;
  state.craftSel = 0;
  state.mapOpen = false;
  state.bookOpen = false;
  state.bookPage = 0;
  state.mapSel = 0;
  state.mapLevel = 0;
  state.markSel = 0;
  resetSeen(state);
  if (opts.mission) setupMission(state, opts.mission, opts.seed ?? 1);
  if (!opts.mission && !state.options.enemies) for (const m of state.levels) m.enemies = [];
  push(state, { type: 'flashlight_toggle', on: true });
}

/** A shared run: every client is handed the same mission and seed, so the tunnels come out identical. */
export function startCoopRun(state: SimState, mission: MissionId, seed: number, options?: GameOptions): void {
  if (options) state.options = { layout: options.layout, enemies: options.enemies };
  startMission(state, { mission, seed });
  state.lastMission = mission;
  state.runSeed = seed;
  enterTutorialOrBriefing(state, true);
}

/** A teammate's hands got to us: progress 0..1 on the revive. */
export function applyRevive(state: SimState, progress: number): void {
  const p = state.player;
  if (!p.downed) return;
  p.reviveT = progress;
  if (progress >= 1) {
    p.downed = false;
    p.downedT = 0;
    p.reviveT = 0;
    p.health = 0.35;
    push(state, { type: 'revive' });
    say(state, 'BACK UP.', 3);
  }
}

/** Title to briefing: draws the mission, builds its layout from the seed and starts the cutscene. */
export function startRun(state: SimState, seed: number): void {
  const id = drawMission(mulberry32(seed), state.lastMission);
  startMission(state, { mission: id, seed });
  state.lastMission = id;
  state.runSeed = seed;
  enterTutorialOrBriefing(state, false);
}

/**
 * After Play and before the briefing: ask once per visit whether to watch the general's drill. It is
 * local to each player, so in a room nobody waits on anybody; each one reaches the tunnels on their own.
 */
function enterTutorialOrBriefing(state: SimState, coop: boolean): void {
  state.tut = null;
  if (state.tutAnswer) {
    enterBriefing(state);
    return;
  }
  state.mode = 'tutorial';
  state.sceneT = 0;
  state.tut = { phase: 'ask', sel: 0, page: 0, pages: tutorialFor(state, coop), t: 0, pageT: 0 };
  state.events.push({ type: 'scene', scene: 'briefing' });
}

function enterBriefing(state: SimState): void {
  state.tut = null;
  state.mode = 'briefing';
  state.sceneT = 0;
  state.events.push({ type: 'scene', scene: 'briefing' });
}

function stepTutorial(state: SimState, input: InputFrame, dt: number): void {
  const tut = state.tut;
  if (!tut) {
    enterBriefing(state);
    return;
  }
  tut.t += dt;
  const pick = input.menuPick ?? -1;
  const nav = Math.sign(input.menuNav ?? 0);
  if (tut.phase === 'ask') {
    if (nav) tut.sel = nav < 0 ? 0 : 1;
    const yes = pick === TUT_YES || (input.interactPressed && tut.sel === 0);
    const no = pick === TUT_NO || !!input.cancelPressed || (input.interactPressed && tut.sel === 1);
    if (tut.t < 0.35) return;
    if (yes) {
      state.tutAnswer = 'yes';
      tut.phase = 'pages';
      tut.t = 0;
      tut.pageT = 0;
      tut.page = 0;
    } else if (no) {
      state.tutAnswer = 'no';
      enterBriefing(state);
    }
    return;
  }
  const before = tutTyped(tut);
  tut.pageT += dt;
  if (Math.floor(tutTyped(tut) / 3) !== Math.floor(before / 3) && !tutLineDone(tut)) push(state, { type: 'blip' });
  if (input.cancelPressed || pick === TUT_SKIP) {
    enterBriefing(state);
    return;
  }
  if (pick === TUT_BACK || (nav < 0 && tut.page > 0)) {
    if (tut.page > 0) {
      tut.page -= 1;
      tut.pageT = 0;
    }
    return;
  }
  if (pick === TUT_NEXT || input.interactPressed || input.startPressed || nav > 0) {
    if (!tutLineDone(tut) && pick !== TUT_NEXT && nav <= 0) {
      tut.pageT = 99;
      return;
    }
    if (tut.page >= tut.pages.length - 1) {
      enterBriefing(state);
      return;
    }
    tut.page += 1;
    tut.pageT = 0;
  }
}

function enterDescent(state: SimState): void {
  state.mode = 'descent';
  state.sceneT = 0;
  state.events.push({ type: 'scene', scene: 'descent' });
}

function enterTunnels(state: SimState): void {
  state.mode = 'playing';
  state.sceneT = 0;
  state.time = 0;
  state.fade = 1;
  state.player.flashlightOn = true;
  state.events.push({ type: 'scene', scene: 'end' });
}

const missionHooks = (state: SimState): MissionHooks => ({
  push: (e) => push(state, e),
  say: (t, secs) => say(state, t, secs),
  noise: (x, y, r) => makeNoise(state, x, y, r),
  hurt: (a, c) => hurtPlayer(state, a, c),
  die: (c) => drain(state, 2, c),
});

function push(state: SimState, e: SimEvent): void {
  state.events.push(e);
}

export function drainEvents(state: SimState): SimEvent[] {
  const out = state.events;
  state.events = [];
  return out;
}

function say(state: SimState, text: string, t = 3): void {
  state.message = text;
  state.messageT = t;
}

function itemHooks(state: SimState): ItemHooks {
  return { push: (e) => push(state, e), say: (t, d) => say(state, t, d) };
}

function benchHooks(state: SimState): BenchHooks {
  const prop = state.bench ? state.levels[state.bench.level]!.props[state.bench.prop] : undefined;
  return {
    at: { x: prop?.x ?? state.player.x, y: prop?.y ?? state.player.y },
    heal: (a) => {
      state.player.health = Math.min(1, state.player.health + a);
    },
    chainOpened: () => {},
    say: (t, d) => say(state, t, d),
    push: (e) => push(state, e),
    noise: (x, y, r) => makeNoise(state, x, y, r),
    trigger: (trap) => triggerTrap(state, trap),
    intel: () => {
      const ms = state.mission;
      if (!ms || (ms.id !== 'intel_docs' && ms.id !== 'hospital_intel') || ms.complete) {
        say(state, 'GOT DOCUMENTS.', 3);
        return;
      }
      ms.progress += 1;
      push(state, { type: 'objective', step: 'take' });
      if (ms.progress >= ms.total) {
        ms.complete = true;
        push(state, { type: 'objective', step: 'done' });
      }
      say(state, ms.id === 'intel_docs' ? 'GOT ORDERS.' : 'GOT WARD PAPERS.', 4);
    },
  };
}

function meleeHooks(state: SimState): MeleeHooks {
  return { push: (e) => push(state, e), say: (t, d) => say(state, t, d), noise: (x, y, r) => makeNoise(state, x, y, r) };
}

/** Sound carries through the tunnels by walking distance, not through clay. */
export function makeNoise(state: SimState, x: number, y: number, radius: number): void {
  const { map } = state;
  state.noises.push({ x, y, r: radius, t: 0 });
  if (state.noises.length > 8) state.noises.shift();
  if (state.coop?.role === 'guest') push(state, { type: 'noise_out', level: map.level, x, y, r: radius });
  if (!map.enemies.length) return;
  const dist = bfsDistances(map, Math.floor(x), Math.floor(y), Math.ceil(radius));
  alertEnemies(state, x, y, radius, dist);
}

export function hurtPlayer(state: SimState, amount: number, cause: string): void {
  const p = state.player;
  if (state.mode !== 'playing' || amount <= 0) return;
  p.health = Math.max(0, p.health - amount);
  state.flash = Math.max(state.flash, Math.min(0.7, amount));
  state.shake = Math.max(state.shake, Math.min(1, amount + 0.2));
  push(state, { type: 'hurt' });
  if (p.health <= 0 && state.coop && !p.downed && state.peers.some((q) => !q.downed)) {
    p.downed = true;
    p.downedT = 0;
    p.reviveT = 0;
    p.work = null;
    p.health = 0.001;
    push(state, { type: 'down' });
    say(state, 'DOWN. WAIT FOR HELP.', 6);
    return;
  }
  if (p.health <= 0) killPlayer(state, cause);
}

function killPlayer(state: SimState, cause: string): void {
  state.player.downed = false;
  state.mode = 'dead';
  state.died = true;
  state.deadT = 0;
  state.deathCause = cause;
  push(state, { type: 'die' });
}

const toolHooks = (state: SimState): ToolHooks => ({
  push: (e) => push(state, e),
  say: (t, secs) => say(state, t, secs),
  noise: (x, y, r) => makeNoise(state, x, y, r),
});

const trapHooks = (state: SimState): TrapRoomHooks => ({
  push: (e) => push(state, e),
  say: (t, secs) => say(state, t, secs),
  noise: (x, y, r) => makeNoise(state, x, y, r),
  drain: (a, c) => drain(state, a, c),
  shake: (v) => {
    state.shake = Math.max(state.shake, v);
  },
});

const hooks = (state: SimState): AiHooks => ({
  push: (e) => push(state, e),
  hurt: (a, c, peer) => (peer ? push(state, { type: 'peer_hurt', id: peer, amount: a }) : hurtPlayer(state, a, c)),
  noise: (x, y, r) => makeNoise(state, x, y, r),
});

export { clearanceAt, maxStanceAt };

/** True when the body circle overlaps clay or a shut hatch. */
export function bodyBlocked(map: TunnelMap, x: number, y: number): boolean {
  const r = PLAYER_RADIUS;
  const solid = (px: number, py: number): boolean => isSolid(map, px, py) && !(map.portals.length > 0 && map.portalAt[Math.floor(py) * map.width + Math.floor(px)]! >= 0);
  return solid(x, y) || solid(x - r, y) || solid(x + r, y) || solid(x, y - r) || solid(x, y + r);
}

/** Crossing into a portal cell: the player comes out of the tunnel it shows, turned to match. */
function crossPortal(state: SimState): void {
  const { player, map } = state;
  for (let n = 0; n < 2 && map.portals.length; n++) {
    const pi = map.portalAt[Math.floor(player.y) * map.width + Math.floor(player.x)]!;
    if (pi < 0) return;
    const pt = map.portals[pi]!;
    const [nx, ny] = applyX(pt.t, player.x, player.y);
    player.x = nx;
    player.y = ny;
    player.angle += pt.turn;
    while (player.angle > Math.PI) player.angle -= Math.PI * 2;
    while (player.angle < -Math.PI) player.angle += Math.PI * 2;
  }
}

/**
 * Moves the player. The floor is the same smooth surface the renderer draws, so a ledge is a slope
 * and never a wall; props push the body out, and a push that would end inside clay is refused.
 */
export function tryMove(state: SimState, nx: number, ny: number): void {
  const r = PLAYER_RADIUS;
  const { player, map } = state;
  const climb = (tx: number, ty: number): boolean => {
    const run = Math.hypot(tx - player.x, ty - player.y);
    return floorAt(map, tx, ty) - floorAt(map, player.x, player.y) <= MAX_SLOPE * run + 0.03 + player.jumpH;
  };
  const ox = player.x;
  const oy = player.y;
  if (!bodyBlocked(map, nx, player.y) && climb(nx + Math.sign(nx - player.x) * r, player.y)) player.x = nx;
  if (!bodyBlocked(map, player.x, ny) && climb(player.x, ny + Math.sign(ny - player.y) * r)) player.y = ny;
  const mx = player.x;
  const my = player.y;
  for (const prop of map.props) {
    if (prop.solidR <= 0) continue;
    const dx = player.x - prop.x;
    const dy = player.y - prop.y;
    const d = Math.hypot(dx, dy);
    const min = prop.solidR + r;
    if (d < min && d > 1e-6) {
      player.x = prop.x + (dx / d) * min;
      player.y = prop.y + (dy / d) * min;
    }
  }
  if ((player.x !== mx || player.y !== my) && bodyBlocked(map, player.x, player.y)) {
    if (!bodyBlocked(map, mx, my)) {
      player.x = mx;
      player.y = my;
    } else {
      player.x = ox;
      player.y = oy;
    }
  }
  if (map.portals.length) crossPortal(state);
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function angleTo(state: SimState, x: number, y: number): number {
  let da = Math.atan2(y - state.player.y, x - state.player.x) - state.player.angle;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  return da;
}

function facingTrap(playerAngle: number, trap: Trap): boolean {
  let da = playerAngle - trap.facing;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  return Math.abs(da) < 0.7 || Math.abs(Math.abs(da) - Math.PI) < 0.7;
}

function blastDamage(kind: TrapKind, d: number): number {
  if (kind === 'grenade' || kind === 'canwire') return d < 1.5 ? 1.2 : d < 3 ? 0.55 : d < 4.5 ? 0.2 : 0;
  return d < 1.2 ? 1.2 : d < 2.4 ? 0.6 : d < 3.6 ? 0.25 : 0;
}

/** Wire traps are set off by crossing a thin line stretched between two stakes. */
const REACH_TIME = 0.45;

export const WIRE_KINDS: TrapKind[] = ['tripwire', 'grenade', 'canwire', 'arrow', 'mace', 'deadfall', 'whip'];
const isWire = (k: TrapKind): boolean => WIRE_KINDS.includes(k);

const TRAP_CAUSE: Record<TrapKind, string> = {
  tripwire: 'TRIPWIRE.',
  grenade: 'GRENADE TRAP.',
  canwire: 'BOOBY-TRAPPED CAN.',
  punji: 'PUNJI STAKES.',
  mace: 'SPIKED MACE.',
  whip: 'BAMBOO WHIP.',
  arrow: 'ARROW TRAP.',
  deadfall: 'DEADFALL.',
  viper: 'SNAKE BITE.',
  hornets: 'HORNETS.',
  collapse: 'FLOOR COLLAPSE.',
  nail: 'NAIL BOARD.',
  flood: 'FLOODED TUNNEL.',
};

/** Seconds between a trigger and the harm landing, for traps with a visible swing or fall. */
const TRAP_DELAY: Partial<Record<TrapKind, number>> = { mace: 0.22, whip: 0.3, arrow: 0.28, deadfall: 0.65 };

function drain(state: SimState, amount: number, cause: string): void {
  const p = state.player;
  if (state.mode !== 'playing' || amount <= 0) return;
  p.health = Math.max(0, p.health - amount);
  if (p.health <= 0) {
    state.mode = 'dead';
    state.died = true;
    state.deadT = 0;
    state.deathCause = cause;
    push(state, { type: 'die' });
  }
}

function fall(state: SimState, trap: Trap): void {
  const below = state.levels[state.map.level + 1];
  if (!below) {
    hurtPlayer(state, 0.5, TRAP_CAUSE.collapse);
    return;
  }
  const d = bfsDistances(below, Math.floor(trap.x), Math.floor(trap.y), 8);
  let best = -1;
  for (let i = 0; i < d.length; i++) {
    if (d[i]! >= 0 && below.cells[i] === 'floor' && below.doorGrid[i]! < 0 && (best < 0 || d[i]! < d[best]!)) best = i;
  }
  let target = best;
  if (target < 0) {
    // Nothing open beneath: scan outward for the closest open cell.
    let bd = 1e9;
    for (let i = 0; i < below.cells.length; i++) {
      if (below.cells[i] !== 'floor') continue;
      const dd = Math.hypot((i % below.width) - trap.x, Math.floor(i / below.width) - trap.y);
      if (dd < bd) {
        bd = dd;
        target = i;
      }
    }
  }
  const p = state.player;
  state.map = below;
  p.x = (target % below.width) + 0.5;
  p.y = Math.floor(target / below.width) + 0.5;
  p.z = floorAt(below, p.x, p.y);
  p.jumpH = 0;
  p.jumpV = 0;
  state.fade = 1;
  push(state, { type: 'level_change' });
  makeNoise(state, p.x, p.y, 10);
  hurtPlayer(state, 0.22, TRAP_CAUSE.collapse);
}

function resolvePending(state: SimState, trap: Trap): void {
  const p = state.player;
  const d = dist(p.x, p.y, trap.x, trap.y);
  const cause = TRAP_CAUSE[trap.kind];
  if (trap.kind === 'mace') {
    if (d < 1.15 && p.jumpH < 0.08) hurtPlayer(state, 0.75, cause);
    else say(state, 'MACE MISSED.', 2);
  } else if (trap.kind === 'whip') {
    if (d < 1.0 && p.jumpH < 0.08) hurtPlayer(state, 0.55, cause);
    else say(state, 'WHIP MISSED.', 2);
  } else if (trap.kind === 'arrow') {
    if (d < 1.2 && p.stance >= 1) hurtPlayer(state, 0.5, cause);
    else say(state, 'ARROW MISSED.', 2);
  } else if (trap.kind === 'deadfall') {
    state.shake = Math.max(state.shake, 0.9);
    state.blastT = 0;
    makeNoise(state, trap.x, trap.y, 12);
    push(state, { type: 'blast', kind: 'deadfall' });
    if (d < 0.4) hurtPlayer(state, 0.9, cause);
  }
}

/** Sets a trap off. Damage depends on the kind, the player's distance, stance and hop height. */
export function triggerTrap(state: SimState, trap: Trap): void {
  if (!trap.armed) return;
  trap.armed = false;
  trap.noticed = true;
  trap.triggered = true;
  trap.firedT = 0;
  const p = state.player;
  const d = dist(p.x, p.y, trap.x, trap.y);
  const cause = TRAP_CAUSE[trap.kind];
  push(state, { type: 'trap_trigger', kind: trap.kind });
  switch (trap.kind) {
    case 'tripwire':
    case 'grenade':
    case 'canwire':
      say(state, 'EXPLOSION.', 2);
      push(state, { type: 'blast', kind: trap.kind });
      push(state, { type: 'ring' });
      state.flash = 1;
      state.shake = 1;
      state.blastT = 0;
      makeNoise(state, trap.x, trap.y, 18);
      hurtPlayer(state, blastDamage(trap.kind, d) * (trap.prop !== undefined ? 0.5 : 1), cause);
      break;
    case 'punji':
      p.fallT = 0.0001;
      p.work = null;
      p.x = trap.x;
      p.y = trap.y;
      makeNoise(state, trap.x, trap.y, 8);
      push(state, { type: 'pit_fall', stage: 'drop' });
      say(state, 'PIT.', 2);
      break;
    case 'mace':
    case 'whip':
    case 'arrow':
    case 'deadfall':
      trap.pending = TRAP_DELAY[trap.kind]!;
      makeNoise(state, trap.x, trap.y, trap.kind === 'deadfall' ? 8 : 6);
      break;
    case 'viper':
      state.shake = Math.max(state.shake, 0.3);
      p.poisonT = 10;
      hurtPlayer(state, 0.1, cause);
      break;
    case 'hornets':
      p.swarmT = 7;
      p.slowT = 7;
      state.shake = Math.max(state.shake, 0.3);
      makeNoise(state, trap.x, trap.y, 9);
      hurtPlayer(state, 0.05, cause);
      break;
    case 'collapse':
      state.shake = 1;
      state.blastT = 0;
      push(state, { type: 'blast', kind: 'collapse' });
      fall(state, trap);
      break;
    case 'nail':
      p.slowT = 6;
      makeNoise(state, trap.x, trap.y, 14);
      push(state, { type: 'blast', kind: 'nail' });
      hurtPlayer(state, 0.3, cause);
      break;
    case 'flood':
      p.floodT = 12;
      state.shake = Math.max(state.shake, 0.4);
      makeNoise(state, trap.x, trap.y, 10);
      hurtPlayer(state, 0.1, cause);
      break;
  }
}

function segmentCrossed(trap: Trap, ox: number, oy: number, nx: number, ny: number): boolean {
  if (ox === nx && oy === ny) return false;
  if (trap.axis === 'x') {
    const wy = trap.y0;
    if ((oy - wy) * (ny - wy) > 0) return false;
    if (oy === ny) return false;
    const t = (wy - oy) / (ny - oy);
    const cx = ox + (nx - ox) * t;
    return cx >= trap.x0 && cx <= trap.x1;
  }
  const wx = trap.x0;
  if ((ox - wx) * (nx - wx) > 0) return false;
  if (ox === nx) return false;
  const t = (wx - ox) / (nx - ox);
  const cy = oy + (ny - oy) * t;
  return cy >= trap.y0 && cy <= trap.y1;
}

function updateTraps(state: SimState, ox: number, oy: number): void {
  const { player, map } = state;
  const grounded = player.jumpH < 0.08;
  for (const trap of map.traps) {
    if (!trap.armed) continue;
    const d = dist(player.x, player.y, trap.x, trap.y);
    if (trap.prop !== undefined) {
      if (!trap.noticed && d < 1.7 && player.flashlightOn && Math.abs(angleTo(state, trap.x, trap.y)) < 0.7) {
        trap.noticed = true;
        const kind = map.props[trap.prop]?.kind;
        say(state, kind === 'desk' ? 'TRIPWIRE IN DRAWER.' : kind === 'shelf' ? 'TRIPWIRE ON SHELF.' : 'TRIPWIRE UNDER LID.', 3.6);
      }
      continue;
    }
    if (!trap.noticed) {
      const lit = player.flashlightOn;
      if (isWire(trap.kind)) {
        if (d < 1.6 && lit && facingTrap(player.angle, trap)) trap.noticed = true;
      } else if (trap.kind === 'viper') {
        if (d < 2.6 && lit && Math.abs(angleTo(state, trap.x, trap.y)) < 0.7) trap.noticed = true;
      } else if (trap.kind === 'punji') {
        if (d < 0.75 && lit && player.creeping && player.stance === 0) trap.noticed = true;
      } else if (d < 0.95 || (d < 1.6 && lit && Math.abs(angleTo(state, trap.x, trap.y)) < 0.8)) {
        trap.noticed = true;
      }
    }
    let fire = false;
    switch (trap.kind) {
      case 'punji':
        fire = grounded && Math.abs(player.x - trap.x) < 0.25 && Math.abs(player.y - trap.y) < 0.25;
        break;
      case 'nail':
        fire = grounded && d < 0.3;
        break;
      case 'collapse':
        fire = grounded && Math.abs(player.x - trap.x) < 0.25 && Math.abs(player.y - trap.y) < 0.25;
        break;
      case 'flood':
        fire = grounded && d < 0.5;
        break;
      case 'hornets':
        fire = d < 0.6;
        break;
      case 'viper':
        fire = d < 0.4 && (player.stance >= 1 || player.jumpH > 0.1);
        break;
      default:
        fire = grounded && segmentCrossed(trap, ox, oy, player.x, player.y);
    }
    if (fire) triggerTrap(state, trap);
  }
}

/** The drop into a punji pit: a short fall, the spikes at the bottom, then a climb out. */
export const PIT_LAND = 0.34;
export const PIT_TIME = 1.9;
const PIT_DAMAGE = 0.55;

function updatePit(state: SimState, dt: number): void {
  const p = state.player;
  if (p.fallT <= 0) return;
  const before = p.fallT;
  p.fallT += dt;
  if (before < PIT_LAND && p.fallT >= PIT_LAND) {
    state.shake = Math.max(state.shake, 0.8);
    push(state, { type: 'pit_fall', stage: 'land' });
    hurtPlayer(state, PIT_DAMAGE, TRAP_CAUSE.punji);
  }
  if (p.fallT >= PIT_TIME) p.fallT = 0;
}

function updateTrapTimers(state: SimState, dt: number): void {
  const p = state.player;
  for (const trap of state.map.traps) {
    if (trap.firedT !== undefined) trap.firedT += dt;
    if (trap.pending && trap.pending > 0) {
      trap.pending -= dt;
      if (trap.pending <= 0) {
        trap.pending = 0;
        resolvePending(state, trap);
      }
    }
  }
  if (p.poisonT > 0) {
    p.poisonT = Math.max(0, p.poisonT - dt);
    drain(state, 0.035 * dt, TRAP_CAUSE.viper);
  }
  if (p.swarmT > 0) {
    p.swarmT = Math.max(0, p.swarmT - dt);
    drain(state, 0.03 * dt, TRAP_CAUSE.hornets);
  }
  if (p.slowT > 0) p.slowT = Math.max(0, p.slowT - dt);
  if (p.floodT > 0) {
    p.floodT = Math.max(0, p.floodT - dt);
    const fl = state.map.traps.find((t) => t.kind === 'flood' && t.triggered);
    if (fl?.region?.some((c) => c.x === Math.floor(p.x) && c.y === Math.floor(p.y))) {
      p.slowT = Math.max(p.slowT, 0.3);
      drain(state, 0.1 * dt, TRAP_CAUSE.flood);
    }
  }
  if (state.mode === 'playing') {
    for (const trap of state.map.traps) {
      if (trap.kind !== 'hornets' || !trap.armed) continue;
      const d = dist(p.x, p.y, trap.x, trap.y);
      if (d < 5 && Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) {
        const da = angleTo(state, trap.x, trap.y);
        push(state, { type: 'buzz', pan: Math.max(-1, Math.min(1, Math.sin(da))), vol: Math.max(0, 1 - d / 5) });
      }
    }
  }
}

function disarmNearest(state: SimState): boolean {
  const { player, map } = state;
  for (const trap of map.traps) {
    if (!trap.armed || !trap.noticed || trap.prop !== undefined) continue;
    const reach = trap.kind === 'viper' ? 1.6 : 1.15;
    if (dist(player.x, player.y, trap.x, trap.y) < reach) {
      trap.armed = false;
      trap.triggered = false;
      state.trapsDisarmed += 1;
      push(state, { type: 'trap_click' });
      if (trap.kind === 'punji' || itemCount(player, 'cutters') > 0) say(state, 'DISARMED.', 2.8);
      else if (itemCount(player, 'kit') > 0) {
        takeItem(player, 'kit');
        say(state, 'DISARMED WITH KIT.', 2.8);
      } else {
        say(state, 'NO CUTTERS. WIRE RATTLES.', 3.4);
        makeNoise(state, player.x, player.y, 5);
      }
      return true;
    }
  }
  return false;
}

function updateListen(state: SimState): void {
  const { player, map } = state;
  for (const lp of map.listenPoints) {
    if (lp.fired) continue;
    if (dist(player.x, player.y, lp.x, lp.y) < LISTEN_TRIGGER_DIST) {
      lp.fired = true;
      state.listenHeard += 1;
      say(state, 'NOISE AHEAD.', 3.5);
      push(state, { type: 'listen_cue' });
      push(state, { type: 'distant_scrape' });
    }
  }
}

function doorCentre(d: Door): { x: number; y: number } {
  return { x: d.x + 0.5, y: d.y + 0.5 };
}

function updateDoors(state: SimState, dt: number): void {
  for (const d of state.map.doors) {
    if (!d.spikes || d.spikeSeen || d.open < 0.5) continue;
    const c = doorCentre(d);
    if (state.player.flashlightOn && dist(state.player.x, state.player.y, c.x, c.y) < 1.8) d.spikeSeen = true;
  }
  const { map, player } = state;
  for (const door of map.doors) {
    const c = doorCentre(door);
    const d = dist(player.x, player.y, c.x, c.y);
    if (door.hidden && !door.revealed) {
      const looking = Math.abs(angleTo(state, c.x, c.y)) < 0.6;
      if (d < 1.0 || (d < 2.4 && player.flashlightOn && looking)) {
        door.revealed = true;
        say(state, door.kind === 'floor' ? 'TRAPDOOR.' : 'CEILING HATCH.', 3.5);
      } else if (d < 2.2 && !door.hinted) {
        door.hinted = true;
        say(state, door.kind === 'floor' ? 'HOLLOW FLOOR.' : 'DRAFT FROM ABOVE.', 3);
      }
    }
    const target = door.wantOpen ? 1 : 0;
    if (door.open !== target) {
      const sp = (door.slam && !door.wantOpen ? 7 : door.kind === 'hatch' ? 1.1 : 0.9) * dt;
      door.open = target > door.open ? Math.min(1, door.open + sp) : Math.max(0, door.open - sp);
    }
  }
}

function travel(state: SimState, door: Door): void {
  if (!door.link) return;
  const next = state.levels[door.link.level];
  const pair = next?.doors[door.link.door];
  if (!next || !pair) return;
  state.map = next;
  const c = doorCentre(pair);
  state.player.x = c.x;
  state.player.y = c.y;
  state.player.z = floorAt(next, c.x, c.y);
  pair.revealed = true;
  pair.wantOpen = true;
  pair.open = 1;
  state.fade = 1;
  push(state, { type: 'level_change' });
  say(state, door.kind === 'floor' ? 'GOING DOWN.' : 'GOING UP.', 3.2);
  makeNoise(state, c.x, c.y, 3);
}

function interact(state: SimState): void {
  const { player } = state;
  player.reachT = REACH_TIME;
  if (disarmNearest(state)) return;
  if (missionInteract(state, missionHooks(state))) return;
  if (trapRoomInteract(state, trapHooks(state))) return;
  const facingDoor = doorTarget(state, true);
  if (facingDoor) {
    useDoor(state, facingDoor.door, facingDoor.d);
    return;
  }
  if (pickupNearest(state, itemHooks(state))) {
    player.pickT = 2.2;
    return;
  }
  if (fillAtWell(state, waterCap(player), toolHooks(state))) return;
  const shaft = shaftOverhead(state);
  if (shaft) {
    if (shaft.ladder) startClimb(state, shaft.x + 0.5, shaft.y + 0.5);
    else placeLadder(state, shaft, toolHooks(state));
    return;
  }
  if (workPress(state, toolHooks(state))) return;
  if (startFurniture(state)) {
    push(state, { type: 'bench_open' });
    return;
  }
  const target = doorTarget(state, false);
  if (target) {
    useDoor(state, target.door, target.d);
    return;
  }
  probe(state, toolHooks(state));
}

function useDoor(state: SimState, best: Door, bestD: number): void {
  const { player, map } = state;
  if (best.locked) {
    if (!player.hasBar) {
      push(state, { type: 'door_locked' });
      say(state, 'BARRED. NEED PRYING BAR.', 3.2);
      return;
    }
    best.locked = false;
    best.material = 'bamboo';
    map.wallTex[best.y * map.width + best.x] = 6;
    say(state, 'HATCH FORCED.', 3);
    makeNoise(state, best.x + 0.5, best.y + 0.5, 8);
  }
  if (!best.wantOpen) {
    best.wantOpen = true;
    push(state, { type: 'door_creak', kind: best.kind });
    makeNoise(state, best.x + 0.5, best.y + 0.5, 7);
    return;
  }
  if (best.kind === 'hatch') {
    if (best.open >= 0.98) {
      best.wantOpen = false;
      push(state, { type: 'door_creak', kind: 'hatch' });
    }
    return;
  }
  if (best.open >= 0.95 && bestD < 0.9) {
    if (best.spikes) {
      best.spikes = false;
      if (best.spikeSeen) {
        state.trapsDisarmed += 1;
        say(state, 'SPIKE BOARD CLEARED.', 2.8);
        push(state, { type: 'trap_click' });
        return;
      }
      state.shake = Math.max(state.shake, 0.6);
      push(state, { type: 'blast', kind: 'punji' });
      hurtPlayer(state, 0.6, 'SPIKE BOARD.');
      if (state.mode !== 'playing') return;
    }
    travel(state, best);
  }
}

function firePistol(state: SimState): void {
  const { player, map } = state;
  if (player.pistolCd > 0 || player.ammo <= 0) return;
  player.ammo -= 1;
  player.pistolCd = PISTOL_COOLDOWN;
  push(state, { type: 'pistol_fire' });
  say(state, player.ammo === 0 ? 'CLICK. EMPTY.' : 'SHOT FIRED.', 1.8);
  makeNoise(state, player.x, player.y, 15);

  const wall = castRay(state, player.angle, 10).dist;
  let target: Enemy | null = null;
  let best = Math.min(10, wall);
  for (const e of map.enemies) {
    if (e.state === 'dead') continue;
    const d = dist(player.x, player.y, e.x, e.y);
    if (d > best) continue;
    const off = Math.abs(angleTo(state, e.x, e.y));
    if (off < Math.atan2(0.22, d) + 0.03) {
      target = e;
      best = d;
    }
  }
  if (target) {
    const st = enemyStereo(state, target);
    target.hp -= 1;
    target.hitFlash = 0.25;
    if (target.hp <= 0) {
      target.state = 'dead';
      target.moving = false;
      state.enemiesKilled += 1;
      push(state, { type: 'enemy_die', pan: st.pan, vol: 0.9 });
      say(state, 'ENEMY DOWN.', 3);
    } else {
      push(state, { type: 'enemy_hit', pan: st.pan });
      target.target = { x: player.x, y: player.y };
      target.state = 'chase';
      target.path = [];
    }
    return;
  }
  // A bullet can part a trip wire from a distance.
  const dx = Math.cos(player.angle);
  const dy = Math.sin(player.angle);
  for (const trap of map.traps) {
    if (!trap.armed) continue;
    if (trap.kind === 'viper') {
      const vd = dist(player.x, player.y, trap.x, trap.y);
      if (vd < best && Math.abs(angleTo(state, trap.x, trap.y)) < Math.atan2(0.2, vd) + 0.03) {
        trap.armed = false;
        state.trapsDisarmed += 1;
        say(state, 'SNAKE KILLED.', 2.5);
        return;
      }
      continue;
    }
    if (!isWire(trap.kind)) continue;
    const far = best;
    if (trap.axis === 'x' ? Math.abs(dy) < 0.02 : Math.abs(dx) < 0.02) continue;
    const t = trap.axis === 'x' ? (trap.y0 - player.y) / dy : (trap.x0 - player.x) / dx;
    if (t <= 0 || t > far) continue;
    const hx = player.x + dx * t;
    const hy = player.y + dy * t;
    const along = trap.axis === 'x' ? hx : hy;
    const lo = trap.axis === 'x' ? trap.x0 : trap.y0;
    const hi = trap.axis === 'x' ? trap.x1 : trap.y1;
    if (along >= lo && along <= hi) {
      triggerTrap(state, trap);
      return;
    }
  }
}

/**
 * One fixed timestep. Pure: no DOM. Events queue here and are drained by the host.
 */
/** Virtual pack slots for touch: the USE button and the close button. */
export const PACK_USE = 1000;
export const PACK_CLOSE = 1001;
export const PACK_TAB0 = 1002;
export const PACK_TAB1 = 1003;
export const MAP_LEVEL = 1004;
export const MAP_SHEET = 1005;
/** Touch picks on the crafting page and the map's mark strip add their index to these. */
export const CRAFT_PICK = 2000;
export const MARK_PICK = 3000;
export const CLIMB_UP = 2.6;

/** The pack is open: the world holds its breath while you choose. */
function runPack(state: SimState, input: InputFrame): void {
  const pick0 = input.menuPick ?? -1;
  if (pick0 === PACK_TAB0) state.packTab = 0;
  else if (pick0 === PACK_TAB1) state.packTab = 1;
  else if (input.menuTab) state.packTab = state.packTab ? 0 : 1;
  if (state.packTab === 1) {
    const nr = RECIPES.length;
    if (input.menuNav) state.craftSel = (((state.craftSel + Math.sign(input.menuNav)) % nr) + nr) % nr;
    let go = input.interactPressed;
    if (pick0 >= CRAFT_PICK && pick0 < CRAFT_PICK + nr) {
      go = state.craftSel === pick0 - CRAFT_PICK || go;
      state.craftSel = pick0 - CRAFT_PICK;
    } else if (pick0 === PACK_USE) go = true;
    else if (pick0 === PACK_CLOSE) state.invOpen = false;
    if (go) craft(state, state.craftSel, itemHooks(state));
    return;
  }
  const list = packList(state.player);
  const n = list.length;
  if (n === 0) {
    state.invSel = 0;
    return;
  }
  if (input.menuNav) {
    const next = state.invSel + input.menuNav;
    state.invSel = Math.abs(input.menuNav) > 1 ? Math.max(0, Math.min(n - 1, next)) : ((next % n) + n) % n;
  }
  state.invSel = Math.max(0, Math.min(n - 1, state.invSel));
  let use = input.interactPressed;
  const pick = input.menuPick ?? -1;
  if (pick === PACK_USE) use = true;
  else if (pick === PACK_CLOSE) state.invOpen = false;
  else if (pick >= 0 && pick < n) {
    if (state.invSel === pick) use = true;
    state.invSel = pick;
  }
  if (use) {
    const kind = list[state.invSel]!.kind;
    if (kind === 'canteen' || kind === 'bucket') {
      state.invOpen = false;
      state.pourQ = true;
      return;
    }
    useItem(state, kind, itemHooks(state));
  }
}

const terrainHooks = (state: SimState): TerrainHooks => ({
  push: (e) => push(state, e),
  say: (t, secs) => say(state, t, secs),
  noise: (x, y, r) => makeNoise(state, x, y, r),
});

function startClimb(state: SimState, cx: number, cy: number): void {
  const p = state.player;
  if (p.climbDir !== 0) return;
  p.x = cx;
  p.y = cy;
  p.climbDir = 1;
  p.climbT = 0;
  p.work = null;
  push(state, { type: 'climb', stage: 'up' });
  say(state, 'CLIMBING.', 2);
}

function updateClimb(state: SimState, dt: number): void {
  const p = state.player;
  if (p.climbDir === 0) return;
  p.climbT = Math.max(0, p.climbT + p.climbDir * dt);
  if (p.climbDir < 0 && p.climbT <= 0) {
    p.climbDir = 0;
    return;
  }
  if (p.climbDir > 0 && p.climbT >= CLIMB_UP) {
    p.climbT = CLIMB_UP;
    push(state, { type: 'climb', stage: 'top' });
    if (!state.mission) {
      state.mode = 'escaped';
      state.escaped = true;
      p.climbDir = 0;
      p.climbT = 0;
      say(state, 'YOU ESCAPED.', 5);
      push(state, { type: 'escape' });
    } else if (exitAllowed(state, missionHooks(state))) {
      state.mode = 'complete';
      state.escaped = true;
      state.sceneT = 0;
      p.climbDir = 0;
      p.climbT = 0;
      push(state, { type: 'escape' });
    } else {
      say(state, 'SURFACE. MISSION NOT DONE. GOING BACK DOWN.', 4);
      p.climbDir = -1;
      push(state, { type: 'climb', stage: 'down' });
    }
  }
}

/** A map is held up: the world carries on, you do not move. Keys step the mark, the level and the sheet. */
function runMapView(state: SimState, input: InputFrame): void {
  const p = state.player;
  if (!p.sheets.length) {
    state.mapOpen = false;
    return;
  }
  state.mapSel = Math.max(0, Math.min(p.sheets.length - 1, state.mapSel));
  const pick = input.menuPick ?? -1;
  if (input.mapPressed || input.inventoryPressed || input.cancelPressed || pick === PACK_CLOSE) {
    state.mapOpen = false;
    return;
  }
  if (input.menuTab || pick === MAP_SHEET) state.mapSel = (state.mapSel + 1) % p.sheets.length;
  const nav = input.menuNav ?? 0;
  if (Math.abs(nav) > 1 || pick === MAP_LEVEL) state.mapLevel = (state.mapLevel + 1) % state.levels.length;
  else if (nav) state.markSel = (((state.markSel + Math.sign(nav)) % MARK_KINDS.length) + MARK_KINDS.length) % MARK_KINDS.length;
  let place = input.interactPressed || pick === PACK_USE;
  if (pick >= MARK_PICK && pick < MARK_PICK + MARK_KINDS.length) {
    state.markSel = pick - MARK_PICK;
    place = true;
  }
  if (place) {
    if (!itemCount(p, 'charcoal')) say(state, 'NEED GREASE PENCIL.', 2.4);
    else {
      state.mapLevel = state.map.level;
      say(state, placeMark(state, p.sheets[state.mapSel]!, MARK_KINDS[state.markSel]!), 2);
      push(state, { type: 'mark' });
    }
  }
  if (input.shovePressed) {
    if (eraseMark(state, p.sheets[state.mapSel]!)) say(state, 'RUBBED OUT.', 1.8);
    else say(state, 'NO MARK HERE.', 1.8);
  }
}

/** The field manual is open: the world holds its breath. A D turn the spread; E, B, Tab or Esc close it. */
export const BOOK_PREV = 1006;
export const BOOK_NEXT = 1007;
/** Recipes per page; the last page is notes. */
export const BOOK_PER_PAGE = 4;
export const bookPages = (): number => Math.ceil(RECIPES.length / BOOK_PER_PAGE) + 1;
export const bookSpreads = (): number => Math.ceil(bookPages() / 2);
function runBookView(state: SimState, input: InputFrame): void {
  if (!itemCount(state.player, 'manual')) {
    state.bookOpen = false;
    return;
  }
  const pick = input.menuPick ?? -1;
  if (input.bookPressed || input.inventoryPressed || input.cancelPressed || input.interactPressed || pick === PACK_CLOSE) {
    state.bookOpen = false;
    return;
  }
  const nav = Math.sign(input.menuNav ?? 0);
  const dir = pick === BOOK_NEXT ? 1 : pick === BOOK_PREV ? -1 : nav;
  if (dir) state.bookPage = Math.max(0, Math.min(bookSpreads() - 1, state.bookPage + dir));
}

/** Turns the view. The host calls this every rendered frame for the mouse; the tick uses it for keys. */
export function applyLook(state: SimState, dYaw: number, dPitch: number): void {
  const p = state.player;
  p.angle += dYaw;
  p.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, p.pitch + dPitch));
  while (p.angle > Math.PI) p.angle -= Math.PI * 2;
  while (p.angle < -Math.PI) p.angle += Math.PI * 2;
}

export function stepSim(state: SimState, input: InputFrame, dt = DT): void {
  if (state.messageT > 0) {
    state.messageT = Math.max(0, state.messageT - dt);
    if (state.messageT === 0) state.message = null;
  }
  state.flash = Math.max(0, state.flash - dt * 1.8);
  state.shake = Math.max(0, state.shake - dt * 1.4);
  state.blastT += dt;
  state.fade = Math.max(0, state.fade - dt * 1.5);
  for (const n of state.noises) n.t += dt;

  if (state.bench && state.mode !== 'playing') state.bench = null;

  if (state.mode === 'title') {
    if (state.card) {
      if (input.controlsPressed || input.clickPressed) state.card = false;
      return;
    }
    if (input.controlsPressed) {
      state.card = true;
      return;
    }
    if (input.startPressed) startRun(state, state.runSeed);
    return;
  }

  const skip = !!input.skipPressed || input.startPressed;
  if (state.mode === 'tutorial') {
    stepTutorial(state, input, dt);
    return;
  }
  if (state.mode === 'briefing') {
    state.sceneT += dt;
    if ((skip && state.sceneT > SKIP_GRACE) || state.sceneT >= briefTimeline(state.mission!.id).total) enterDescent(state);
    return;
  }
  if (state.mode === 'descent') {
    const before = state.sceneT;
    state.sceneT += dt;
    const clicked = before < DESCENT_CLICK && state.sceneT >= DESCENT_CLICK;
    const done = state.sceneT >= DESCENT_DURATION || (skip && state.sceneT > SKIP_GRACE);
    if (clicked || (done && before < DESCENT_CLICK)) push(state, { type: 'flashlight_toggle', on: true });
    if (done) enterTunnels(state);
    return;
  }
  if (state.mode === 'complete') {
    state.sceneT += dt;
    if (state.sceneT > 1.2 && (skip || input.interactPressed)) {
      state.mode = 'title';
      state.sceneT = 0;
    }
    return;
  }

  if (state.mode === 'dead') {
    state.deadT += dt;
    if (state.deadT > 2.0 && (input.startPressed || input.interactPressed)) {
      state.mode = 'title';
      state.mission = null;
    }
    return;
  }
  if (state.mode === 'escaped') {
    if (input.startPressed) {
      state.mode = 'title';
      state.message = null;
    }
    return;
  }

  const p = state.player;
  if (input.controlsPressed) state.card = !state.card;
  if (input.pausePressed) {
    state.paused = !state.paused;
    state.card = false;
  }
  if (input.pauseSet && !state.card && !state.bench) state.paused = true;
  if (state.card || state.paused) {
    if (state.card && input.clickPressed) state.card = false;
    else if (state.paused && !state.card && input.clickPressed) state.paused = false;
    return;
  }
  if (state.reading && (input.interactPressed || input.clickPressed || input.inventoryPressed)) {
    state.reading = null;
    input = { ...input, interactPressed: false, inventoryPressed: false };
  }
  if (p.downed) {
    p.downedT += dt;
    if (!state.peers.some((q) => !q.downed)) killPlayer(state, 'NO ONE LEFT.');
    else if (p.downedT > 45) killPlayer(state, 'BLED OUT.');
    input = { ...input, firePressed: false, meleePressed: false, shovePressed: false, interactPressed: false, jumpPressed: false, inventoryPressed: false };
  }
  if (state.mode !== 'playing') return;
  const benchWas = !!state.bench;
  const hp0 = p.health;
  if (state.bench) stepBench(state, input, dt, benchHooks(state));
  if (state.reading || benchWas) {
    input = {
      ...input,
      forward: 0,
      strafe: 0,
      turn: 0,
      lookDelta: 0,
      pitchDelta: 0,
      firePressed: false,
      interactPressed: false,
      inventoryPressed: false,
      meleePressed: false,
      shovePressed: false,
      jumpPressed: false,
      stanceDownPressed: false,
      stanceUpPressed: false,
    };
  }
  if (input.inventoryPressed && !state.mapOpen && !state.bookOpen) {
    state.invOpen = !state.invOpen;
    state.invSel = 0;
  }
  if (input.bookPressed && !state.bookOpen && !state.mapOpen && !state.invOpen && p.climbDir === 0) {
    if (itemCount(p, 'manual')) {
      state.bookOpen = true;
      state.messageT = 0;
      push(state, { type: 'unfold' });
      input = { ...input, bookPressed: false };
    } else say(state, 'NO FIELD MANUAL. LOOK IN DESKS.', 2.4);
  }
  if (input.mapPressed && !state.mapOpen && !state.bookOpen && !state.invOpen && p.sheets.length && p.climbDir === 0) {
    state.mapOpen = true;
    state.mapLevel = state.map.level;
    push(state, { type: 'unfold' });
    input = { ...input, mapPressed: false };
  } else if (input.mapPressed && !p.sheets.length && !state.invOpen) say(state, 'NO MAP.', 2);
  if (state.invOpen) {
    runPack(state, input);
    return;
  }
  if (state.bookOpen) {
    runBookView(state, input);
    input = { ...input, forward: 0, strafe: 0, turn: 0, lookDelta: 0, pitchDelta: 0, firePressed: false, interactPressed: false, meleePressed: false, shovePressed: false, jumpPressed: false, interactHeld: false, pourPressed: false, mapPressed: false };
  }
  if (state.mapOpen) {
    runMapView(state, input);
    input = {
      ...input,
      forward: 0,
      strafe: 0,
      turn: 0,
      lookDelta: 0,
      pitchDelta: 0,
      firePressed: false,
      interactPressed: false,
      meleePressed: false,
      shovePressed: false,
      jumpPressed: false,
      interactHeld: false,
      pourPressed: false,
      flashlightPressed: input.flashlightPressed,
    };
  }
  if (p.climbDir !== 0) {
    input = { ...input, forward: 0, strafe: 0, turn: 0, lookDelta: 0, pitchDelta: 0, firePressed: false, interactPressed: false, meleePressed: false, shovePressed: false, jumpPressed: false, interactHeld: false, pourPressed: false, stanceDownPressed: false, stanceUpPressed: false };
    state.mapOpen = false;
    state.bookOpen = false;
  }

  state.time += dt;
  if (p.pistolCd > 0) p.pistolCd = Math.max(0, p.pistolCd - dt);
  if (p.reachT > 0) p.reachT = Math.max(0, p.reachT - dt);
  if (p.pickT > 0) p.pickT = Math.max(0, p.pickT - dt);
  updateBattery(state, dt, itemHooks(state));
  const here = state.map.rooms.find((r) => p.x >= r.x0 && p.x < r.x1 + 1 && p.y >= r.y0 && p.y < r.y1 + 1);
  const hereId = here ? `${state.map.level}:${here.id}` : state.roomId;
  if (hereId !== state.roomId) {
    state.roomId = hereId;
    state.roomT = here ? 3.4 : 0;
  }
  if (state.roomT > 0) state.roomT = Math.max(0, state.roomT - dt);

  if (input.flashlightPressed) {
    if (p.flashlightOn || p.battery > 0) {
      p.flashlightOn = !p.flashlightOn;
      push(state, { type: 'flashlight_toggle', on: p.flashlightOn });
    } else {
      push(state, { type: 'battery_dead' });
      say(state, 'LIGHT OUT. NEED BATTERY OR MATCHES.', 3);
    }
  }
  if (input.firePressed) firePistol(state);
  if (input.meleePressed) startMelee(state, strikeKind(state), meleeHooks(state));
  if (input.shovePressed) startMelee(state, 'shove', meleeHooks(state));
  updateMelee(state, dt, meleeHooks(state));
  if (input.interactPressed) interact(state);
  if (input.pourPressed || state.pourQ) pour(state, terrainHooks(state));
  state.pourQ = false;
  if (p.pourT > 0) p.pourT = Math.max(0, p.pourT - dt);
  if (p.tapT > 0) p.tapT = Math.max(0, p.tapT - dt);
  updateClimb(state, dt);
  updateSeen(state);

  applyLook(state, input.turn * TURN_SPEED * dt + input.lookDelta, input.pitchDelta ?? 0);

  if (input.stanceDownPressed && p.stance > 0) {
    p.stance = (p.stance - 1) as 0 | 1;
    push(state, { type: 'stance', stance: p.stance });
  }
  if (input.stanceUpPressed && p.stance < 2 && maxStanceAt(state.map, p.x, p.y) > p.stance && p.jumpH <= 0) {
    p.stance = (p.stance + 1) as 1 | 2;
    push(state, { type: 'stance', stance: p.stance });
  }
  if (
    input.jumpPressed &&
    p.stance >= 1 &&
    p.jumpH <= 0 &&
    clearanceAt(state.map, p.x, p.y) >= STANCE_EYE[p.stance] + 0.12
  ) {
    p.jumpV = JUMP_VELOCITY;
    p.jumpH = 0.001;
    push(state, { type: 'jump' });
  }

  const working = updateWork(state, !!input.interactHeld, dt, toolHooks(state));
  updatePit(state, dt);
  const frozen = working || p.fallT > 0 || p.downed || p.climbDir !== 0 || state.mapOpen || state.bookOpen;
  const slow = p.slowT > 0 ? 0.6 : 1;
  const speed = STANCE_SPEED[p.stance] * (p.flashlightOn ? 1 : 0.88) * slow * (p.jumpH > 0 ? 1.4 : 1);
  const fx = Math.cos(p.angle);
  const fy = Math.sin(p.angle);
  const rx = Math.cos(p.angle + Math.PI / 2);
  const ry = Math.sin(p.angle + Math.PI / 2);
  const mx = frozen ? 0 : fx * input.forward * speed + rx * input.strafe * STRAFE_SPEED;
  const my = frozen ? 0 : fy * input.forward * speed + ry * input.strafe * STRAFE_SPEED;
  const moving = !frozen && (Math.abs(input.forward) > 0.05 || Math.abs(input.strafe) > 0.05);
  p.creeping = moving && Math.hypot(input.forward, input.strafe) <= 0.55;
  p.crawling = moving;
  const ox = p.x;
  const oy = p.y;

  if (moving) {
    tryMove(state, p.x + mx * dt, p.y + my * dt);
    p.crawlPhase += Math.hypot(p.x - ox, p.y - oy) * 5.2;
    const intensity = Math.min(1, Math.hypot(mx, my) / speed);
    if (p.jumpH <= 0) push(state, { type: 'crawl', intensity: intensity * (0.6 + 0.2 * p.stance) });
    p.stillT = 0;
    p.noiseT -= dt;
    if (p.noiseT <= 0 && p.jumpH <= 0) {
      p.noiseT = 0.7;
      // Taller and faster is louder; creeping is quiet in any stance.
      makeNoise(state, p.x, p.y, intensity > 0.75 ? STANCE_NOISE_LOUD[p.stance] : STANCE_NOISE_SOFT[p.stance]);
    }
  } else {
    p.stillT += dt;
  }

  if (p.jumpH > 0) {
    p.jumpV -= JUMP_GRAVITY * dt;
    p.jumpH += p.jumpV * dt;
    const room = clearanceAt(state.map, p.x, p.y) - STANCE_EYE[p.stance] - 0.04;
    if (p.jumpH > room) {
      p.jumpH = Math.max(0.001, room);
      p.jumpV = Math.min(p.jumpV, 0);
    }
    if (p.jumpH <= 0) {
      p.jumpH = 0;
      p.jumpV = 0;
      push(state, { type: 'land' });
      makeNoise(state, p.x, p.y, STANCE_NOISE_LOUD[p.stance] * 0.8);
    }
  }
  // Auto-drop when the ceiling comes down.
  const allowed = maxStanceAt(state.map, p.x, p.y);
  if (p.stance > allowed) {
    p.stance = allowed;
    push(state, { type: 'stance', stance: p.stance });
  }
  p.eye += (STANCE_EYE[p.stance] - p.eye) * Math.min(1, dt * 7);
  p.z += (floorAt(state.map, p.x, p.y) - p.z) * Math.min(1, dt * 6);

  if (!state.reducedMotion && Math.floor(state.time * 0.35) !== Math.floor((state.time - dt) * 0.35)) {
    if ((Math.floor(state.time * 7) % 5) === 0) push(state, { type: 'drip' });
  }

  updateTraps(state, ox, oy);
  updateTrapTimers(state, dt);
  if (state.bench && p.health < hp0 - 1e-6) closeBench(state);
  updateDoors(state, dt);
  if (state.mode === 'playing') updateTrapRooms(state, dt, trapHooks(state));
  updateListen(state);
  if (state.mode === 'playing') {
    if (state.coop?.role === 'guest') updateEnemiesGuest(state, dt);
    else updateEnemies(state, dt, hooks(state));
  }
  void FLASHLIGHT_RANGE;

  if (state.mode === 'playing') updateMission(state, dt, missionHooks(state));

  if (state.mode === 'playing' && isExit(state.map, p.x, p.y)) {
    if (!state.mission) {
      state.mode = 'escaped';
      state.escaped = true;
      say(state, 'YOU ESCAPED.', 5);
      push(state, { type: 'escape' });
    } else if (exitAllowed(state, missionHooks(state))) {
      state.mode = 'complete';
      state.escaped = true;
      state.sceneT = 0;
      push(state, { type: 'escape' });
    }
  }
}

/** Short prompt for the nearest thing E would act on, or null. */
export function interactHint(state: SimState): string | null {
  if (state.mode !== 'playing') return null;
  const { player, map } = state;
  for (const trap of map.traps) {
    if (trap.armed && trap.noticed && dist(player.x, player.y, trap.x, trap.y) < 1.15) {
      return trap.kind === 'punji' ? 'CLEAR THE COVER' : 'CLIP THE WIRE';
    }
  }
  return doorPrompt(state);
}

/** The line on the prompt plate for the door in front of you, or null. */
export function doorPrompt(state: SimState): string | null {
  if (state.mode !== 'playing') return null;
  const jammed = trapRoomPrompt(state);
  if (jammed) return jammed;
  const { player } = state;
  const t = doorTarget(state, true);
  if (!t) return null;
  const best = t.door;
  if (best.locked) return player.hasBar ? 'PRY DOOR OPEN' : 'LOCKED. NEED PRYING BAR';
  const noun = best.kind === 'hatch' ? 'DOOR' : best.kind === 'floor' ? 'TRAPDOOR' : 'HATCH';
  if (!best.wantOpen) return `OPEN ${noun}`;
  if (best.kind === 'hatch') return best.open >= 0.98 ? 'CLOSE DOOR' : null;
  if (best.open >= 0.95 && t.d < 0.9) return best.kind === 'floor' ? 'CLIMB DOWN' : 'CLIMB UP';
  return null;
}

/** Raycast helper shared with renderer (pure). */
export interface RayHit {
  dist: number;
  side: 0 | 1;
  mapX: number;
  mapY: number;
  wallX: number;
  /** Index of the closed hatch that was hit, or -1. */
  door: number;
  /** Where the ray passed through portals: from distance d0 on, real = t(unfolded point). */
  segs?: { d0: number; t: Xform }[];
}

export function castRay(
  state: SimState,
  rayAngle: number,
  maxDist: number,
  skipDoor = -1,
): RayHit {
  const { map, player } = state;
  const dirX = Math.cos(rayAngle);
  const dirY = Math.sin(rayAngle);
  let mapX = Math.floor(player.x);
  let mapY = Math.floor(player.y);
  const deltaX = Math.abs(1 / (dirX || 1e-8));
  const deltaY = Math.abs(1 / (dirY || 1e-8));
  let stepX = 0;
  let stepY = 0;
  let sideDistX = 0;
  let sideDistY = 0;
  if (dirX < 0) {
    stepX = -1;
    sideDistX = (player.x - mapX) * deltaX;
  } else {
    stepX = 1;
    sideDistX = (mapX + 1 - player.x) * deltaX;
  }
  if (dirY < 0) {
    stepY = -1;
    sideDistY = (player.y - mapY) * deltaY;
  } else {
    stepY = 1;
    sideDistY = (mapY + 1 - player.y) * deltaY;
  }

  let side: 0 | 1 = 0;
  let hit = false;
  let doorHit = -1;
  let dist = 0;
  const portals = map.portals.length > 0;
  let xf: Xform | null = null;
  let segs: { d0: number; t: Xform }[] | undefined;
  let realX = mapX;
  let realY = mapY;
  for (let i = 0; i < 64 && !hit; i++) {
    if (sideDistX < sideDistY) {
      sideDistX += deltaX;
      mapX += stepX;
      side = 0;
    } else {
      sideDistY += deltaY;
      mapY += stepY;
      side = 1;
    }
    if (xf) {
      const [cx, cy] = applyX(xf, mapX + 0.5, mapY + 0.5);
      realX = Math.floor(cx);
      realY = Math.floor(cy);
    } else {
      realX = mapX;
      realY = mapY;
    }
    if (realX < 0 || realY < 0 || realX >= map.width || realY >= map.height) {
      hit = true;
      dist = maxDist;
      break;
    }
    if (portals) {
      const pi = map.portalAt[realY * map.width + realX]!;
      if (pi >= 0 && (segs?.length ?? 0) < 8) {
        const pt = map.portals[pi]!;
        xf = composeX(pt.t, xf ?? IDENTITY);
        (segs ??= []).push({ d0: side === 0 ? sideDistX - deltaX : sideDistY - deltaY, t: xf });
        const [cx, cy] = applyX(xf, mapX + 0.5, mapY + 0.5);
        realX = Math.floor(cx);
        realY = Math.floor(cy);
      }
    }
    const cell = map.cells[realY * map.width + realX];
    const di = cell === 'wall' ? -1 : map.doorGrid[realY * map.width + realX]!;
    const doorSolid =
      di >= 0 && di !== skipDoor && map.doors[di]!.kind === 'hatch' && map.doors[di]!.open < 0.98;
    if (cell === 'wall' || doorSolid) {
      doorHit = doorSolid ? di : -1;
      hit = true;
      dist = side === 0 ? sideDistX - deltaX : sideDistY - deltaY;
    }
  }
  if (!hit) dist = maxDist;
  dist = Math.min(maxDist, Math.max(0.01, dist));
  let wallX = side === 0 ? player.y + dist * dirY : player.x + dist * dirX;
  wallX -= Math.floor(wallX);
  return { dist, side, mapX: realX, mapY: realY, wallX, door: doorHit, segs };
}
