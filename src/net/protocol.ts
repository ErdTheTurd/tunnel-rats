import type { Enemy, EnemyState, Peer, SimState } from '../game/types';
import { applyRevive, hurtPlayer, makeNoise } from '../game/sim';
import { openDig } from '../game/tools';
import { GEN_DIG, ensureDig, openShaft, setWet } from '../game/terrain';
import { dq16, dqAngle, q16, qAngle } from './codes';

/** One message from one player: where they are, what changed in the world, and (host only) the hunters. */
export interface Batch {
  /** Sender id. */
  i: string;
  /** Position row: x, y, angle, level, flags, health 0..100. */
  p: number[];
  /** World changes since the last batch. */
  o: Op[];
  /** Host only: level, then one row per hunter. */
  e?: [number, number[][]];
}

export type Op = (string | number)[];

const ENEMY_STATES: EnemyState[] = ['patrol', 'investigate', 'chase', 'search', 'dead', 'sleep', 'waking', 'hidden', 'lunge'];

const num = (v: unknown, lo: number, hi: number, d = 0): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
  return Math.max(lo, Math.min(hi, n));
};

export function encodeSelf(state: SimState): number[] {
  const p = state.player;
  const flags = (p.flashlightOn ? 1 : 0) | (p.crawling ? 2 : 0) | (p.downed ? 4 : 0) | (p.stance << 3);
  return [q16(p.x), q16(p.y), qAngle(p.angle), state.map.level, flags, Math.round(Math.max(0, Math.min(1, p.health)) * 100)];
}

/** Brings a peer up to date from a position row; creates the peer the first time it is heard. */
export function applyPeerRow(state: SimState, id: string, name: string, row: unknown, snap: boolean): Peer | null {
  if (!Array.isArray(row) || row.length < 6) return null;
  let peer = state.peers.find((q) => q.id === id);
  const x = dq16(num(row[0], 0, 2000));
  const y = dq16(num(row[1], 0, 2000));
  const flags = num(row[4], 0, 255);
  if (!peer) {
    peer = {
      id,
      name,
      x,
      y,
      angle: dqAngle(num(row[2], 0, 255)),
      level: num(row[3], 0, 8),
      stance: (flags >> 3) & 3,
      flashlightOn: true,
      moving: false,
      hp: 1,
      downed: false,
      stillT: 0,
      tx: x,
      ty: y,
      tangle: 0,
      revive: 0,
      age: 0,
    };
    peer.tangle = peer.angle;
    state.peers.push(peer);
  }
  const level = num(row[3], 0, 8);
  const moved = Math.hypot(x - peer.tx, y - peer.ty) > 0.04;
  peer.tx = x;
  peer.ty = y;
  peer.tangle = dqAngle(num(row[2], 0, 255));
  if (snap || level !== peer.level) {
    peer.x = x;
    peer.y = y;
    peer.angle = peer.tangle;
  }
  peer.level = level;
  peer.flashlightOn = (flags & 1) !== 0;
  peer.moving = moved;
  peer.stance = (flags >> 3) & 3;
  const downed = (flags & 4) !== 0;
  if (downed !== peer.downed) peer.revive = 0;
  peer.downed = downed;
  peer.hp = num(row[5], 0, 100) / 100;
  peer.age = 0;
  return peer;
}

/** Eases peers toward their last known spot; call every frame. */
export function stepPeers(state: SimState, dt: number): void {
  const k = Math.min(1, dt * 12);
  for (const q of state.peers) {
    q.age += dt;
    q.x += (q.tx - q.x) * k;
    q.y += (q.ty - q.y) * k;
    let da = q.tangle - q.angle;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    q.angle += da * k;
    q.stillT = q.moving ? 0 : q.stillT + dt;
  }
}

