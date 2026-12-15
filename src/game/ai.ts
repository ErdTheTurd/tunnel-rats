import { findPath } from './levels';
import { isSolid } from './map';
import type { Enemy, EnemyState, SimEvent, SimState, TunnelMap } from './types';

export interface AiHooks {
  push(e: SimEvent): void;
  hurt(amount: number, cause: string, peer?: string): void;
  noise(x: number, y: number, r: number): void;
}

/** Who a hunter is paying attention to: the local player, or a teammate in a co-op run. */
interface Actor {
  x: number;
  y: number;
  angle: number;
  flashlightOn: boolean;
  stillT: number;
  peer?: string;
}

function nearestActor(state: SimState, e: Enemy): Actor {
  const local = state.player;
  let best: Actor = local;
  if (!state.peers.length) return best;
  let bd = local.downed ? Infinity : Math.hypot(local.x - e.x, local.y - e.y);
  for (const q of state.peers) {
    if (q.downed || q.level !== state.map.level) continue;
    const d = Math.hypot(q.x - e.x, q.y - e.y);
    if (d < bd) {
      bd = d;
      best = { x: q.x, y: q.y, angle: q.angle, flashlightOn: q.flashlightOn, stillT: q.stillT, peer: q.id };
    }
  }
  return best;
}

export const ENEMY_SPEED = { patrol: 0.36, investigate: 0.5, chase: 0.6, search: 0.3 } as const;
export const ENEMY_RADIUS = 0.16;
export const MELEE_RANGE = 0.78;
export const MELEE_DAMAGE = 0.34;
/** How far a hunter sees a lit target in its view cone. */
export const SEE_LIT = 11;
/** How far a hunter notices you with no light, if you move. */
export const SEE_DARK_MOVING = 1.5;
/** ...and if you hold still in the dark. */
export const SEE_DARK_STILL = 0.8;
export const LOSE_TIME = 3.2;
export const SEARCH_TIME = 5;

