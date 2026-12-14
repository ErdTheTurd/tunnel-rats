import { BRIEF_CPS, BRIEF_LEAD_IN, BRIEF_LEAD_OUT, DESCENT_CLICK, DESCENT_DURATION } from './constants';
import { BRIEF_VOICE } from './briefVoice';
import { missionDef } from './missions';
import type { MissionId } from './types';

export type BriefShot = 'close' | 'map' | 'wide';

/** Camera for each of the four lines: close-up, map, wide, then back on the general. */
export const BRIEF_SHOTS: BriefShot[] = ['close', 'map', 'wide', 'close'];

const LINE_LEAD = 0.35;
const LINE_HOLD = 0.95;
/** Mouth-level samples per second in the voice envelope. */
export const VOICE_ENV_HZ = 25;

export interface BriefLine {
  text: string;
  shot: BriefShot;
  start: number;
  typeStart: number;
  typeEnd: number;
  end: number;
  /** Recorded voice for this line, if there is one. */
  voice: { file: string; duration: number; env: string } | null;
}

export interface BriefTimeline {
  lines: BriefLine[];
  total: number;
}

const cache = new Map<MissionId, BriefTimeline>();

export function briefTimeline(id: MissionId): BriefTimeline {
  let tl = cache.get(id);
  if (tl) return tl;
  const lines: BriefLine[] = [];
  let t = BRIEF_LEAD_IN;
  missionDef(id).brief.forEach((text, i) => {
    const typeStart = t + LINE_LEAD;
    const voice = BRIEF_VOICE[id]?.[i] ?? null;
    const typeEnd = typeStart + (voice ? voice.duration : text.length / BRIEF_CPS);
    const end = typeEnd + LINE_HOLD;
    lines.push({ text, shot: BRIEF_SHOTS[i]!, start: t, typeStart, typeEnd, end, voice });
    t = end;
  });
  tl = { lines, total: t + BRIEF_LEAD_OUT };
  cache.set(id, tl);
  return tl;
}

export interface BriefFrame {
  t: number;
  shot: BriefShot;
  lineIdx: number;
  /** The subtitle as typed so far, and the whole line (for layout). */
  typed: string;
  full: string;
  speaking: boolean;
  /** 0..1 fade from/to black at the ends. */
  fade: number;
  /** Seconds since the shot started, for camera drift and pointing. */
  shotT: number;
  /** Seconds since the current line started typing. */
  lineT: number;
  /** Mouth level 0-9 from the recorded line's amplitude; 0 when silent, -1 for a line with no recording. */
  amp: number;
}

export function briefAt(id: MissionId, t: number): BriefFrame {
  const tl = briefTimeline(id);
  let idx = 0;
  for (let i = 0; i < tl.lines.length; i++) if (t >= tl.lines[i]!.start) idx = i;
  const line = tl.lines[idx]!;
  const typing = t >= line.typeStart && t < line.typeEnd;
  const prog = t < line.typeStart ? 0 : Math.min(1, (t - line.typeStart) / Math.max(0.01, line.typeEnd - line.typeStart));
  const shown = Math.min(line.text.length, Math.floor(prog * line.text.length + (prog >= 1 ? 1 : 0)));
  const envCh = line.voice && typing ? line.voice.env.charCodeAt(Math.floor((t - line.typeStart) * VOICE_ENV_HZ)) : NaN;
  const amp = Number.isNaN(envCh) ? (typing && !line.voice ? -1 : 0) : envCh - 48;
  const fadeIn = Math.min(1, t / BRIEF_LEAD_IN);
  const fadeOut = Math.min(1, (tl.total - t) / BRIEF_LEAD_OUT);
  return {
    t,
    shot: t < BRIEF_LEAD_IN * 0.6 ? 'wide' : line.shot,
    lineIdx: idx,
    typed: line.text.slice(0, shown),
    full: line.text,
    speaking: typing,
    fade: Math.max(0, Math.min(fadeIn, fadeOut)),
    shotT: Math.max(0, t - line.start),
    lineT: Math.max(0, t - line.typeStart),
    amp,
  };
}

export type DescentPhase = 'clearing' | 'shaft' | 'dark' | 'light';

export const DESCENT_CLEARING_END = 3.3;
export const DESCENT_SHAFT_END = 7.0;

export function descentPhase(t: number): DescentPhase {
  if (t < DESCENT_CLEARING_END) return 'clearing';
  if (t < DESCENT_SHAFT_END) return 'shaft';
  if (t < DESCENT_CLICK) return 'dark';
  return 'light';
}

export { DESCENT_CLICK, DESCENT_DURATION };
