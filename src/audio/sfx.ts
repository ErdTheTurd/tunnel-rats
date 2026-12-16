import { MUTE_KEY, VOLUME_KEY } from '../game/constants';
import { DESCENT_CLICK } from '../game/constants';
import type { SimEvent } from '../game/types';

export type AmbientScene = 'none' | 'briefing' | 'descent';

interface Ambience {
  rotor: GainNode;
  wind: GainNode;
  drone: GainNode;
}

/**
 * Procedural Web Audio for everything in the tunnels; only the general's briefing lines are recorded.
 * Unlocks on first user gesture.
 */
export class Sfx {
  muted = true;
  private unlocked = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private crawlGain: GainNode | null = null;
  private lastCrawl = 0;
  private amb: Ambience | null = null;
  private nextCrackle = 0;
  private nextArty = 0;
  volume = 1;
  private voiceGain: GainNode | null = null;
  private voiceSrc: AudioBufferSourceNode | null = null;
  private voiceCache = new Map<string, Promise<AudioBuffer | null>>();
  private nextDrip = 0;

  constructor(muted = true) {
    this.muted = muted;
    try {
      if (typeof localStorage !== 'undefined') {
        const m = localStorage.getItem(MUTE_KEY);
        if (m === '1') this.muted = true;
        if (m === '0') this.muted = false;
        const v = localStorage.getItem(VOLUME_KEY);
        if (v !== null && Number.isFinite(Number(v))) this.volume = Math.max(0, Math.min(1, Number(v)));
      }
    } catch {
      /* ignore */
    }
  }