export function encodeEnemies(state: SimState): [number, number[][]] {
  const rows: number[][] = [];
  for (const e of state.map.enemies) {
    rows.push([
      e.id,
      q16(e.x),
      q16(e.y),
      qAngle(e.facing),
      ENEMY_STATES.indexOf(e.state),
      Math.max(0, Math.round(e.hp * 10)),
      e.moving ? 1 : 0,
      Math.round(Math.max(0, Math.min(1, e.alert)) * 100),
    ]);
  }
  return [state.map.level, rows];
}

/** A guest takes the host's word for where the hunters are and what they are doing. */
export function applyEnemies(state: SimState, snap: unknown, known: Map<number, number>): void {
  if (!Array.isArray(snap) || snap.length !== 2 || !Array.isArray(snap[1])) return;
  if (snap[0] !== state.map.level) return;
  const byId = new Map<number, Enemy>();
  for (const e of state.map.enemies) byId.set(e.id, e);
  for (const row of snap[1] as unknown[]) {
    if (!Array.isArray(row) || row.length < 8) continue;
    const e = byId.get(row[0] as number);
    if (!e) continue;
    const st = ENEMY_STATES[num(row[4], 0, ENEMY_STATES.length - 1)]!;
    const hp = num(row[5], 0, 99) / 10;
    if (st === 'dead' && e.state !== 'dead') {
      e.state = 'dead';
      e.deadT = 0;
    } else if (st !== 'dead' && e.state !== 'dead') {
      if (st !== e.state) {
        e.state = st;
        e.stateT = 0;
      }
    }
    const nx = dq16(num(row[1], 0, 2000));
    const ny = dq16(num(row[2], 0, 2000));
    if (Math.hypot(nx - e.x, ny - e.y) > 3) {
      e.x = nx;
      e.y = ny;
    }
    e.nx = nx;
    e.ny = ny;
    e.facing = dqAngle(num(row[3], 0, 255));
    e.hp = Math.min(e.hp, hp);
    if (st !== 'dead') e.hp = hp <= e.hp ? hp : e.hp;
    e.moving = row[6] === 1;
    e.alert = num(row[7], 0, 100) / 100;
    e.seesPlayer = st === 'chase';
    known.set(e.id, hp);
  }
}

/** Remembers what the room has already been told, so only changes go out. */
export class WorldSync {
  private seen = new Map<string, string>();
  /** Hunter health a guest last agreed on with the host. */
  readonly known = new Map<number, number>();

  private note(key: string, value: string, out: Op[], op: Op): void {
    if (this.seen.get(key) === value) return;
    this.seen.set(key, value);
    out.push(op);
  }

  private set(key: string, value: string): void {
    this.seen.set(key, value);
  }

  /** Records the world as it is, so the first batch carries only what happens after. */
  prime(state: SimState): void {
    this.collect(state, true);
    for (const e of state.map.enemies) this.known.set(e.id, e.hp);
  }

