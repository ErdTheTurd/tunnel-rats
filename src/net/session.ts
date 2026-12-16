import { MISSION_IDS, drawMission } from '../game/missions';
import { mulberry32 } from '../game/rng';
import type { GameOptions, MissionId, SimState } from '../game/types';
import { MAX_PLAYERS, MIN_TO_START, SEND_HZ } from './config';
import { RateLimiter, makeRoomCode, normalizeCode, q16, sanitizeName } from './codes';
import type { Link, LinkStatus, PresenceEntry } from './link';
import { WorldSync, applyEnemies, applyPeerRow, encodeEnemies, encodeSelf, stepPeers, type Batch, type Op } from './protocol';

export type Phase = 'off' | 'connecting' | 'lobby' | 'playing' | 'error';

const JOIN_WAIT_MS = 6000;
const HEARTBEAT_MS = 500;
const LOST_AFTER_S = 10;

/** One co-op room, from the lobby to the end of the run. Nothing here lives past leave(). */
export class CoopSession {
  phase: Phase = 'off';
  message = '';
  code = '';
  roster: PresenceEntry[] = [];
  isHost = false;
  readonly id: string;
  name: string;
  /** Called when a run is about to start, with what the host chose. */
  onStart: ((mission: MissionId, seed: number, options: GameOptions) => void) | null = null;
  onChange: (() => void) | null = null;

  private link: Link | null = null;
  private state: SimState | null = null;
  private joinedAt = 0;
  private sync = new WorldSync();
  private gate = new RateLimiter(SEND_HZ);
  private pending: Op[] = [];
  private lastRow = '';
  private lastEnemies = '';
  private lastSendMs = 0;
  private hostId = '';
  private lockTimer: ReturnType<typeof setTimeout> | null = null;
  private joinTimer: ReturnType<typeof setTimeout> | null = null;
  private reviveSent = new Map<string, number>();
  private locked = false;

  constructor(
    private readonly makeLink: () => Link,
    id: string,
    name: string,
    private readonly nowMs: () => number = () => Date.now(),
    private readonly joinWaitMs: number = JOIN_WAIT_MS,
  ) {
    this.id = id;
    this.name = sanitizeName(name) || 'RAT';
  }

  get active(): boolean {
    return this.phase !== 'off' && this.phase !== 'error';
  }

  host(): void {
    this.open(makeRoomCode(), true);
  }

  join(rawCode: string): boolean {
    const code = normalizeCode(rawCode);
    if (!code) {
      this.fail('CODE IS 4 LETTERS OR DIGITS.');
      return false;
    }
    this.open(code, false);
    return true;
  }

  private open(code: string, host: boolean): void {
    this.leave();
    this.code = code;
    this.isHost = host;
    this.phase = 'connecting';
    this.message = 'CONNECTING.';
    this.joinedAt = this.nowMs();
    this.locked = false;
    this.link = this.makeLink();
    this.link.join(code, this.entry(), {
      onStatus: (s) => this.status(s),
      onPresence: (list) => this.presence(list),
      onMessage: (kind, from, payload) => this.message_(kind, from, payload),
    });
    if (!host) {
      this.joinTimer = setTimeout(() => {
        this.joinTimer = null;
        // Only a join that is still waiting can fail here. Once the run has started the room is in use.
        if ((this.phase === 'connecting' || this.phase === 'lobby') && !this.roster.some((r) => r.host)) this.fail('NO ROOM WITH THAT CODE.');
      }, this.joinWaitMs);
    }
    this.onChange?.();
  }

  private entry(): PresenceEntry {
    return { id: this.id, name: this.name, t: this.joinedAt, host: this.isHost, lock: this.isHost && this.locked };
  }

  private fail(msg: string): void {
    this.dropLink();
    if (this.state) {
      this.state.coop = null;
      this.state.peers = [];
      this.state.message = msg;
      this.state.messageT = 5;
      this.state = null;
    }
    this.phase = 'error';
    this.message = msg;
    this.roster = [];
    this.onChange?.();
  }

  private status(s: LinkStatus): void {
    if (this.phase === 'off' || this.phase === 'error') return;
    if (s === 'error') this.fail('CANNOT REACH THE ROOM. PLAY SOLO.');
    else if (s === 'ready' && this.phase === 'connecting') {
      this.phase = 'lobby';
      this.message = this.isHost ? 'GIVE THE CODE TO YOUR TEAM.' : 'WAITING FOR THE HOST.';
      this.onChange?.();
    }
  }

  private presence(list: PresenceEntry[]): void {
    if (this.phase === 'off' || this.phase === 'error') return;
    this.roster = list;
    const mine = list.findIndex((r) => r.id === this.id);
    if (mine >= MAX_PLAYERS) {
      this.fail('ROOM IS FULL.');
      return;
    }
    const host = list.find((r) => r.host);
    if (!this.isHost && this.phase === 'lobby' && host?.lock) {
      this.fail('THEY ALREADY WENT DOWN.');
      return;
    }
    if (this.phase === 'lobby' && !this.isHost && !host && list.length > 0 && this.nowMs() - this.joinedAt > this.joinWaitMs) {
      this.fail('THE HOST LEFT.');
      return;
    }
    if (this.phase === 'playing' && this.state) {
      const alive = new Set(list.map((r) => r.id));
      this.state.peers = this.state.peers.filter((q) => alive.has(q.id));
      const first = list[0];
      if (first && first.id === this.id && this.state.coop && this.state.coop.role !== 'host') {
        this.state.coop.role = 'host';
        this.isHost = true;
      }
      this.hostId = first?.id ?? '';
    }
    this.onChange?.();
  }