  async unlock(): Promise<void> {
    if (this.unlocked) return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.level();
    this.master.connect(this.ctx.destination);
    this.crawlGain = this.ctx.createGain();
    this.crawlGain.gain.value = 0;
    this.crawlGain.connect(this.master);
    this.unlocked = true;
    if (this.ctx.state === 'suspended') await this.ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    try {
      localStorage.setItem(MUTE_KEY, m ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (this.master) this.master.gain.value = this.level();
    if (m) this.stopVoice();
  }

  private level(): number {
    return this.muted ? 0 : 0.4 * this.volume;
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    try {
      localStorage.setItem(VOLUME_KEY, String(this.volume));
    } catch {
      /* ignore */
    }
    if (this.master) this.master.gain.value = this.level();
  }

  /** Fetch and decode a recorded line ahead of time. */
  preloadVoice(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return Promise.resolve(null);
    let p = this.voiceCache.get(url);
    if (!p) {
      p = (async () => {
        try {
          if (!this.ctx) return null;
          const res = await fetch(url);
          if (!res.ok) return null;
          return await this.ctx.decodeAudioData(await res.arrayBuffer());
        } catch {
          return null;
        }
      })();
      this.voiceCache.set(url, p);
    }
    return p;
  }

  async playVoice(url: string, offset = 0): Promise<void> {
    if (!this.unlocked || !this.ctx || !this.master || this.muted) return;
    const buf = await this.preloadVoice(url);
    if (!buf || !this.ctx || !this.master || this.muted) return;
    this.stopVoice();
    if (!this.voiceGain) {
      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = 1.9;
      this.voiceGain.connect(this.master);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.voiceGain);
    src.start(this.ctx.currentTime, Math.min(offset, Math.max(0, buf.duration - 0.05)));
    this.voiceSrc = src;
    src.onended = () => {
      if (this.voiceSrc === src) this.voiceSrc = null;
    };
  }

  stopVoice(): void {
    try {
      this.voiceSrc?.stop();
    } catch {
      /* already stopped */
    }
    this.voiceSrc = null;
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  handleEvents(events: SimEvent[], nowMs: number): void {
    if (!this.unlocked || this.muted) return;
    for (const e of events) {
      switch (e.type) {
        case 'drip':
          this.drip();
          break;
        case 'crawl':
          if (nowMs - this.lastCrawl > 180) {
            this.crawl(e.intensity);
            this.lastCrawl = nowMs;
          }
          break;
        case 'distant_scrape':
        case 'listen_cue':
          this.distantScrape();
          break;
        case 'trap_click':
          this.trapClick();
          break;
        case 'trap_trigger':
          this.trapTrigger(e.kind);
          break;
        case 'jump':
          this.noise(0.08, 0.05, 600);
          break;
        case 'land':
          this.noise(0.1, 0.07, 380);
          this.tone(70, 0.1, 'triangle', 0.06, 40);
          break;
        case 'stance':
          this.noise(0.14, 0.04, 450);
          break;
        case 'buzz':
          this.buzz(e.pan, e.vol);
          break;
        case 'blast':
          this.blast(e.kind);
          break;
        case 'ring':
          this.ring();
          break;
        case 'door_creak':
          this.creak(e.kind);
          break;
        case 'door_locked':
          this.knock();
          break;
        case 'plate_click':
          this.tone(1900, 0.03, 'square', 0.09, 1500);
          setTimeout(() => this.tone(240, 0.12, 'square', 0.07, 140), 70);
          setTimeout(() => this.noise(0.5, 0.05, 220), 120);
          break;
        case 'door_slam':
          this.slam(e.kind);
          break;
        case 'room_work':
          this.roomWork(e.kind, e.v);
          break;
        case 'gas_hiss':
          this.noise(1.1, 0.07, 5200);
          this.noise(0.8, 0.04, 3000);
          break;
        case 'draft':
          this.noise(1.2, 0.04, 900);
          this.tone(210, 1.0, 'sine', 0.02, 160);
          break;
        case 'pickup':
          this.noise(0.12, 0.05, 1400);
          this.tone(330, 0.07, 'triangle', 0.05, 440);
          setTimeout(() => this.tone(520, 0.09, 'triangle', 0.05, 640), 70);
          break;
        case 'rummage':
          this.rummage(e.kind);
          break;
        case 'eat':
          this.noise(0.1, 0.05, 700);
          setTimeout(() => this.tone(180, 0.08, 'triangle', 0.05, 120), 120);
          break;
        case 'radio_tune':
          this.radioClip(e.clip);
          break;
        case 'bench_open':
          this.noise(0.12, 0.04, 500);
          break;
        case 'bench_close':
          this.noise(0.1, 0.03, 420);
          break;
        case 'bench':
          this.benchSound(e.kind, e.v ?? 0);
          break;
        case 'use_item':
          this.noise(0.18, 0.06, 1100);
          this.tone(240, 0.12, 'triangle', 0.05, 300);
          break;
        case 'battery_dead':
          this.tone(180, 0.35, 'sawtooth', 0.04, 60);
          this.clickSoft();
          break;
        case 'melee':
          if (e.kind === 'stab' || e.kind === 'takedown') {
            this.noise(0.09, e.hit ? 0.09 : 0.04, 2600);
            if (e.hit) this.tone(150, 0.12, 'triangle', 0.05, 80);
          } else if (e.kind === 'shove') {
            this.noise(0.22, 0.08, 500);
            if (e.hit) this.tone(80, 0.16, 'sine', 0.09, 50);
          } else {
            this.noise(e.hit ? 0.1 : 0.12, e.hit ? 0.1 : 0.035, e.hit ? 700 : 1600);
            if (e.hit) this.tone(95, 0.12, 'triangle', 0.08, 55);
          }
          break;
        case 'level_change':
          this.noise(0.5, 0.06, 500);
          this.tone(60, 0.5, 'sine', 0.06, 40);
          break;
        case 'melee_hit':
          this.noise(0.1, 0.16, 700);
          this.tone(110, 0.14, 'square', 0.08, 50);
          break;
        case 'enemy_sound':
          this.enemyTell(e.kind, e.pan, e.vol);
          break;
        case 'enemy_hit':
          this.noise(0.12, 0.1, 900, e.pan);
          break;
        case 'enemy_die':
          this.noise(0.4, 0.1, 500, e.pan);
          this.tone(130, 0.5, 'sawtooth', 0.06, 40, e.pan);
          break;
        case 'pistol_fire':
          this.pistol();
          break;
        case 'hurt':
        case 'die':
          this.hurt();
          break;
        case 'escape':
          this.escapeTone();
          break;
        case 'flashlight_toggle':
          if (e.on) this.flashlightClick();
          else this.clickSoft();
          break;
        case 'objective':
          this.objective(e.step);
          break;
        case 'fuse_tick':
          this.tone(1250, 0.03, 'square', 0.04, 900);
          this.noise(0.03, 0.04, 3000);
          break;
        case 'tap':
          if (e.hollow) {
            this.tone(150, 0.32, 'sine', 0.12, 105);
            this.noise(0.05, 0.05, 500);
          } else {
            this.tone(210, 0.07, 'square', 0.05, 160);
            this.noise(0.05, 0.1, 900);
          }
          break;
        case 'blip':
          this.tone(310 + Math.random() * 40, 0.03, 'square', 0.025, 280);
          break;
        case 'pour':
          this.noise(0.9, 0.07, 2600);
          this.tone(520, 0.5, 'sine', 0.025, 340);
          break;
        case 'fill':
          this.noise(0.7, 0.06, 2200);
          this.tone(300, 0.6, 'sine', 0.03, 620);
          break;
        case 'craft':
          this.noise(0.06, 0.1, 1800);
          this.tone(330, 0.08, 'square', 0.04, 300);
          this.tone(440, 0.1, 'square', 0.04, 420);
          break;
        case 'climb':
          this.noise(0.12, 0.08, 700);
          if (e.stage === 'top') this.tone(660, 0.5, 'sine', 0.05, 880);
          break;
        case 'mark':
          this.noise(0.12, 0.07, 3200);
          break;
        case 'unfold':
          this.noise(0.25, 0.08, 4200);
          break;
        case 'fit':
          this.tone(900, 0.06, 'square', 0.04, 1100);
          this.noise(0.04, 0.06, 2400);
          break;
        case 'dig':
          this.dig(e.done);
          break;
        case 'brush':
          this.brushStroke(e.done);
          break;
        case 'brush_break':
          this.brushSnap();
          break;
        case 'probe':
          this.probe(e.found);
          break;
        case 'pit_fall':
          this.pitFall(e.stage);
          break;
        case 'wake':
          this.noise(0.3, 0.08, 500);
          this.tone(110, 0.25, 'sawtooth', 0.04, 70);
          break;
        case 'lid_pop':
          this.noise(0.12, 0.2, 1400);
          this.tone(210, 0.12, 'square', 0.1, 90);
          break;
        case 'whack':
          this.noise(0.1, 0.16, 900);
          this.tone(e.hit ? 150 : 260, 0.1, 'triangle', 0.12, 80);
          break;
        case 'down':
          this.tone(130, 0.5, 'sine', 0.14, 50);
          this.noise(0.25, 0.1, 400);
          break;
        case 'revive':
          this.tone(330, 0.12, 'triangle', 0.08, 440);
          this.tone(495, 0.16, 'triangle', 0.08, 660);
          break;
        case 'mission_blast':
          this.blast('collapse');
          this.noise(1.6, 0.28, 220);
          this.tone(34, 1.4, 'sine', 0.25, 22);
          this.ring();
          break;
        default:
          break;
      }
    }
  }

  private out(pan?: number): AudioNode {
    if (!this.ctx || !this.master) throw new Error('audio not ready');
    if (pan === undefined) return this.master;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.master);
    return p;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    gain = 0.15,
    freqEnd?: number,
    pan?: number,
  ): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    }
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.out(pan));
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, gain = 0.1, lowpass = 800, pan?: number): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.out(pan));
    src.start(t0);
  }

  /** Hands working through wood, cloth and tin: a few scrapes with a clink in them. */
  rummage(kind: string): void {
    const low = kind === 'crate' || kind === 'desk' || kind === 'maptable' ? 520 : 900;
    this.noise(0.22, 0.07, low);
    setTimeout(() => this.noise(0.16, 0.06, low * 1.4), 240);
    setTimeout(() => {
      this.noise(0.05, 0.05, 2600);
      this.tone(1900 + Math.random() * 500, 0.05, 'square', 0.015, 1500);
    }, 470);
    if (kind === 'pot') setTimeout(() => this.tone(300, 0.35, 'triangle', 0.06, 180), 520);
  }

  /** A field radio turned through the band: hiss, a drift of tone, and a clipped signal in it. */
  benchSound(kind: string, v: number): void {
    switch (kind) {
      case 'slide':
        this.noise(0.22, 0.07, 520);
        this.tone(95, 0.18, 'triangle', 0.03, 70);
        break;
      case 'lift':
        this.noise(0.28, 0.08, 380);
        this.tone(70, 0.2, 'sine', 0.06, 50);
        break;
      case 'click':
        this.tone(900 + v * 700, 0.02, 'square', 0.015, 600);
        break;
      case 'thunk':
        this.tone(110, 0.1, 'triangle', 0.07, 60);
        break;
      case 'rattle':
        this.noise(0.12, 0.07, 1800);
        setTimeout(() => this.noise(0.1, 0.06, 2200), 90);
        break;
      case 'wheel':
        this.tone(1300, 0.025, 'square', 0.02, 900);
        break;
      case 'crank':
        this.tone(160 + v * 120, 0.05, 'sawtooth', 0.015, 120);
        break;
      case 'paper':
        this.noise(0.16, 0.05, 3200);
        break;
      case 'drop':
        this.noise(0.05, 0.04, 900);
        break;
      case 'unlock':
        this.tone(1400, 0.05, 'square', 0.04, 1100);
        setTimeout(() => this.tone(700, 0.1, 'triangle', 0.05, 520), 80);
        break;
      case 'splash':
        this.noise(0.3, 0.09, 900);
        this.tone(220, 0.2, 'sine', 0.04, 90);
        break;
      case 'snip':
        this.noise(0.05, 0.1, 4200);
        this.tone(2200, 0.03, 'square', 0.03, 1500);
        break;
    }
  }

  radioClip(clip: number): void {
    this.noise(1.5, 0.09, 4200);
    setTimeout(() => this.noise(0.9, 0.06, 2600), 500);
    const beeps = clip === 0 ? [[620, 0], [540, 380], [700, 760], [480, 1100]] : clip === 1 ? [[900, 120], [900, 260], [900, 400], [900, 680]] : [[300, 300]];
    for (const [f, at] of beeps as [number, number][]) {
      setTimeout(() => this.tone(f!, clip === 1 && at === 680 ? 0.28 : 0.12, 'square', 0.035, f! * 0.98), 250 + at!);
    }
    if (clip === 0) {
      for (let i = 0; i < 3; i++) setTimeout(() => this.tone(150 + i * 25, 0.22, 'sawtooth', 0.025, 130 + i * 25), 450 + i * 300);
    }
  }

  drip(): void {
    this.tone(920 + Math.random() * 80, 0.05, 'sine', 0.04, 400);
    this.noise(0.03, 0.03, 1200);
  }

  crawl(intensity: number): void {
    this.noise(0.08, 0.04 * intensity, 500);
    this.tone(70 + Math.random() * 20, 0.07, 'triangle', 0.03 * intensity, 40);
  }

  distantScrape(): void {
    this.noise(0.55, 0.07, 400);
    this.tone(110, 0.6, 'sawtooth', 0.04, 55);
    this.tone(48, 0.8, 'sine', 0.05, 36);
  }

  trapClick(): void {
    this.tone(1800, 0.03, 'square', 0.05, 900);
    this.noise(0.04, 0.05, 2000);
  }

  trapTrigger(kind: string): void {
    switch (kind) {
      case 'mace':
        this.noise(0.4, 0.09, 700);
        this.tone(90, 0.4, 'sawtooth', 0.05, 200);
        break;
      case 'whip':
        this.noise(0.08, 0.18, 3200);
        this.tone(900, 0.1, 'sawtooth', 0.05, 200);
        break;
      case 'arrow':
        this.tone(300, 0.14, 'triangle', 0.14, 120);
        this.noise(0.06, 0.1, 2400);
        break;
      case 'viper':
        this.noise(0.7, 0.07, 5200);
        break;
      case 'hornets':
        this.buzz(0, 1);
        break;
      case 'flood':
        this.noise(1.4, 0.14, 900);
        this.tone(55, 1.2, 'sine', 0.08, 90);
        break;
      default:
        break;
    }
  }

  buzz(pan: number, vol: number): void {
    const v = Math.max(0, Math.min(1, vol));
    this.tone(210 + Math.random() * 40, 0.5, 'sawtooth', 0.025 * v, 230, pan);
    this.tone(430 + Math.random() * 60, 0.45, 'square', 0.012 * v, 460, pan);
  }

  blast(kind: string): void {
    if (kind === 'deadfall') {
      this.noise(0.5, 0.3, 380);
      this.tone(48, 0.6, 'sine', 0.2, 28);
      return;
    }
    if (kind === 'collapse') {
      this.noise(1.1, 0.3, 500);
      this.tone(40, 1.0, 'sawtooth', 0.12, 24);
      return;
    }
    if (kind === 'nail') {
      this.noise(0.1, 0.4, 2800);
      this.tone(1100, 0.12, 'square', 0.08, 500);
      return;
    }
    this.noise(0.5, kind === 'punji' ? 0.12 : 0.45, kind === 'punji' ? 700 : 1400);
    this.tone(70, 0.7, 'sawtooth', kind === 'punji' ? 0.05 : 0.2, 28);
    this.noise(1.2, 0.12, 260);
  }

  /** Muffled ringing: two detuned sines behind a slow fade, as if heard through packed clay. */
  ring(): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, t0);
    lp.frequency.exponentialRampToValueAtTime(700, t0 + 3.2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + 3.4);
    for (const f of [3150, 3190, 6280]) {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const og = this.ctx.createGain();
      og.gain.value = f > 6000 ? 0.25 : 1;
      o.connect(og);
      og.connect(lp);
      o.start(t0);
      o.stop(t0 + 3.5);
    }
    lp.connect(g);
    g.connect(this.master);
  }

  creak(kind: string): void {
    const base = kind === 'hatch' ? 150 : 95;
    this.noise(0.5, 0.06, 600);
    this.tone(base, 0.45, 'sawtooth', 0.045, base * 1.7);
    this.tone(base * 1.5, 0.3, 'square', 0.02, base * 0.9);
  }

  slam(kind: string): void {
    this.tone(70, 0.5, 'square', 0.16, 28);
    this.noise(0.45, 0.2, 380);
    setTimeout(() => this.tone(46, 0.7, 'triangle', 0.14, 24), 60);
    if (kind === 'slam_dig') {
      setTimeout(() => this.noise(0.6, 0.07, 1200), 120);
    } else {
      setTimeout(() => this.tone(1250, 0.35, 'square', 0.05, 800), 90);
      setTimeout(() => this.tone(930, 0.4, 'square', 0.04, 600), 210);
    }
  }

  roomWork(kind: string, v: number): void {
    if (kind === 'dig') {
      this.noise(0.16, 0.12, 700 + v * 500);
      this.tone(95 + v * 40, 0.1, 'triangle', 0.09, 60);
    } else {
      this.tone(520 + v * 380, 0.09, 'square', 0.05, 420 + v * 300);
      this.noise(0.08, 0.1, 2200);
    }
  }

  /** Blade into clay: a dull chop and a slide of loose earth; the last stroke lets a heap fall. */
  dig(done: boolean): void {
    this.noise(0.13, 0.14, 600);
    this.tone(85, 0.1, 'triangle', 0.1, 50);
    setTimeout(() => this.noise(0.25, 0.07, 1500), 90);
    if (done) {
      this.noise(0.5, 0.14, 380);
      this.tone(48, 0.4, 'sine', 0.14, 30);
    }
  }

  /** Short dry scrubs of bristle on a sign. */
  brushStroke(done: boolean): void {
    this.noise(0.1, 0.07, 3600);
    setTimeout(() => this.noise(0.08, 0.05, 4200), 70);
    if (done) this.tone(880, 0.12, 'triangle', 0.05, 1100);
  }

  /** A dry wooden crack, then the two halves ticking on clay. */
  brushSnap(): void {
    this.noise(0.05, 0.3, 4500);
    this.tone(1500, 0.04, 'square', 0.12, 700);
    this.tone(320, 0.08, 'square', 0.1, 120);
    setTimeout(() => this.tone(520, 0.04, 'square', 0.05, 300), 170);
    setTimeout(() => this.tone(430, 0.04, 'square', 0.04, 260), 260);
  }

  probe(found: boolean): void {
    this.tone(found ? 150 : 260, found ? 0.18 : 0.06, 'triangle', 0.1, found ? 90 : 200);
    if (found) this.noise(0.2, 0.08, 800);
  }

  /** The floor going, then the stakes. */
  pitFall(stage: string): void {
    if (stage === 'drop') {
      this.noise(0.25, 0.14, 700);
      this.tone(300, 0.34, 'sine', 0.1, 70);
    } else {
      this.noise(0.18, 0.28, 1800);
      this.tone(70, 0.4, 'sawtooth', 0.12, 30);
      this.tone(1300, 0.05, 'square', 0.06, 600);
    }
  }

  knock(): void {
    this.tone(120, 0.06, 'square', 0.08, 70);
    this.noise(0.05, 0.08, 500);
  }

  enemyTell(kind: string, pan: number, vol: number): void {
    const v = Math.max(0, Math.min(1, vol));
    if (kind === 'step') {
      this.noise(0.09, 0.12 * v, 420, pan);
      this.tone(62, 0.08, 'triangle', 0.08 * v, 38, pan);
    } else if (kind === 'snore') {
      this.noise(0.5, 0.09 * v, 380, pan);
      this.tone(78, 0.5, 'sawtooth', 0.03 * v, 52, pan);
      setTimeout(() => this.noise(0.4, 0.06 * v, 300, pan), 650);
    } else if (kind === 'breath') {
      this.noise(0.35, 0.05 * v, 1500, pan);
      setTimeout(() => this.noise(0.3, 0.045 * v, 1200, pan), 420);
    } else if (kind === 'scrape') {
      this.noise(0.6, 0.1 * v, 520, pan);
      this.tone(180, 0.5, 'sawtooth', 0.025 * v, 90, pan);
    } else {
      // A whisper: breathy band-limited noise with a few syllable-like swells.
      for (let i = 0; i < 3; i++) {
        setTimeout(() => this.noise(0.14, 0.09 * v, 2600 + i * 400, pan), i * 190);
      }
    }
  }

  pistol(): void {
    this.noise(0.12, 0.22, 1500);
    this.tone(140, 0.1, 'square', 0.1, 50);
  }

  hurt(): void {
    this.tone(160, 0.2, 'sawtooth', 0.08, 60);
  }

  escapeTone(): void {
    this.tone(220, 0.4, 'triangle', 0.06, 330);
    this.tone(330, 0.5, 'sine', 0.05, 440);
  }

  objective(step: string): void {
    switch (step) {
      case 'blocked':
        this.knock();
        break;
      case 'plant':
        this.noise(0.12, 0.08, 1800);
        this.tone(420, 0.08, 'square', 0.05, 300);
        setTimeout(() => this.tone(300, 0.1, 'square', 0.05, 220), 140);
        break;
      case 'free':
        this.noise(0.25, 0.08, 2400);
        this.tone(200, 0.15, 'triangle', 0.05, 120);
        break;
      case 'done':
        this.tone(330, 0.3, 'triangle', 0.06, 440);
        setTimeout(() => this.tone(495, 0.4, 'sine', 0.06, 660), 160);
        break;
      default:
        this.noise(0.1, 0.07, 1400);
        this.tone(520, 0.08, 'triangle', 0.05, 700);
        break;
    }
  }

  flashlightClick(): void {
    this.tone(900, 0.015, 'square', 0.06, 500);
    this.noise(0.02, 0.06, 3200);
    setTimeout(() => {
      this.tone(520, 0.02, 'square', 0.05, 300);
      this.noise(0.03, 0.05, 1400);
    }, 55);
  }

  private loopNoise(): AudioBufferSourceNode | null {
    if (!this.ctx) return null;
    const n = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start();
    return src;
  }

  private ensureAmbience(): Ambience | null {
    if (this.amb) return this.amb;
    if (!this.ctx || !this.master) return null;
    const ctx = this.ctx;
    const master = this.master;

    const rotorSrc = this.loopNoise()!;
    const rotorLp = ctx.createBiquadFilter();
    rotorLp.type = 'lowpass';
    rotorLp.frequency.value = 210;
    const chop = ctx.createGain();
    chop.gain.value = 0.55;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 9.5;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.45;
    lfo.connect(lfoDepth);
    lfoDepth.connect(chop.gain);
    lfo.start();
    const rotor = ctx.createGain();
    rotor.gain.value = 0;
    rotorSrc.connect(rotorLp);
    rotorLp.connect(chop);
    chop.connect(rotor);
    rotor.connect(master);

    const windSrc = this.loopNoise()!;
    const windBp = ctx.createBiquadFilter();
    windBp.type = 'bandpass';
    windBp.frequency.value = 380;
    windBp.Q.value = 0.7;
    const wind = ctx.createGain();
    wind.gain.value = 0;
    windSrc.connect(windBp);
    windBp.connect(wind);
    wind.connect(master);

    const droneLp = ctx.createBiquadFilter();
    droneLp.type = 'lowpass';
    droneLp.frequency.value = 160;
    const drone = ctx.createGain();
    drone.gain.value = 0;
    for (const [f, t] of [
      [46, 'sine'],
      [49, 'sawtooth'],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = t;
      o.frequency.value = f;
      o.connect(droneLp);
      o.start();
    }
    droneLp.connect(drone);
    drone.connect(master);

    this.amb = { rotor, wind, drone };
    return this.amb;
  }

  /** Per-frame scene bed: distant rotor, artillery and radio crackle in the bunker, wind and rope in the shaft. */
  update(scene: AmbientScene, t: number, nowMs: number, calm = false): void {
    if (!this.unlocked || !this.ctx) return;
    const a = this.ensureAmbience();
    if (!a) return;
    const now = this.ctx.currentTime;
    let rotor = 0;
    let wind = 0;
    let drone = 0;
    if (scene === 'briefing') {
      rotor = 0.05 + 0.02 * Math.sin(t * 0.35);
      drone = 0.012;
    } else if (scene === 'descent') {
      rotor = Math.max(0, 0.05 * (1 - t / 3.3));
      wind = t > 2.6 ? Math.min(0.035, (t - 2.6) * 0.02) : 0;
      drone = t > 3.3 ? Math.min(0.07, 0.015 + (t - 3.3) * 0.016) : 0.012;
      if (t >= DESCENT_CLICK) drone = 0;
    }
    a.rotor.gain.setTargetAtTime(rotor, now, 0.3);
    a.wind.gain.setTargetAtTime(wind, now, 0.3);
    a.drone.gain.setTargetAtTime(drone, now, t >= DESCENT_CLICK && scene === 'descent' ? 0.05 : 0.4);

    if (scene === 'briefing') {
      if (nowMs > this.nextCrackle) {
        this.crackle();
        this.nextCrackle = nowMs + 450 + Math.random() * 2200;
      }
      if (nowMs > this.nextArty && !calm) {
        this.artillery();
        this.nextArty = nowMs + 2800 + Math.random() * 3800;
      }
    } else if (scene === 'descent') {
      if (t > 3.4 && t < DESCENT_CLICK && nowMs > this.nextDrip) {
        this.drip();
        this.nextDrip = nowMs + 500 + Math.random() * 900;
      }
      if (t > 3.4 && t < DESCENT_CLICK && nowMs > this.nextCrackle) {
        this.tone(130 + Math.random() * 30, 0.3, 'sawtooth', 0.012, 90);
        this.nextCrackle = nowMs + 900 + Math.random() * 1200;
      }
    }
  }

  private crackle(): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime;
    const dur = 0.06 + Math.random() * 0.14;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() < 0.07 ? Math.random() * 2 - 1 : 0;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800 + Math.random() * 1400;
    bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.06, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.out(-0.6));
    src.start(t0);
  }

  private artillery(): void {
    const pan = Math.random() * 1.2 - 0.6;
    this.noise(1.1, 0.16, 150, pan);
    this.tone(52, 0.9, 'sine', 0.12, 30, pan);
  }

  clickSoft(): void {
    this.tone(600, 0.02, 'square', 0.03);
  }
}
