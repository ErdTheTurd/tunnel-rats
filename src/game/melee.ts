import { hasLOS } from './ai';
import { count } from './items';
import { isSolid } from './map';
import type { Enemy, MeleeKind, SimEvent, SimState } from './types';

export interface MeleeSpec {
  /** Whole swing, wind-up to recovery. Deliberate, not twitchy. */
  dur: number;
  /** Fraction of the swing at which the blow lands. */
  hitAt: number;
  reach: number;
  damage: number;
  /** Noise carried through the tunnels, in steps. A pistol shot is 15. */
  noise: number;
}

export const MELEE: Record<MeleeKind, MeleeSpec> = {
  punch: { dur: 0.7, hitAt: 0.45, reach: 0.8, damage: 0.7, noise: 2.2 },
  stab: { dur: 0.78, hitAt: 0.46, reach: 0.9, damage: 1.15, noise: 1.5 },
  shove: { dur: 0.95, hitAt: 0.38, reach: 0.9, damage: 0, noise: 2.6 },
  takedown: { dur: 1.25, hitAt: 0.5, reach: 0.95, noise: 0.8, damage: 99 },
  whack: { dur: 1.5, hitAt: 0.58, reach: 1.0, damage: 1.3, noise: 5 },
};

export const SHOVE_KNOCK = 0.75;
export const SHOVE_STUN = 1.5;
export const PUNCH_STUN = 0.55;
export const MELEE_COOLDOWN = 0.18;

export interface MeleeHooks {
  push: (e: SimEvent) => void;
  say: (text: string, t?: number) => void;
  noise: (x: number, y: number, r: number) => void;
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function aimed(state: SimState, e: Enemy, reach: number, cone: number): boolean {
  const { player, map } = state;
  const dx = e.x - player.x;
  const dy = e.y - player.y;
  const d = Math.hypot(dx, dy);
  if (d > reach) return false;
  if (d > 0.3 && Math.abs(angleDiff(Math.atan2(dy, dx), player.angle)) > cone) return false;
  return hasLOS(map, player.x, player.y, e.x, e.y);
}

/** An unaware hunter you are right behind, close enough to take quietly. */
export function takedownTarget(state: SimState): Enemy | null {
  if (state.mode !== 'playing') return null;
  const { player, map } = state;
  let best: Enemy | null = null;
  let bestD = MELEE.takedown.reach;
  for (const e of map.enemies) {
    if (e.state === 'dead') continue;
    if (e.state !== 'patrol' && e.state !== 'search' && e.state !== 'sleep') continue;
    if (e.seesPlayer || (e.stunT ?? 0) > 0) continue;
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d > bestD) continue;
    // The player must stand in the hunter's back arc, facing him. A sleeper has no back arc.
    const toPlayer = Math.atan2(player.y - e.y, player.x - e.x);
    if (e.state !== 'sleep' && Math.abs(angleDiff(toPlayer, e.facing)) < 2.0) continue;
    if (!aimed(state, e, MELEE.takedown.reach, 0.55)) continue;
    best = e;
    bestD = d;
  }
  return best;
}

/** The kind of blow V throws right now. */
export function strikeKind(state: SimState): MeleeKind {
  if (takedownTarget(state)) return 'takedown';
  if (state.player.shovelOut && count(state.player, 'shovel') > 0) return 'whack';
  return state.player.knifeOut && count(state.player, 'knife') > 0 ? 'stab' : 'punch';
}

export function startMelee(state: SimState, kind: MeleeKind, hooks: MeleeHooks): boolean {
  const p = state.player;
  if (p.melee || p.meleeCd > 0 || state.mode !== 'playing') return false;
  if (p.jumpH > 0.02) return false;
  p.melee = { kind, t: 0, dur: MELEE[kind].dur, done: false, hand: kind === 'punch' || kind === 'whack' ? (state.time * 7 % 2 < 1 ? 0 : 1) : 0 };
  hooks.push({ type: 'melee', kind, hit: false });
  return true;
}

