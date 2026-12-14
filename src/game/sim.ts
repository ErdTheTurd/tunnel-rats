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
  TURN_SPEED,
} from './constants';
import { alertEnemies, enemyStereo, updateEnemies, type AiHooks } from './ai';
import { bfsDistances, createLevels } from './levels';
import { floorAt, isExit, isSolid } from './map';
import type { Door, Enemy, InputFrame, PlayerState, SimEvent, SimState, Trap, TrapKind, TunnelMap } from './types';

function freshPlayer(map: TunnelMap): PlayerState {
  return {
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
    hasBar: false,
    stillT: 0,
    noiseT: 0,
  };
}

export function createSim(reducedMotion = false): SimState {
  const levels = createLevels();
  const map = levels[0]!;
  return {
    mode: 'title',
    map,
    levels,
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
  };
}

export function startMission(state: SimState): void {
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

function say(state: SimState, text: string, t = 3): void {
  state.message = text;
  state.messageT = t;
}

/** Sound carries through the tunnels by walking distance, not through clay. */
export function makeNoise(state: SimState, x: number, y: number, radius: number): void {
  const { map } = state;
  state.noises.push({ x, y, r: radius, t: 0 });
  if (state.noises.length > 8) state.noises.shift();
  if (!map.enemies.length) return;
  const dist = bfsDistances(map, Math.floor(x), Math.floor(y), Math.ceil(radius));
  alertEnemies(state, x, y, radius, dist);
}

function hurtPlayer(state: SimState, amount: number, cause: string): void {
  const p = state.player;
  if (state.mode !== 'playing' || amount <= 0) return;
  p.health = Math.max(0, p.health - amount);
  state.flash = Math.max(state.flash, Math.min(0.7, amount));
  state.shake = Math.max(state.shake, Math.min(1, amount + 0.2));
  push(state, { type: 'hurt' });
  if (p.health <= 0) {
    state.mode = 'dead';
    state.died = true;
    state.deadT = 0;
    state.deathCause = cause;
    push(state, { type: 'die' });
  }
}

const hooks = (state: SimState): AiHooks => ({
  push: (e) => push(state, e),
  hurt: (a, c) => hurtPlayer(state, a, c),
  noise: (x, y, r) => makeNoise(state, x, y, r),
});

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
  if (kind === 'punji') return d < 0.6 ? 0.6 : 0;
  if (kind === 'grenade') return d < 1.5 ? 1.2 : d < 3 ? 0.55 : d < 4.5 ? 0.2 : 0;
  return d < 1.2 ? 1.2 : d < 2.4 ? 0.6 : d < 3.6 ? 0.25 : 0;
}

const TRAP_TEXT: Record<TrapKind, { msg: string; cause: string }> = {
  tripwire: { msg: 'The wire snaps. The charge goes off.', cause: 'THE WIRE TOOK YOU.' },
  grenade: { msg: 'A pin clatters free. Grenade.', cause: 'A GRENADE IN THE DARK.' },
  punji: { msg: 'The cover gives way. Stakes.', cause: 'PUNJI STAKES.' },
};

/** Sets a trap off. `from` is where the player was when it happened (for blast damage). */
export function triggerTrap(state: SimState, trap: Trap): void {
  if (!trap.armed) return;
  trap.armed = false;
  trap.noticed = true;
  trap.triggered = true;
  const p = state.player;
  const d = dist(p.x, p.y, trap.x, trap.y);
  const text = TRAP_TEXT[trap.kind];
  say(state, text.msg, 3);
  push(state, { type: 'trap_trigger', kind: trap.kind });
  push(state, { type: 'blast', kind: trap.kind });
  if (trap.kind !== 'punji') {
    push(state, { type: 'ring' });
    state.flash = 1;
    state.shake = 1;
    state.blastT = 0;
    makeNoise(state, trap.x, trap.y, 18);
  } else {
    state.shake = Math.max(state.shake, 0.5);
    makeNoise(state, trap.x, trap.y, 8);
  }
  hurtPlayer(state, blastDamage(trap.kind, d), text.cause);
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
  for (const trap of map.traps) {
    if (!trap.armed) continue;
    const d = dist(player.x, player.y, trap.x, trap.y);
    if (!trap.noticed) {
      if (trap.kind === 'punji') {
        const dir = Math.abs(angleTo(state, trap.x, trap.y)) < 0.8;
        if (d < 0.95 || (d < 1.5 && player.flashlightOn && dir)) {
          trap.noticed = true;
          say(state, 'The floor is wrong here. Brush and sticks. A pit.', 3.5);
        }
      } else if (d < 1.6 && player.flashlightOn && facingTrap(player.angle, trap)) {
        trap.noticed = true;
        say(
          state,
          trap.kind === 'grenade' ? 'A wire, and a tin can with a grenade in it. Stop.' : 'Tripwire. Thin as fishing line. Stop.',
          3.5,
        );
      }
    }
    if (trap.kind === 'punji') {
      if (Math.abs(player.x - trap.x) < 0.36 && Math.abs(player.y - trap.y) < 0.36) triggerTrap(state, trap);
    } else if (segmentCrossed(trap, ox, oy, player.x, player.y)) {
      triggerTrap(state, trap);
    }
  }
}

