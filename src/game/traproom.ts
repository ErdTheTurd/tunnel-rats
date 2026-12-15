import { TRAP_SITES, type TrapSite } from './layout';
import { shuffle } from './rng';
import type { Door, SimEvent, SimState, TrapRoom, TrapRoomKind, TunnelMap } from './types';

/** Seconds between the plate's click and the door coming down. Long enough to hear it, too short to outrun. */
export const SLAM_DELAY = 0.75;
/** Health the gas takes per second: a full bar lasts about 45 seconds. */
export const GAS_RATE = 0.022;
const DIG_STEP = 0.1;
const DIG_COOLDOWN = 0.45;
const PRY_STEP = 0.085;
const PRY_DECAY = 0.1;
const WORK_REACH = 1.7;
const WORK_CONE = 1.0;
const GAP_SEE = 2.6;

export interface TrapRoomHooks {
  push: (e: SimEvent) => void;
  say: (text: string, secs: number) => void;
  noise: (x: number, y: number, r: number) => void;
  drain: (amount: number, cause: string) => void;
  shake: (v: number) => void;
}

export { TRAP_SITES };

const KINDS: TrapRoomKind[] = ['slam_dig', 'grate_gap', 'gas_pry'];

/**
 * Zero to two dead-end rooms per run are rigged. Each gets a hidden plate, a door that stands open until the
 * plate is stepped on, and one way out that suits its kind.
 */
export function seedTrapRooms(state: SimState, rng: () => number, avoid: { level: number; x: number; y: number }[]): void {
  for (const m of state.levels) m.trapRooms = [];
  const count = Math.floor(rng() * 3);
  if (!count) return;
  const sites = shuffle(
    rng,
    TRAP_SITES.filter((site) => {
      const m = state.levels[site.level]!;
      const room = m.rooms.find((r) => r.id === site.room);
      if (!room) return false;
      const inside = (x: number, y: number): boolean => x >= room.x0 - 1 && x < room.x1 + 2 && y >= room.y0 - 1 && y < room.y1 + 2;
      if (state.mission?.objects.some((o) => o.level === site.level && inside(o.x, o.y))) return false;
      if (avoid.some((a) => a.level === site.level && inside(a.x, a.y))) return false;
      return !m.traps.some((t) => inside(t.x, t.y));
    }),
  ).slice(0, count);
  const kinds = shuffle(rng, KINDS);
  sites.forEach((site, n) => rigSite(state, site, kinds[n % kinds.length]!));
}

/** Fit one trap room into a level: the door, the plate, and the boards over the crawl gap. */
export function rigSite(state: SimState, site: TrapSite, kind: TrapRoomKind): TrapRoom {
  const m = state.levels[site.level]!;
  const [dx, dy] = site.door;
  const i = dy * m.width + dx;
  const door: Door = {
    id: m.doors.length,
    kind: 'hatch',
    x: dx,
    y: dy,
    material: kind === 'slam_dig' ? 'wood' : 'bamboo',
    open: 1,
    wantOpen: true,
    hidden: false,
    revealed: true,
    locked: false,
    link: null,
    slam: true,
  };
  m.doors.push(door);
  m.doorGrid[i] = door.id;
  m.wallTex[i] = kind === 'slam_dig' ? 5 : 11;
  m.floorZ[i] = ((m.floorZ[i - m.width] ?? 0) + (m.floorZ[i + m.width] ?? 0)) / 2;
  const gap = kind === 'grate_gap' ? site.gap.map(([x, y]) => ({ x, y })) : [];
  for (const g of gap) m.wallTex[g.y * m.width + g.x] = 4;
  const [px, py] = site.plate;
  m.props.push({ kind: 'plate', x: px + 0.5, y: py + 0.5, solidR: 0 });
  const tr: TrapRoom = {
    id: `tr${site.level}-${site.room}`,
    kind,
    level: site.level,
    room: site.room,
    plate: { x: px, y: py },
    door: door.id,
    state: 'armed',
    t: 0,
    progress: 0,
    gap,
    gapOpen: false,
    gasT: 0,
    workT: 99,
  };
  m.trapRooms.push(tr);
  return tr;
}

function openGap(m: TunnelMap, tr: TrapRoom): void {
  if (tr.gapOpen) return;
  tr.gapOpen = true;
  const room = m.rooms.find((r) => r.id === tr.room)!;
  const base = m.floorZ[Math.floor(room.y0) * m.width + Math.floor(room.x0)] ?? 0;
  for (const g of tr.gap) {
    const i = g.y * m.width + g.x;
    m.cells[i] = 'floor';
    m.floorZ[i] = base;
    m.ceilZ[i] = base + 0.46;
  }
}

function doorOf(m: TunnelMap, tr: TrapRoom): Door {
  return m.doors[tr.door]!;
}

function pctText(tr: TrapRoom): string {
  return `${Math.min(99, Math.floor(tr.progress * 100))}%`;
}

