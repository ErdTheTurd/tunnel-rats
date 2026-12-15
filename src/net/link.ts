import { MAX_PLAYERS, SEND_HZ, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, roomChannel } from './config';

export interface PresenceEntry {
  id: string;
  name: string;
  /** Join time in ms, so every client orders the room the same way. */
  t: number;
  host: boolean;
  /** Host only: the run has started, so nobody else may come in. */
  lock?: boolean;
}

export type LinkStatus = 'connecting' | 'ready' | 'error' | 'closed';

export interface LinkEvents {
  onMessage(kind: 'b' | 'c', from: string, payload: unknown): void;
  onPresence(list: PresenceEntry[]): void;
  onStatus(status: LinkStatus): void;
}

/** A room connection. Broadcast and presence only. */
export interface Link {
  join(code: string, me: PresenceEntry, ev: LinkEvents): void;
  send(kind: 'b' | 'c', payload: unknown): void;
  update(me: PresenceEntry): void;
  close(): void;
}

const cleanEntry = (raw: unknown): PresenceEntry | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !/^[a-z0-9]{10}$/.test(r.id)) return null;
  const name = typeof r.name === 'string' ? r.name.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 10) : 'RAT';
  return { id: r.id, name: name || 'RAT', t: typeof r.t === 'number' ? r.t : 0, host: r.host === true, lock: r.lock === true };
};

type RealtimeChannel = {
  on(type: string, filter: Record<string, unknown>, cb: (p: any) => void): RealtimeChannel;
  subscribe(cb: (status: string) => void): RealtimeChannel;
  track(p: unknown): Promise<unknown>;
  send(p: { type: 'broadcast'; event: string; payload: unknown }): Promise<unknown>;
  presenceState(): Record<string, unknown[]>;
  unsubscribe(): Promise<unknown>;
};
type RealtimeClientLike = { channel(topic: string, opts: unknown): RealtimeChannel; disconnect(): void };

/** The shared Supabase project. The library loads only when a room is opened, so solo never touches it. */
export class SupabaseLink implements Link {
  private client: RealtimeClientLike | null = null;
  private ch: RealtimeChannel | null = null;
  private closed = false;
  private ready = false;
  private me: PresenceEntry | null = null;

  join(code: string, me: PresenceEntry, ev: LinkEvents): void {
    this.me = me;
    ev.onStatus('connecting');
    void (async () => {
      try {
        const mod = await import('@supabase/realtime-js');
        if (this.closed) return;
        const client = new mod.RealtimeClient(`${SUPABASE_URL}/realtime/v1`, {
          params: { apikey: SUPABASE_PUBLISHABLE_KEY, eventsPerSecond: SEND_HZ + 3 },
        }) as unknown as RealtimeClientLike;
        this.client = client;
        const ch = client.channel(roomChannel(code), { config: { broadcast: { self: false, ack: false }, presence: { key: me.id } } });
        this.ch = ch;
        const sync = (): void => {
          const out: PresenceEntry[] = [];
          for (const metas of Object.values(ch.presenceState())) {
            const e = cleanEntry(metas[metas.length - 1]);
            if (e) out.push(e);
          }
          ev.onPresence(out.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)).slice(0, MAX_PLAYERS + 4));
        };
        for (const kind of ['b', 'c'] as const) {
          ch.on('broadcast', { event: kind }, (m: { payload?: { f?: unknown; d?: unknown } }) => {
            const pl = m?.payload;
            if (pl && typeof pl.f === 'string') ev.onMessage(kind, pl.f, pl.d);
          });
        }
        ch.on('presence', { event: 'sync' }, sync);
        ch.subscribe((status: string) => {
          if (this.closed) return;
          if (status === 'SUBSCRIBED') {
            this.ready = true;
            void ch.track(this.me);
            ev.onStatus('ready');
            sync();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            ev.onStatus('error');
          }
        });
      } catch {
        if (!this.closed) ev.onStatus('error');
      }
    })();
  }

  send(kind: 'b' | 'c', payload: unknown): void {
    if (!this.ch || !this.ready || !this.me) return;
    void this.ch.send({ type: 'broadcast', event: kind, payload: { f: this.me.id, d: payload } }).catch(() => undefined);
  }

  update(me: PresenceEntry): void {
    this.me = me;
    if (this.ch && this.ready) void this.ch.track(me);
  }

  close(): void {
    this.closed = true;
    const { ch, client } = this;
    this.ch = null;
    this.client = null;
    this.ready = false;
    try {
      void ch?.unsubscribe();
      client?.disconnect();
    } catch {
      /* nothing to keep */
    }
  }
}

/** An in-process room for tests: same contract, no network. */
export class MemoryHub {
  readonly rooms = new Map<string, Set<MemoryLink>>();
  sent = 0;
}

export class MemoryLink implements Link {
  private room: Set<MemoryLink> | null = null;
  private ev: LinkEvents | null = null;
  me: PresenceEntry | null = null;
  constructor(private readonly hub: MemoryHub) {}

  join(code: string, me: PresenceEntry, ev: LinkEvents): void {
    this.me = me;
    this.ev = ev;
    let room = this.hub.rooms.get(code);
    if (!room) this.hub.rooms.set(code, (room = new Set()));
    room.add(this);
    this.room = room;
    ev.onStatus('ready');
    this.presence();
  }

  private presence(): void {
    if (!this.room) return;
    const list = [...this.room].map((l) => l.me!).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
    for (const l of this.room) l.ev?.onPresence(list);
  }

  send(kind: 'b' | 'c', payload: unknown): void {
    if (!this.room || !this.me) return;
    this.hub.sent++;
    const data = JSON.parse(JSON.stringify(payload));
    for (const l of this.room) if (l !== this) l.ev?.onMessage(kind, this.me.id, data);
  }

  update(me: PresenceEntry): void {
    this.me = me;
    this.presence();
  }

  close(): void {
    const room = this.room;
    this.room = null;
    if (!room) return;
    room.delete(this);
    for (const l of room) l.presence();
  }
}