export function hasLOS(map: TunnelMap, x0: number, y0: number, x1: number, y1: number): boolean {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.ceil(d / 0.12);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (isSolid(map, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
  }
  return true;
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function setState(e: Enemy, s: EnemyState): void {
  if (e.state === s) return;
  e.state = s;
  e.path = [];
  e.repathT = 0;
  e.stateT = s === 'search' ? SEARCH_TIME : 0;
}

function stereo(state: SimState, e: Enemy): { pan: number; vol: number } {
  const p = state.player;
  const dx = e.x - p.x;
  const dy = e.y - p.y;
  const d = Math.hypot(dx, dy) || 1e-6;
  const rx = Math.cos(p.angle + Math.PI / 2);
  const ry = Math.sin(p.angle + Math.PI / 2);
  const pan = Math.max(-1, Math.min(1, (dx * rx + dy * ry) / d));
  let vol = Math.pow(Math.max(0, 1 - d / 10), 1.4);
  if (!hasLOS(state.map, p.x, p.y, e.x, e.y)) vol *= 0.5;
  return { pan, vol };
}

export function enemyStereo(state: SimState, e: Enemy): { pan: number; vol: number } {
  return stereo(state, e);
}

function moveEnemy(map: TunnelMap, e: Enemy, tx: number, ty: number, speed: number, dt: number): boolean {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-4) return true;
  const ux = dx / d;
  const uy = dy / d;
  // Turn toward the heading rather than snapping.
  const want = Math.atan2(uy, ux);
  e.facing += Math.max(-4 * dt, Math.min(4 * dt, angleDiff(want, e.facing)));
  const step = Math.min(d, speed * dt);
  const nx = e.x + ux * step;
  const ny = e.y + uy * step;
  const r = ENEMY_RADIUS;
  let moved = false;
  if (!isSolid(map, nx + Math.sign(ux) * r, e.y)) {
    e.x = nx;
    moved = true;
  }
  if (!isSolid(map, e.x, ny + Math.sign(uy) * r)) {
    e.y = ny;
    moved = true;
  }
  return moved;
}

function openDoorsAhead(map: TunnelMap, e: Enemy, hooks: AiHooks): boolean {
  const nx = Math.floor(e.x + Math.cos(e.facing) * 0.5);
  const ny = Math.floor(e.y + Math.sin(e.facing) * 0.5);
  const di = map.doorGrid[ny * map.width + nx] ?? -1;
  if (di < 0) return false;
  const d = map.doors[di]!;
  if (d.kind !== 'hatch' || d.open >= 0.98) return false;
  if (d.slam) return true;
  if (!d.wantOpen) {
    d.wantOpen = true;
    hooks.push({ type: 'door_creak', kind: 'hatch' });
    hooks.noise(d.x + 0.5, d.y + 0.5, 4);
  }
  return true;
}

function followPath(map: TunnelMap, e: Enemy, speed: number, dt: number, hooks: AiHooks): boolean {
  while (e.path.length && Math.hypot(e.path[0]!.x - e.x, e.path[0]!.y - e.y) < 0.12) e.path.shift();
  const next = e.path[0];
  if (!next) return false;
  e.facing += 0;
  const blocked = openDoorsAhead(map, e, hooks);
  if (blocked) return true;
  return moveEnemy(map, e, next.x, next.y, speed, dt);
}

function goTo(map: TunnelMap, e: Enemy, x: number, y: number, speed: number, dt: number, hooks: AiHooks, repath: boolean): boolean {
  if (repath || !e.path.length) {
    e.path = findPath(map, e.x, e.y, x, y);
    e.repathT = 0.6;
  }
  if (!e.path.length) return moveEnemy(map, e, x, y, speed, dt);
  return followPath(map, e, speed, dt, hooks);
}

const WAKE_TIME = 1.1;
const AMBUSH_RANGE = 1.15;
const LUNGE_TIME = 0.45;
const SLEEP_LIGHT_TIME = 2.6;

/** Sleepers breathe in the dark, ambushers wait in their hole; both give a sound before they move. */
function updateHidden(state: SimState, e: Enemy, dt: number, hooks: AiHooks): void {
  const actor = nearestActor(state, e);
  const d = Math.hypot(actor.x - e.x, actor.y - e.y);
  const los = hasLOS(state.map, e.x, e.y, actor.x, actor.y);
  e.moving = false;
  e.seesPlayer = false;
  e.voiceT -= dt;
  if (e.state === 'sleep') {
    e.alert = 0;
    // A torch held on the face wakes him slowly.
    const toward = Math.abs(angleDiff(Math.atan2(e.y - actor.y, e.x - actor.x), actor.angle)) < 0.5;
    if (actor.flashlightOn && los && d < 4.5 && toward) e.lightT = (e.lightT ?? 0) + dt;
    else e.lightT = Math.max(0, (e.lightT ?? 0) - dt * 0.5);
    if ((e.lightT ?? 0) > SLEEP_LIGHT_TIME || (los && d < 0.55 && actor.stillT < 0.1)) wake(state, e, actor, hooks);
    if (e.voiceT <= 0) {
      e.voiceT = 2.6 + (e.id % 3) * 0.4;
      const s = stereo(state, e);
      if (s.vol > 0.02) hooks.push({ type: 'enemy_sound', kind: 'snore', ...s });
    }
    return;
  }
  if (e.state === 'waking') {
    e.stateT += dt;
    e.alert = 0.6;
    if (e.stateT >= WAKE_TIME) {
      setState(e, 'investigate');
      e.target = e.target ?? { x: actor.x, y: actor.y };
    }
    return;
  }
  if (e.state === 'hidden') {
    e.alert = 0;
    if (e.voiceT <= 0) {
      e.voiceT = 3.2 + (e.id % 3) * 0.6;
      const s = stereo(state, e);
      if (s.vol > 0.02 && d < 6) hooks.push({ type: 'enemy_sound', kind: 'breath', ...s });
    }
    if (los && d < AMBUSH_RANGE) {
      e.state = 'lunge';
      e.stateT = 0;
      e.facing = Math.atan2(actor.y - e.y, actor.x - e.x);
      hooks.push({ type: 'lid_pop' });
      hooks.noise(e.x, e.y, 5);
    }
    return;
  }
  e.stateT += dt;
  e.alert = 1;
  e.facing = Math.atan2(actor.y - e.y, actor.x - e.x);
  if (e.stateT >= LUNGE_TIME) {
    e.target = { x: actor.x, y: actor.y };
    setState(e, 'chase');
    e.windup = 0.35;
    e.role = 'patrol';
  }
}

function wake(state: SimState, e: Enemy, actor: Actor, hooks: AiHooks): void {
  e.state = 'waking';
  e.stateT = 0;
  e.lightT = 0;
  e.target = { x: actor.x, y: actor.y };
  hooks.push({ type: 'wake' });
  const s = stereo(state, e);
  if (s.vol > 0.02) hooks.push({ type: 'enemy_sound', kind: 'whisper', ...s });
}

export function updateEnemies(state: SimState, dt: number, hooks: AiHooks): void {
  const { map } = state;
  for (const e of map.enemies) {
    if (e.state === 'dead') {
      e.deadT += dt;
      continue;
    }
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.attackCd = Math.max(0, e.attackCd - dt);
    if ((e.stunT ?? 0) > 0) {
      e.stunT = Math.max(0, e.stunT! - dt);
      e.moving = false;
      e.windup = 0;
      continue;
    }
    if (e.state === 'sleep' || e.state === 'waking' || e.state === 'hidden' || e.state === 'lunge') {
      updateHidden(state, e, dt, hooks);
      continue;
    }
    const player = nearestActor(state, e);
    e.repathT -= dt;
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const d = Math.hypot(dx, dy);
    const los = hasLOS(map, e.x, e.y, player.x, player.y);
    const inCone = Math.abs(angleDiff(Math.atan2(dy, dx), e.facing)) < 1.15;
    const stillDark = !player.flashlightOn && player.stillT > 1.2;
    let sees = false;
    if (los) {
      if (player.flashlightOn) sees = d < SEE_LIT && (inCone || d < 1.2);
      else sees = d < (stillDark ? SEE_DARK_STILL : SEE_DARK_MOVING) && (inCone || d < 0.5);
    }
    // The beam itself gives you away to anyone who can see where it falls.
    const beamSeen =
      player.flashlightOn && los && d < 14 && Math.abs(angleDiff(Math.atan2(-dy, -dx), e.facing)) < 1.7;
    e.seesPlayer = sees;

    if (sees) {
      e.target = { x: player.x, y: player.y };
      e.stateT = 0;
      if (e.state !== 'chase') {
        setState(e, 'chase');
        hooks.push({ type: 'enemy_sound', kind: 'whisper', ...stereo(state, e) });
        e.voiceT = 2;
      }
    } else if (beamSeen && e.state !== 'chase') {
      if (e.state !== 'investigate' || !e.target || Math.hypot(e.target.x - player.x, e.target.y - player.y) > 2) {
        e.target = { x: player.x, y: player.y };
        setState(e, 'investigate');
      }
    }
    e.alert = e.state === 'chase' ? 1 : e.state === 'investigate' ? 0.6 : e.state === 'search' ? 0.35 : 0;

    let moved = false;
    switch (e.state) {
      case 'patrol': {
        const wp = e.patrol[e.patrolIdx % e.patrol.length]!;
        if (e.stateT > 0) {
          e.stateT -= dt;
          e.facing += Math.sin(state.time * 0.9 + e.id) * dt * 0.6;
          break;
        }
        if (Math.hypot(wp.x - e.x, wp.y - e.y) < 0.3) {
          e.patrolIdx += 1;
          e.stateT = 1.5 + (e.id % 3) * 0.6;
          e.path = [];
          break;
        }
        moved = goTo(map, e, wp.x, wp.y, ENEMY_SPEED.patrol, dt, hooks, e.repathT <= 0 && !e.path.length);
        break;
      }
      case 'investigate': {
        const t = e.target;
        if (!t) {
          setState(e, 'search');
          break;
        }
        if (Math.hypot(t.x - e.x, t.y - e.y) < 0.4) {
          setState(e, 'search');
          break;
        }
        moved = goTo(map, e, t.x, t.y, ENEMY_SPEED.investigate, dt, hooks, !e.path.length);
        break;
      }
      case 'chase': {
        const t = e.target ?? { x: player.x, y: player.y };
        if (sees && d < 3.2 && los) {
          moved = moveEnemy(map, e, player.x, player.y, ENEMY_SPEED.chase, dt) && d > MELEE_RANGE * 0.8;
        } else {
          moved = goTo(map, e, t.x, t.y, ENEMY_SPEED.chase, dt, hooks, e.repathT <= 0);
        }
        if (!sees) {
          e.stateT += dt;
          const there = Math.hypot(t.x - e.x, t.y - e.y) < 0.4;
          if (there || e.stateT > LOSE_TIME) setState(e, 'search');
        }
        break;
      }
      case 'search': {
        e.stateT -= dt;
        e.facing += dt * 0.9 * (e.id % 2 ? 1 : -1);
        if (e.stateT <= 0) {
          e.patrolIdx = 0;
          setState(e, 'patrol');
          e.stateT = 0.5;
        }
        break;
      }
      default:
        break;
    }
    e.moving = moved;
    if (moved) e.walkPhase += dt * (e.state === 'chase' ? 7 : 4.6);

    // Melee: wind up, then a short reach; stepping back out of reach dodges it.
    if (e.state === 'chase' && los && d < MELEE_RANGE && e.attackCd <= 0) {
      if (e.windup <= 0) e.windup = 0.5;
    }
    if (e.windup > 0) {
      e.windup -= dt;
      e.facing += angleDiff(Math.atan2(dy, dx), e.facing) * Math.min(1, dt * 8);
      if (e.windup <= 0) {
        e.attackCd = 1.4;
        if (d < MELEE_RANGE + 0.12 && los) {
          hooks.push({ type: 'melee_hit' });
          hooks.hurt(MELEE_DAMAGE, 'KNIFE ATTACK.', player.peer);
        }
      }
    }

    // Audio tells, placed in stereo around the player.
    e.stepT -= dt;
    if (moved && e.stepT <= 0) {
      e.stepT = e.state === 'chase' ? 0.38 : 0.66;
      const s = stereo(state, e);
      if (s.vol > 0.02) hooks.push({ type: 'enemy_sound', kind: 'step', ...s });
    }
    e.voiceT -= dt;
    if (e.voiceT <= 0) {
      const s = stereo(state, e);
      if (e.state === 'chase' || e.state === 'investigate' || e.state === 'search') {
        e.voiceT = 2.4 + (e.id % 3) * 0.5;
        if (s.vol > 0.02) hooks.push({ type: 'enemy_sound', kind: 'whisper', ...s });
      } else {
        e.voiceT = 4 + (e.id % 4);
        if (s.vol > 0.02) hooks.push({ type: 'enemy_sound', kind: 'scrape', ...s });
      }
    }
  }
}

/** A noise at (x,y) that carries `radius` steps through the tunnels. */
export function alertEnemies(
  state: SimState,
  x: number,
  y: number,
  radius: number,
  dist: Int16Array,
): void {
  const { map } = state;
  for (const e of map.enemies) {
    if (e.state === 'dead') continue;
    const d = dist[Math.floor(e.y) * map.width + Math.floor(e.x)]!;
    if (d < 0 || d > radius) continue;
    if (e.state === 'chase' && e.seesPlayer) continue;
    if (e.state === 'hidden' || e.state === 'lunge' || e.state === 'waking') continue;
    e.target = { x, y };
    if (e.state === 'sleep') {
      e.state = 'waking';
      e.stateT = 0;
      e.lightT = 0;
      continue;
    }
    if (e.state === 'chase') {
      e.path = [];
      continue;
    }
    setState(e, 'investigate');
    e.path = [];
  }
}

/** A guest does not think for the hunters: it eases them toward what the host said and gives them their sounds. */
export function updateEnemiesGuest(state: SimState, dt: number): void {
  const { map, player } = state;
  for (const e of map.enemies) {
    if (e.state === 'dead') {
      e.deadT += dt;
      continue;
    }
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.nx !== undefined && e.ny !== undefined) {
      const k = Math.min(1, dt * 10);
      e.x += (e.nx - e.x) * k;
      e.y += (e.ny - e.y) * k;
    }
    if (e.moving) e.walkPhase += dt * (e.state === 'chase' ? 7 : 4.6);
    const d = Math.hypot(player.x - e.x, player.y - e.y);
    if (d > 11) continue;
    e.stepT -= dt;
    if (e.moving && e.stepT <= 0) {
      e.stepT = e.state === 'chase' ? 0.38 : 0.66;
      const s = stereo(state, e);
      if (s.vol > 0.02) state.events.push({ type: 'enemy_sound', kind: 'step', ...s });
    }
    e.voiceT -= dt;
    if (e.voiceT <= 0) {
      const s = stereo(state, e);
      const kind = e.state === 'sleep' ? 'snore' : e.state === 'hidden' ? 'breath' : e.state === 'chase' || e.state === 'investigate' || e.state === 'search' ? 'whisper' : 'scrape';
      e.voiceT = kind === 'snore' ? 2.6 : kind === 'breath' ? 3.2 : kind === 'whisper' ? 2.4 : 4 + (e.id % 4);
      if (s.vol > 0.02 && (kind !== 'breath' || d < 6)) state.events.push({ type: 'enemy_sound', kind, ...s });
    }
  }
}
