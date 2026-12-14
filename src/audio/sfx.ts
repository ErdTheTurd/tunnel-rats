import { MUTE_KEY } from '../game/constants';
import type { SimEvent } from '../game/types';

/**
 * Procedural Web Audio — drips, crawl, distant scrape, trap click.
 * Unlocks on first user gesture. No external audio files.
 */
export class Sfx {
  muted = true;
  private unlocked = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private crawlGain: GainNode | null = null;
  private lastCrawl = 0;

  constructor(muted = true) {
    this.muted = muted;
    try {
      if (typeof localStorage !== 'undefined') {
        const m = localStorage.getItem(MUTE_KEY);
        if (m === '1') this.muted = true;
        if (m === '0') this.muted = false;
      }
    } catch {
      /* ignore */
    }
  }

  async unlock(): Promise<void> {
    if (this.unlocked) return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.4;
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
    if (this.master) this.master.gain.value = m ? 0 : 0.4;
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
        case 'pickup':
          this.tone(520, 0.08, 'triangle', 0.05, 700);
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
          this.clickSoft();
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

  knock(): void {
    this.tone(120, 0.06, 'square', 0.08, 70);
    this.noise(0.05, 0.08, 500);
  }

  enemyTell(kind: string, pan: number, vol: number): void {
    const v = Math.max(0, Math.min(1, vol));
    if (kind === 'step') {
      this.noise(0.09, 0.12 * v, 420, pan);
      this.tone(62, 0.08, 'triangle', 0.08 * v, 38, pan);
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

  clickSoft(): void {
    this.tone(600, 0.02, 'square', 0.03);
  }
}