/** The cover over a spider hole is close and in front, so a blow can land on what waits under it. */
function lidInReach(state: SimState, e: Enemy): boolean {
  const p = state.player;
  const dx = e.x - p.x;
  const dy = e.y - p.y;
  if (Math.hypot(dx, dy) > 1.0) return false;
  return Math.abs(angleDiff(Math.atan2(dy, dx), p.angle)) < 0.6;
}

function killQuietly(state: SimState, e: Enemy, hooks: MeleeHooks): void {
  e.hp = 0;
  e.state = 'dead';
  e.moving = false;
  e.windup = 0;
  state.enemiesKilled += 1;
  hooks.push({ type: 'enemy_die', pan: 0, vol: 0.25 });
}

function resolve(state: SimState, hooks: MeleeHooks): void {
  const p = state.player;
  const m = p.melee!;
  const spec = MELEE[m.kind];
  let landed = false;
  if (m.kind === 'takedown') {
    const e = takedownTarget(state);
    if (e) {
      killQuietly(state, e, hooks);
      hooks.say('SILENT KILL.', 3.4);
      landed = true;
    }
  } else {
    let target: Enemy | null = null;
    let bestD = spec.reach;
    for (const e of state.map.enemies) {
      if (e.state === 'dead') continue;
      if (e.state === 'hidden' && !lidInReach(state, e)) continue;
      if (!aimed(state, e, spec.reach, 0.62) && e.state !== 'hidden') continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= bestD) {
        bestD = d;
        target = e;
      }
    }
    if (target) {
      landed = true;
      if (m.kind === 'shove') {
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        for (let step = 0; step < 6; step++) {
          const nx = target.x + (dx / len) * (SHOVE_KNOCK / 6);
          const ny = target.y + (dy / len) * (SHOVE_KNOCK / 6);
          if (isSolid(state.map, nx + (dx / len) * 0.14, ny + (dy / len) * 0.14)) break;
          target.x = nx;
          target.y = ny;
        }
        target.stunT = SHOVE_STUN;
        target.windup = 0;
        target.attackCd = Math.max(target.attackCd, 1.1);
        target.hitFlash = 0.15;
        target.target = { x: p.x, y: p.y };
        if (target.state !== 'chase') {
          target.state = 'investigate';
          target.path = [];
        }
        hooks.say('SHOVED.', 2.4);
      } else {
        const hurt = target.state === 'sleep' || target.state === 'hidden' ? 3 : spec.damage;
        target.hp -= hurt;
        target.hitFlash = 0.25;
        target.stunT = m.kind === 'whack' ? SHOVE_STUN : PUNCH_STUN;
        target.windup = 0;
        if (target.hp <= 0.05) {
          killQuietly(state, target, hooks);
          hooks.say(m.kind === 'stab' ? 'STABBED.' : 'ENEMY DOWN.', 3);
        } else {
          target.target = { x: p.x, y: p.y };
          target.state = 'chase';
          target.path = [];
          hooks.push({ type: 'enemy_hit', pan: 0 });
        }
      }
    }
  }
  hooks.push({ type: 'melee', kind: m.kind, hit: landed });
  hooks.noise(p.x, p.y, spec.noise);
  m.done = true;
}

export function updateMelee(state: SimState, dt: number, hooks: MeleeHooks): void {
  const p = state.player;
  if (p.meleeCd > 0) p.meleeCd = Math.max(0, p.meleeCd - dt);
  const m = p.melee;
  if (!m) return;
  m.t += dt;
  if (!m.done && m.t >= m.dur * MELEE[m.kind].hitAt) resolve(state, hooks);
  if (m.t >= m.dur) {
    p.melee = null;
    p.meleeCd = MELEE_COOLDOWN;
  }
}

export function meleeHint(state: SimState): string | null {
  if (state.mode !== 'playing' || state.player.melee) return null;
  return takedownTarget(state) ? 'TAKE HIM DOWN' : null;
}