  collect(state: SimState, silent = false): Op[] {
    const out: Op[] = [];
    const add = (key: string, value: string, op: Op): void => {
      if (silent) this.seen.set(key, value);
      else this.note(key, value, out, op);
    };
    state.levels.forEach((m, l) => {
      m.doors.forEach((d, i) => {
        const v = `${+d.wantOpen}${+d.revealed}${+d.locked}`;
        add(`d${l}.${i}`, v, ['d', l, i, +d.wantOpen, +d.revealed, +d.locked]);
      });
      m.traps.forEach((t, i) => {
        const v = `${+t.armed}${+t.noticed}${+!!t.triggered}`;
        add(`t${l}.${i}`, v, ['t', l, i, +t.armed, +t.noticed, +!!t.triggered]);
      });
      for (const it of m.items) if (it.taken) add(`i${l}.${it.id}`, '1', ['i', l, it.id]);
      m.digs.forEach((g) => {
        const pr = g.done ? 20 : Math.round(g.progress * 20);
        if (pr > 0) add(`g${l}.${g.id}`, String(pr), ['g', l, g.id, pr, +g.done]);
      });
      for (const e of m.wetLog) add(`w${l}.${e}`, '1', ['w', l, e]);
      for (const sh of m.shafts) add(`u${l}.${sh.x}.${sh.y}`, sh.ladder ? '1' : '0', ['u', l, sh.x, sh.y, +sh.ladder]);
      m.signs.forEach((s) => {
        const dv = Math.round(s.dirt * 20);
        if (dv < 20) add(`s${l}.${s.id}`, String(dv), ['s', l, s.id, dv]);
      });
    });
    const ms = state.mission;
    if (ms) {
      const objs = ms.objects.map((o) => `${o.id}:${o.kind}:${o.level}:${Math.round(o.x * 4)}:${Math.round(o.y * 4)}:${+o.done}`).join(',');
      const v = `${objs}|${ms.progress}|${+ms.complete}|${ms.fuse === null ? '' : 1}|${ms.pow ? 1 : 0}`;
      add('m', v, ['m', objs, ms.progress, +ms.complete, ms.fuse ?? -1, ms.fuseLen, ms.pow ? `${ms.pow.level}:${ms.pow.x.toFixed(1)}:${ms.pow.y.toFixed(1)}` : '']);
    }
    return out;
  }

  /** Hits a guest landed on hunters: the host is told the new health. */
  collectHits(state: SimState): Op[] {
    const out: Op[] = [];
    for (const e of state.map.enemies) {
      const k = this.known.get(e.id);
      if (k !== undefined && e.hp < k) {
        this.known.set(e.id, e.hp);
        out.push(['h', state.map.level, e.id, Math.max(0, Math.round(e.hp * 10)), e.state === 'dead' ? 1 : 0]);
      }
    }
    return out;
  }