export function updateTrapRooms(state: SimState, dt: number, h: TrapRoomHooks): void {
  const { player } = state;
  for (const m of state.levels) {
    for (const tr of m.trapRooms) {
      const door = doorOf(m, tr);
      tr.workT += dt;
      if (tr.state === 'armed') {
        if (state.map === m && Math.hypot(player.x - (tr.plate.x + 0.5), player.y - (tr.plate.y + 0.5)) < 0.5) {
          tr.state = 'clicked';
          tr.t = 0;
          h.push({ type: 'plate_click' });
          h.shake(0.25);
        }
        continue;
      }
      if (tr.state === 'clicked') {
        tr.t += dt;
        if (tr.t >= SLAM_DELAY) {
          tr.state = 'sprung';
          tr.t = 0;
          door.wantOpen = false;
          h.push({ type: 'door_slam', kind: tr.kind });
          h.shake(1);
          h.noise(door.x + 0.5, door.y + 0.5, 14);
          h.say(
            tr.kind === 'slam_dig'
              ? 'TRAP. THE DOOR SLAMMED AND JAMMED.'
              : tr.kind === 'grate_gap'
                ? 'TRAP. AN IRON GRATE DROPPED BEHIND YOU.'
                : 'TRAP. A GRATE DROPPED AND GAS IS COMING IN.',
            4.5,
          );
        }
        continue;
      }
      if (tr.state !== 'sprung') continue;
      tr.t += dt;
      if (tr.kind === 'gas_pry') {
        tr.gasT += dt;
        if (Math.floor(tr.gasT / 2.2) !== Math.floor((tr.gasT - dt) / 2.2)) h.push({ type: 'gas_hiss' });
        if (tr.workT > 0.7) tr.progress = Math.max(0, tr.progress - PRY_DECAY * dt);
        if (Math.floor(tr.gasT) === 20 && Math.floor(tr.gasT - dt) === 19) h.say('THE GAS IS GETTING THICK. PRY THE GRATE.', 3);
        if (state.map === m) h.drain(GAS_RATE * dt, 'GAS.');
      }
      if (tr.kind === 'grate_gap' && !tr.gapOpen) {
        if (Math.floor(tr.t) === 9 && Math.floor(tr.t - dt) === 8) {
          h.push({ type: 'draft' });
          h.say('A COLD DRAFT. SHINE THE LIGHT ALONG THE WALLS.', 4);
        }
        if (state.map === m && player.flashlightOn) {
          for (const g of tr.gap) {
            const cx = g.x + 0.5;
            const cy = g.y + 0.5;
            const d = Math.hypot(player.x - cx, player.y - cy);
            let da = Math.atan2(cy - player.y, cx - player.x) - player.angle;
            while (da > Math.PI) da -= Math.PI * 2;
            while (da < -Math.PI) da += Math.PI * 2;
            if (d < 1.2 || (d < GAP_SEE && Math.abs(da) < 0.6)) {
              openGap(m, tr);
              h.push({ type: 'draft' });
              h.say('THE BOARDS GIVE. A CRAWL GAP.', 4);
              tr.state = 'free';
              break;
            }
          }
        }
      }
    }
  }
}

/** The jammed door of the trap room you are standing at, when you are facing it. */
function workTarget(state: SimState): TrapRoom | null {
  const m = state.map;
  for (const tr of m.trapRooms) {
    if (tr.state !== 'sprung') continue;
    const d = doorOf(m, tr);
    const cx = d.x + 0.5;
    const cy = d.y + 0.5;
    const dist = Math.hypot(state.player.x - cx, state.player.y - cy);
    if (dist > WORK_REACH) continue;
    let da = Math.atan2(cy - state.player.y, cx - state.player.x) - state.player.angle;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (dist > 0.8 && Math.abs(da) > WORK_CONE) continue;
    return tr;
  }
  return null;
}

function release(m: TunnelMap, tr: TrapRoom): void {
  tr.state = 'free';
  tr.progress = 1;
  const d = doorOf(m, tr);
  d.slam = false;
  d.wantOpen = true;
}

/** E at the jammed door: dig the frame out, work the grate loose, or learn the grate will not give. */
export function trapRoomInteract(state: SimState, h: TrapRoomHooks): boolean {
  const tr = workTarget(state);
  if (!tr) return false;
  const m = state.map;
  if (tr.kind === 'grate_gap') {
    h.push({ type: 'door_locked' });
    h.say('SOLID IRON. IT WILL NOT MOVE. LOOK FOR ANOTHER WAY.', 3.2);
    return true;
  }
  const d = doorOf(m, tr);
  if (tr.kind === 'slam_dig') {
    if (tr.workT < DIG_COOLDOWN) return true;
    tr.workT = 0;
    tr.progress = Math.min(1, tr.progress + DIG_STEP);
    h.push({ type: 'room_work', kind: 'dig', v: tr.progress });
    h.noise(d.x + 0.5, d.y + 0.5, 7);
    h.shake(0.12);
    if (tr.progress >= 1) {
      release(m, tr);
      h.say('THE FRAME GIVES. THE DOOR SWINGS FREE.', 3.5);
    }
    return true;
  }
  tr.workT = 0;
  tr.progress = Math.min(1, tr.progress + PRY_STEP);
  h.push({ type: 'room_work', kind: 'pry', v: tr.progress });
  h.noise(d.x + 0.5, d.y + 0.5, 5);
  h.shake(0.1);
  if (tr.progress >= 1) {
    release(m, tr);
    h.say('THE GRATE GIVES. GET OUT.', 3.5);
  }
  return true;
}

/** The prompt line for the jammed door in front of you, or null. */
export function trapRoomPrompt(state: SimState): string | null {
  if (state.mode !== 'playing') return null;
  const tr = workTarget(state);
  if (!tr) return null;
  if (tr.kind === 'slam_dig') return `DIG OUT THE FRAME ${pctText(tr)}`;
  if (tr.kind === 'gas_pry') return `PRY THE GRATE ${pctText(tr)}`;
  return 'SOLID IRON GRATE';
}

/** 0 to 1 while gas is filling the room the player is shut in. */
export function gasLevel(state: SimState): number {
  for (const tr of state.map.trapRooms) {
    if (tr.kind === 'gas_pry' && tr.state === 'sprung') return Math.min(1, 0.25 + tr.gasT / 40);
  }
  return 0;
}
