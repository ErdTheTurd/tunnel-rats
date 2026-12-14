import {
  DT,
  FLASHLIGHT_RANGE,
  LISTEN_TRIGGER_DIST,
  MOVE_SPEED,
  PISTOL_AMMO_START,
  PISTOL_COOLDOWN,
  PITCH_LIMIT,
  PLAYER_RADIUS,
  STRAFE_SPEED,
  TRAP_DAMAGE,
  TURN_SPEED,
} from './constants';
import { createMissionMap, floorAt, isExit, isSolid } from './map';
import type { InputFrame, SimEvent, SimState, Trap } from './types';

export function createSim(reducedMotion = false): SimState {
  const map = createMissionMap();
  return {
    mode: 'title',
    map,
    player: {
      x: map.spawnX,
      y: map.spawnY,
      angle: map.spawnAngle,
      health: 1,
      ammo: PISTOL_AMMO_START,
      flashlightOn: true,
      pistolCd: 0,
      crawling: false,
      pitch: 0,
      z: floorAt(map, map.spawnX, map.spawnY),
      crawlPhase: 0,
    },
    time: 0,
    events: [],
    message: null,
    messageT: 0,
    reducedMotion,
    escaped: false,
    died: false,
    trapsDisarmed: 0,
    listenHeard: 0,
  };
}

export function startMission(state: SimState): void {
  const map = createMissionMap();
  state.map = map;
  state.player = {
    x: map.spawnX,
    y: map.spawnY,
    angle: map.spawnAngle,
    health: 1,
    ammo: PISTOL_AMMO_START,
    flashlightOn: true,
    pistolCd: 0,
    crawling: false,
    pitch: 0,
    z: floorAt(map, map.spawnX, map.spawnY),
    crawlPhase: 0,
  };
  state.mode = 'playing';
  state.time = 0;
  state.escaped = false;
  state.died = false;
  state.trapsDisarmed = 0;
  state.listenHeard = 0;
  state.message = 'Move slow. Watch the floor. Listen.';
  state.messageT = 4;
  push(state, { type: 'flashlight_toggle', on: true });
}

function push(state: SimState, e: SimEvent): void {
  state.events.push(e);
}

export function drainEvents(state: SimState): SimEvent[] {
  const out = state.events;
  state.events = [];
  return out;
}

function tryMove(state: SimState, nx: number, ny: number): void {
  const r = PLAYER_RADIUS;
  const { player, map } = state;
  if (!isSolid(map, nx, player.y) && !isSolid(map, nx - r, player.y) && !isSolid(map, nx + r, player.y)) {
    player.x = nx;
  }
  if (!isSolid(map, player.x, ny) && !isSolid(map, player.x, ny - r) && !isSolid(map, player.x, ny + r)) {
    player.y = ny;
  }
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
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.hypot(dx, dy);
}

function facingTrap(playerAngle: number, trap: Trap): boolean {
  // Looking roughly along the corridor toward the wire.
  let da = playerAngle - trap.facing;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  return Math.abs(da) < 0.7 || Math.abs(Math.abs(da) - Math.PI) < 0.7;
}

function updateTraps(state: SimState, dt: number): void {
  const { player, map } = state;
  for (const trap of map.traps) {
    if (!trap.armed) continue;
    const d = dist(player.x, player.y, trap.x, trap.y);
    if (
      !trap.noticed &&
      d < 1.6 &&
      player.flashlightOn &&
      facingTrap(player.angle, trap)
    ) {
      trap.noticed = true;
      state.message = 'Tripwire. Thin as fishing line. Stop.';
      state.messageT = 3.5;
      push(state, { type: 'trap_click' });
    }

    if (d < 0.42) {
      // Stepped through — trigger unless player is carefully stopped and noticed.
      const moving = player.crawling;
      if (trap.noticed && !moving) {
        // Standing still on a noticed wire: disarm by waiting / interact handled elsewhere.
        continue;
      }
      trap.armed = false;
      player.health -= TRAP_DAMAGE;
      state.message = 'Wire snaps. Punji teeth wait below.';
      state.messageT = 3;
      push(state, { type: 'trap_trigger' });
      push(state, { type: 'hurt' });
      if (player.health <= 0) {
        player.health = 0;
        state.mode = 'dead';
        state.died = true;
        push(state, { type: 'die' });
      }
    } else if (trap.noticed && d < 0.85 && !player.crawling) {
      // Disarm: crawl past slowly while noticed — spend a beat crouching still then inch.
      // Handled via interact below; idle disarm timer:
      trap.noticed = true;
    }
  }
  void dt;
}

function disarmNearest(state: SimState): void {
  const { player, map } = state;
  for (const trap of map.traps) {
    if (!trap.armed || !trap.noticed) continue;
    if (dist(player.x, player.y, trap.x, trap.y) < 1.1) {
      trap.armed = false;
      state.trapsDisarmed += 1;
      state.message = 'Wire clipped. Path clear.';
      state.messageT = 2.5;
      push(state, { type: 'trap_click' });
      return;
    }
  }
}