  apply(state: SimState, ops: unknown, from: string, isHost: boolean): void {
    if (!Array.isArray(ops) || ops.length > 64) return;
    for (const raw of ops) {
      if (!Array.isArray(raw) || typeof raw[0] !== 'string') continue;
      const op = raw as Op;
      const l = num(op[1], 0, 8, -1);
      const m = state.levels[l];
      switch (op[0]) {
        case 'd': {
          const d = m?.doors[num(op[2], 0, 999, -1)];
          if (!d) break;
          d.wantOpen = op[3] === 1;
          d.revealed = d.revealed || op[4] === 1;
          d.locked = op[5] === 1;
          this.set(`d${l}.${op[2]}`, `${+d.wantOpen}${+d.revealed}${+d.locked}`);
          break;
        }
        case 't': {
          const idx = num(op[2], 0, 999, -1);
          const t = m?.traps[idx];
          if (!t) break;
          const wasArmed = t.armed;
          t.armed = op[3] === 1;
          t.noticed = t.noticed || op[4] === 1;
          if (op[5] === 1 && !t.triggered) {
            t.triggered = true;
            t.firedT = 0;
            t.pending = 0;
          }
          if (wasArmed && !t.armed) t.firedT = t.firedT ?? 0;
          this.set(`t${l}.${idx}`, `${+t.armed}${+t.noticed}${+!!t.triggered}`);
          break;
        }
        case 'i': {
          const it = m?.items.find((q) => q.id === op[2]);
          if (it) it.taken = true;
          this.set(`i${l}.${op[2]}`, '1');
          break;
        }
        case 'w': {
          const e = num(op[2], 0, 1 << 20, -1);
          if (!m || e < 0 || e >> 2 >= m.cells.length || ((e & 3) !== 1 && (e & 3) !== 2)) break;
          setWet(m, e >> 2, (e & 3) as 1 | 2);
          this.set(`w${l}.${e}`, '1');
          break;
        }
        case 'u': {
          const x = num(op[2], 0, 999, -1);
          const y = num(op[3], 0, 999, -1);
          if (!m || x < 0 || y < 0 || x >= m.width || y >= m.height) break;
          openShaft(m, x, y, op[4] === 1);
          this.set(`u${l}.${x}.${y}`, op[4] === 1 ? '1' : '0');
          break;
        }
        case 'g': {
          let g = m?.digs.find((q) => q.id === op[2]);
          if (!g && m && typeof op[2] === 'number' && op[2] >= GEN_DIG && op[2] < GEN_DIG + m.cells.length) {
            const ci = op[2] - GEN_DIG;
            g = ensureDig(m, ci % m.width, (ci / m.width) | 0);
          }
          if (!m || !g || g.done) break;
          if (op[4] === 1) openDig(m, g);
          else g.progress = Math.max(g.progress, num(op[3], 0, 20) / 20);
          this.set(`g${l}.${op[2]}`, String(g.done ? 20 : Math.round(g.progress * 20)));
          break;
        }
        case 's': {
          const s = m?.signs.find((q) => q.id === op[2]);
          if (!s) break;
          s.dirt = Math.min(s.dirt, num(op[3], 0, 20) / 20);
          this.set(`s${l}.${op[2]}`, String(Math.round(s.dirt * 20)));
          break;
        }
        case 'm':
          this.applyMission(state, op);
          break;
        case 'n': {
          if (!isHost) break;
          const peer = state.peers.find((q) => q.id === from);
          const lv = num(op[1], 0, 8, -1);
          if (peer && lv === state.map.level) makeNoise(state, num(op[2], 0, 2000) / 16, num(op[3], 0, 2000) / 16, num(op[4], 0, 40));
          break;
        }
        case 'h': {
          if (!isHost || l !== state.map.level) break;
          const e = state.map.enemies.find((q) => q.id === op[2]);
          if (!e || e.state === 'dead') break;
          e.hp = Math.min(e.hp, num(op[3], 0, 99) / 10);
          e.hitFlash = 0.18;
          if (e.hp <= 0 || op[4] === 1) {
            e.hp = 0;
            e.state = 'dead';
            e.deadT = 0;
          } else if (e.state === 'sleep' || e.state === 'hidden') {
            e.state = 'waking';
            e.stateT = 0;
          }
          break;
        }
        case 'p': {
          if (op[1] === state.coop?.id) hurtPlayer(state, num(op[2], 0, 100) / 100, 'SHOT.');
          break;
        }
        case 'r': {
          if (op[1] === state.coop?.id) applyRevive(state, num(op[2], 0, 100) / 100);
          break;
        }
        default:
          break;
      }
    }
  }

  private applyMission(state: SimState, op: Op): void {
    const ms = state.mission;
    if (!ms || typeof op[1] !== 'string') return;
    const rows = op[1].split(',').filter(Boolean);
    for (const r of rows.slice(0, 24)) {
      const [id, kind, level, x, y, done] = r.split(':');
      const have = ms.objects.find((o) => o.id === Number(id));
      if (have) {
        if (done === '1') have.done = true;
      } else {
        ms.objects.push({ id: Number(id), kind: kind as never, level: Number(level), x: Number(x) / 4, y: Number(y) / 4, done: done === '1' });
      }
    }
    ms.progress = Math.max(ms.progress, num(op[2], 0, 999));
    if (op[3] === 1) ms.complete = true;
    const fuse = num(op[4], -1, 999, -1);
    if (fuse >= 0 && ms.fuse === null && !ms.complete) {
      ms.fuse = fuse;
      ms.fuseLen = num(op[5], 1, 999, fuse);
    }
    if (typeof op[6] === 'string' && op[6] && !ms.pow) {
      const [lv, px, py] = op[6].split(':');
      ms.pow = { x: Number(px), y: Number(py), level: Number(lv), phase: 0, wait: 0, moving: false };
    }
    const v = `${op[1]}|${ms.progress}|${+ms.complete}|${ms.fuse === null ? '' : 1}|${ms.pow ? 1 : 0}`;
    this.set('m', v);
  }
}