  /** The host starts the run for everyone in the room. */
  start(options: GameOptions = { layout: 'normal', enemies: true }): boolean {
    if (!this.isHost || this.phase !== 'lobby' || this.roster.length < MIN_TO_START) return false;
    const seed = (Math.random() * 4294967296) >>> 0;
    const mission = drawMission(mulberry32(seed), null);
    const opts: GameOptions = { layout: options.layout === 'twisted' ? 'twisted' : 'normal', enemies: options.enemies !== false };
    this.link?.send('c', { t: 'start', m: mission, s: seed, o: [opts.layout === 'twisted' ? 1 : 0, opts.enemies ? 1 : 0] });
    this.begin(mission, seed, opts);
    this.lockTimer = setTimeout(() => {
      this.locked = true;
      if (this.phase === 'playing') this.link?.update(this.entry());
    }, 1500);
    return true;
  }

  private begin(mission: MissionId, seed: number, options: GameOptions): void {
    this.phase = 'playing';
    this.message = '';
    this.hostId = this.roster.find((r) => r.host)?.id ?? this.roster[0]?.id ?? '';
    this.onStart?.(mission, seed, options);
    this.onChange?.();
  }

  /** Hooks the session to the live sim once the run exists. */
  attach(state: SimState): void {
    this.state = state;
    state.peers = [];
    state.coop = { role: this.isHost ? 'host' : 'guest', id: this.id };
    this.sync = new WorldSync();
    this.sync.prime(state);
    this.pending = [];
    this.lastRow = '';
    this.lastEnemies = '';
    this.lastSendMs = 0;
    this.reviveSent.clear();
  }

  private message_(kind: 'b' | 'c', from: string, payload: unknown): void {
    if (this.phase === 'off' || this.phase === 'error' || !payload || typeof payload !== 'object') return;
    if (kind === 'c') {
      const c = payload as { t?: unknown; m?: unknown; s?: unknown; o?: unknown };
      const sender = this.roster.find((r) => r.id === from);
      if (c.t === 'start' && this.phase === 'lobby' && sender?.host && typeof c.s === 'number' && MISSION_IDS.includes(c.m as MissionId)) {
        const o = Array.isArray(c.o) ? c.o : [];
        this.begin(c.m as MissionId, c.s >>> 0, { layout: o[0] === 1 ? 'twisted' : 'normal', enemies: o[1] !== 0 });
      }
      return;
    }
    const st = this.state;
    if (!st || this.phase !== 'playing') return;
    const b = payload as Partial<Batch>;
    const name = this.roster.find((r) => r.id === from)?.name ?? 'RAT';
    if (!this.roster.some((r) => r.id === from)) return;
    applyPeerRow(st, from, name, b.p, false);
    if (b.o) this.sync.apply(st, b.o, from, st.coop?.role === 'host');
    if (b.e && from === this.hostId && st.coop?.role === 'guest') applyEnemies(st, b.e, this.sync.known);
  }

  /** Once a frame, after the sim step and before events are drained. */
  tick(state: SimState, dt: number): void {
    if (this.phase !== 'playing' || state !== this.state) return;
    const mode = state.mode;
    const keep: typeof state.events = [];
    for (const ev of state.events) {
      if (ev.type === 'noise_out') this.pending.push(['n', ev.level, q16(ev.x), q16(ev.y), Math.round(ev.r)]);
      else if (ev.type === 'peer_hurt') this.pending.push(['p', ev.id, Math.round(Math.min(1, ev.amount) * 100)]);
      else keep.push(ev);
    }
    state.events = keep;
    stepPeers(state, dt);
    state.peers = state.peers.filter((q) => q.age < LOST_AFTER_S);
    if (mode !== 'playing') return;
    const now = this.nowMs();
    if (!this.gate.ready(now)) return;

    const ops: Op[] = this.pending.splice(0, 16);
    ops.push(...this.sync.collect(state));
    if (state.coop?.role === 'guest') ops.push(...this.sync.collectHits(state));
    for (const q of state.peers) {
      const pr = Math.round(q.revive * 100);
      if (pr === 0) this.reviveSent.delete(q.id);
      if (pr > 0 && (q.downed || pr >= 100) && this.reviveSent.get(q.id) !== pr) {
        this.reviveSent.set(q.id, pr);
        ops.push(['r', q.id, pr]);
      }
    }
    const row = encodeSelf(state);
    const rowKey = row.join(',');
    const batch: Batch = { i: this.id, p: row, o: ops.slice(0, 48) };
    let changed = rowKey !== this.lastRow || ops.length > 0;
    if (state.coop?.role === 'host') {
      const e = encodeEnemies(state);
      const ek = JSON.stringify(e[1]);
      if (ek !== this.lastEnemies || e[0] !== state.map.level) {
        this.lastEnemies = ek;
        batch.e = e;
        changed = true;
      }
    }
    if (ops.length > 48) this.pending.unshift(...ops.slice(48));
    if (!changed && now - this.lastSendMs < HEARTBEAT_MS) return;
    this.lastRow = rowKey;
    this.lastSendMs = now;
    this.link?.send('b', batch);
  }

  private dropLink(): void {
    if (this.joinTimer) clearTimeout(this.joinTimer);
    this.joinTimer = null;
    if (this.lockTimer) clearTimeout(this.lockTimer);
    this.lockTimer = null;
    this.link?.close();
    this.link = null;
  }

  /** Unsubscribes and puts the sim back to solo. Safe to call twice. */
  leave(): void {
    const had = this.phase !== 'off';
    this.dropLink();
    if (this.state) {
      this.state.coop = null;
      this.state.peers = [];
    }
    this.state = null;
    this.phase = 'off';
    this.roster = [];
    this.message = '';
    this.code = '';
    this.isHost = false;
    this.pending = [];
    if (had) this.onChange?.();
  }
}