function disarmNearest(state: SimState): boolean {
  const { player, map } = state;
  for (const trap of map.traps) {
    if (!trap.armed || !trap.noticed) continue;
    if (dist(player.x, player.y, trap.x, trap.y) < 1.15) {
      trap.armed = false;
      state.trapsDisarmed += 1;
      say(state, trap.kind === 'punji' ? 'Cover pulled aside. You mark the pit and go around.' : 'Wire clipped. Path clear.', 2.8);
      push(state, { type: 'trap_click' });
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
      say(state, 'Something scrapes ahead. Hold still.', 3.5);
      push(state, { type: 'listen_cue' });
      push(state, { type: 'distant_scrape' });
    }
  }
}

function doorCentre(d: Door): { x: number; y: number } {
  return { x: d.x + 0.5, y: d.y + 0.5 };
}

function updateDoors(state: SimState, dt: number): void {
  const { map, player } = state;
  for (const door of map.doors) {
    const c = doorCentre(door);
    const d = dist(player.x, player.y, c.x, c.y);
    if (door.hidden && !door.revealed) {
      const looking = Math.abs(angleTo(state, c.x, c.y)) < 0.6;
      if (d < 1.0 || (d < 2.4 && player.flashlightOn && looking)) {
        door.revealed = true;
        say(state, door.kind === 'floor' ? 'A trapdoor. Packed earth over planks.' : 'A hatch in the ceiling.', 3.5);
      } else if (d < 2.2 && !door.hinted) {
        door.hinted = true;
        say(state, door.kind === 'floor' ? 'The floor sounds hollow here.' : 'Cooler air falls from above.', 3);
      }
    }
    const target = door.wantOpen ? 1 : 0;
    if (door.open !== target) {
      const sp = (door.kind === 'hatch' ? 1.1 : 0.9) * dt;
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
  say(state, door.kind === 'floor' ? 'You lower yourself into the dark below.' : 'You haul yourself up through the hatch.', 3.2);
  makeNoise(state, c.x, c.y, 3);
}

function interact(state: SimState): void {
  const { player, map } = state;
  if (disarmNearest(state)) return;
  let best: Door | null = null;
  let bestD = 1.25;
  for (const door of map.doors) {
    if (door.hidden && !door.revealed) continue;
    const c = doorCentre(door);
    const d = dist(player.x, player.y, c.x, c.y);
    if (d < bestD) {
      best = door;
      bestD = d;
    }
  }
  if (!best) return;
  if (best.locked) {
    if (!player.hasBar) {
      push(state, { type: 'door_locked' });
      say(state, 'Barred from the far side. You need something to pry it.', 3.2);
      return;
    }
    best.locked = false;
    best.material = 'bamboo';
    map.wallTex[best.y * map.width + best.x] = 6;
    say(state, 'The bar bites. The hasp tears out of the wood.', 3);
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
  if (best.open >= 0.95 && bestD < 0.9) travel(state, best);
}

function updatePickups(state: SimState): void {
  const { player, map } = state;
  for (let i = map.props.length - 1; i >= 0; i--) {
    const prop = map.props[i]!;
    if (!prop.pickup) continue;
    if (dist(player.x, player.y, prop.x, prop.y) > 0.5) continue;
    map.props.splice(i, 1);
    push(state, { type: 'pickup', item: prop.kind });
    if (prop.kind === 'ammo') {
      player.ammo = Math.min(12, player.ammo + 4);
      say(state, 'Four rounds in a rag. Loose, but good.', 3);
    } else if (prop.kind === 'medkit') {
      player.health = Math.min(1, player.health + 0.45);
      say(state, 'Field dressing and a morphine syrette. You breathe.', 3);
    } else if (prop.kind === 'bar') {
      player.hasBar = true;
      say(state, 'A steel prying bar. Heavy. Something here is locked.', 3.5);
    }
  }
}

function firePistol(state: SimState): void {
  const { player, map } = state;
  if (player.pistolCd > 0 || player.ammo <= 0) return;
  player.ammo -= 1;
  player.pistolCd = PISTOL_COOLDOWN;
  push(state, { type: 'pistol_fire' });
  say(state, player.ammo === 0 ? 'Slide locks. Empty.' : 'Muzzle flash eats the dark.', 1.8);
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
      say(state, 'It drops. The tunnel rings with the shot.', 3);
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
    if (!trap.armed || trap.kind === 'punji') continue;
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

  if (state.mode === 'title') {
    if (input.startPressed) startMission(state);
    return;
  }

  if (state.mode === 'dead') {
    state.deadT += dt;
    if (state.deadT > 2.0 && (input.startPressed || input.interactPressed)) startMission(state);
    return;
  }
  if (state.mode === 'escaped') {
    if (input.startPressed) {
      state.mode = 'title';
      state.message = null;
    }
    return;
  }

  state.time += dt;
  const p = state.player;
  if (p.pistolCd > 0) p.pistolCd = Math.max(0, p.pistolCd - dt);

  if (input.flashlightPressed) {
    p.flashlightOn = !p.flashlightOn;
    push(state, { type: 'flashlight_toggle', on: p.flashlightOn });
  }
  if (input.firePressed) firePistol(state);
  if (input.interactPressed) interact(state);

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
  const ox = p.x;
  const oy = p.y;

  if (moving) {
    tryMove(state, p.x + mx * dt, p.y + my * dt);
    p.crawlPhase += Math.hypot(p.x - ox, p.y - oy) * 5.2;
    const intensity = Math.min(1, Math.hypot(mx, my) / MOVE_SPEED);
    push(state, { type: 'crawl', intensity });
    p.stillT = 0;
    p.noiseT -= dt;
    if (p.noiseT <= 0) {
      p.noiseT = 0.7;
      // Slow, careful crawling is quiet; full speed scrapes and carries.
      makeNoise(state, p.x, p.y, intensity > 0.75 ? 4.5 : 1.8);
    }
  } else {
    p.stillT += dt;
  }

  p.z += (floorAt(state.map, p.x, p.y) - p.z) * Math.min(1, dt * 6);

  if (!state.reducedMotion && Math.floor(state.time * 0.35) !== Math.floor((state.time - dt) * 0.35)) {
    if ((Math.floor(state.time * 7) % 5) === 0) push(state, { type: 'drip' });
  }

  updateTraps(state, ox, oy);
  updateDoors(state, dt);
  updatePickups(state);
  updateListen(state);
  if (state.mode === 'playing') updateEnemies(state, dt, hooks(state));
  void FLASHLIGHT_RANGE;

  if (state.mode === 'playing' && isExit(state.map, p.x, p.y)) {
    state.mode = 'escaped';
    state.escaped = true;
    say(state, 'Daylight. You made it out.', 5);
    push(state, { type: 'escape' });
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
  let best: Door | null = null;
  let bestD = 1.25;
  for (const door of map.doors) {
    if (door.hidden && !door.revealed) continue;
    const d = dist(player.x, player.y, door.x + 0.5, door.y + 0.5);
    if (d < bestD) {
      best = door;
      bestD = d;
    }
  }
  if (!best) return null;
  if (best.locked) return player.hasBar ? 'PRY IT OPEN' : 'LOCKED';
  if (!best.wantOpen) return 'OPEN';
  if (best.kind === 'hatch') return best.open >= 0.98 ? 'CLOSE' : null;
  if (best.open >= 0.95 && bestD < 0.9) return best.kind === 'floor' ? 'CLIMB DOWN' : 'CLIMB UP';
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
    const di = cell === 'wall' ? -1 : map.doorGrid[mapY * map.width + mapX]!;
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
  return { dist, side, mapX, mapY, wallX, door: doorHit };
}
