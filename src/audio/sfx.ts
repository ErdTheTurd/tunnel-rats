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
          this.trapTrigger();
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

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    gain = 0.15,
    freqEnd?: number,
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
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, gain = 0.1, lowpass = 800): void {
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
    g.connect(this.master);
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

  trapTrigger(): void {
    this.noise(0.2, 0.18, 900);
    this.tone(90, 0.25, 'sawtooth', 0.12, 40);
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