function updateListen(state: SimState): void {
  const { player, map } = state;
  for (const lp of map.listenPoints) {
    if (lp.fired) continue;
    if (dist(player.x, player.y, lp.x, lp.y) < LISTEN_TRIGGER_DIST) {
      lp.fired = true;
      state.listenHeard += 1;
      state.message = 'Something scrapes ahead. Hold still.';
      state.messageT = 3.5;
      push(state, { type: 'listen_cue' });
      push(state, { type: 'distant_scrape' });
    }
  }
}

function firePistol(state: SimState): void {
  const { player } = state;
  if (player.pistolCd > 0 || player.ammo <= 0) return;
  player.ammo -= 1;
  player.pistolCd = PISTOL_COOLDOWN;
  push(state, { type: 'pistol_fire' });
  state.message = player.ammo === 0 ? 'Slide locks. Empty.' : 'Muzzle flash eats the dark.';
  state.messageT = 1.8;
}

/**
 * One fixed timestep. Pure: no DOM. Events queue here and are drained by the host.
 */
export function stepSim(state: SimState, input: InputFrame, dt = DT): void {
  if (state.messageT > 0) {
    state.messageT = Math.max(0, state.messageT - dt);
    if (state.messageT === 0) state.message = null;
  }

  if (state.mode === 'title') {
    if (input.startPressed) startMission(state);
    return;
  }

  if (state.mode === 'dead' || state.mode === 'escaped') {
    if (input.startPressed) {
      state.mode = 'title';
      state.message = null;
    }
    return;
  }

  // playing
  state.time += dt;
  const p = state.player;
  if (p.pistolCd > 0) p.pistolCd = Math.max(0, p.pistolCd - dt);

  if (input.flashlightPressed) {
    p.flashlightOn = !p.flashlightOn;
    push(state, { type: 'flashlight_toggle', on: p.flashlightOn });
  }
  if (input.firePressed) firePistol(state);
  if (input.interactPressed) disarmNearest(state);

  p.angle += input.turn * TURN_SPEED * dt + input.lookDelta;
  p.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, p.pitch + (input.pitchDelta ?? 0)));
  while (p.angle > Math.PI) p.angle -= Math.PI * 2;
  while (p.angle < -Math.PI) p.angle += Math.PI * 2;

  const speed = MOVE_SPEED * (p.flashlightOn ? 1 : 0.88);
  const fx = Math.cos(p.angle);
  const fy = Math.sin(p.angle);
  const rx = Math.cos(p.angle + Math.PI / 2);
  const ry = Math.sin(p.angle + Math.PI / 2);
  const mx = fx * input.forward * speed + rx * input.strafe * STRAFE_SPEED;
  const my = fy * input.forward * speed + ry * input.strafe * STRAFE_SPEED;
  const moving = Math.abs(input.forward) > 0.05 || Math.abs(input.strafe) > 0.05;
  p.crawling = moving;

  if (moving) {
    const ox = p.x;
    const oy = p.y;
    tryMove(state, p.x + mx * dt, p.y + my * dt);
    p.crawlPhase += Math.hypot(p.x - ox, p.y - oy) * 5.2;
    push(state, { type: 'crawl', intensity: Math.min(1, Math.hypot(mx, my) / MOVE_SPEED) });
  }

  p.z += (floorAt(state.map, p.x, p.y) - p.z) * Math.min(1, dt * 6);

  // Ambient drip cadence
  if (!state.reducedMotion && Math.floor(state.time * 0.35) !== Math.floor((state.time - dt) * 0.35)) {
    if ((Math.floor(state.time * 7) % 5) === 0) push(state, { type: 'drip' });
  }

  updateTraps(state, dt);
  updateListen(state);

  // Flashlight range used by renderer; keep reference for future AI.
  void FLASHLIGHT_RANGE;

  if (isExit(state.map, p.x, p.y)) {
    state.mode = 'escaped';
    state.escaped = true;
    state.message = 'Daylight. You made it out.';
    state.messageT = 5;
    push(state, { type: 'escape' });
  }
}

/** Raycast helper shared with renderer (pure). */
export interface RayHit {
  dist: number;
  side: 0 | 1;
  mapX: number;
  mapY: number;
  wallX: number;
}

export function castRay(
  state: SimState,
  rayAngle: number,
  maxDist: number,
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
  let dist = 0;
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
    if (mapX < 0 || mapY < 0 || mapX >= map.width || mapY >= map.height) {
      hit = true;
      dist = maxDist;
      break;
    }
    const cell = map.cells[mapY * map.width + mapX];
    if (cell === 'wall') {
      hit = true;
      dist = side === 0 ? sideDistX - deltaX : sideDistY - deltaY;
    }
  }
  if (!hit) dist = maxDist;
  dist = Math.min(maxDist, Math.max(0.01, dist));
  let wallX = side === 0 ? player.y + dist * dirY : player.x + dist * dirX;
  wallX -= Math.floor(wallX);
  return { dist, side, mapX, mapY, wallX };
}
