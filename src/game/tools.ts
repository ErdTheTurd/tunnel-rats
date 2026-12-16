import { count, take } from './items';
import { SIGN_TEXT, addItem } from './extras';
import {
  CEIL_DIG_TIME,
  GEN_DIG,
  GEN_DIG_TIME,
  HARD_DIG_TIME,
  canShaft,
  cellOf,
  ceilingAbove,
  diggable,
  ensureDig,
  openShaft,
  tapWall,
  wallAhead,
} from './terrain';
import type { Dig, Peer, Sign, SimEvent, SimState, TunnelMap } from './types';

export const DIG_TIME = { wall: 4.5, cavein: 6, buried: 2.2 } as const;
export const DIG_STROKE = 0.9;
export const DIG_NOISE = { wall: 5, cavein: 6, buried: 3.5 } as const;
export const BRUSH_TIME = 1.7;
export const BRUSH_STROKE = 0.28;
export const BRUSH_USES = 3;
const REACH = 1.3;
const SIGN_REACH = 1.45;
const READ_REACH = 2.4;

export interface ToolHooks {
  push: (e: SimEvent) => void;
  say: (text: string, secs?: number) => void;
  noise: (x: number, y: number, r: number) => void;
}

export interface WorkTarget {
  kind: 'dig' | 'brush' | 'revive' | 'ceil';
  id: number;
  peer?: Peer;
  x: number;
  y: number;
  /** The player carries what the job needs. */
  have: boolean;
  dig?: Dig;
  sign?: Sign;
}

function offAxis(state: SimState, x: number, y: number): number {
  const p = state.player;
  let d = Math.atan2(y - p.y, x - p.x) - p.angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

/** What holding E would work on right now: the closest dig or dirty sign in front of the player. */
export function workTarget(state: SimState): WorkTarget | null {
  if (state.mode !== 'playing') return null;
  const { player: p, map } = state;
  let best: WorkTarget | null = null;
  let bestScore = Infinity;
  if (!p.downed) {
    for (let i = 0; i < state.peers.length; i++) {
      const q = state.peers[i]!;
      if (!q.downed || q.level !== map.level) continue;
      const dist = Math.hypot(q.x - p.x, q.y - p.y);
      if (dist < 1.3 && dist < bestScore) {
        bestScore = dist;
        best = { kind: 'revive', id: i, x: q.x, y: q.y, have: true, peer: q };
      }
    }
    if (best) return best;
  }
  for (const d of map.digs) {
    if (d.done) continue;
    const cx = d.x + 0.5;
    const cy = d.y + 0.5;
    const dist = Math.hypot(cx - p.x, cy - p.y);
    const reach = d.kind === 'buried' ? 1.0 : REACH;
    if (dist > reach) continue;
    const off = offAxis(state, cx, cy);
    if (off > (d.kind === 'buried' ? 1.1 : 0.75) && dist > 0.5) continue;
    const score = dist + off * 0.4;
    if (score < bestScore) {
      bestScore = score;
      best = { kind: 'dig', id: d.id, x: cx, y: cy, have: count(p, 'shovel') > 0, dig: d };
    }
  }
  for (const s of map.signs) {
    if (s.dirt <= 0) continue;
    const dist = Math.hypot(s.x - p.x, s.y - p.y);
    if (dist > SIGN_REACH) continue;
    const off = offAxis(state, s.x, s.y);
    if (off > 0.7) continue;
    const score = dist + off * 0.4;
    if (score < bestScore) {
      bestScore = score;
      best = { kind: 'brush', id: s.id, x: s.x, y: s.y, have: count(p, 'brush') > 0, sign: s };
    }
  }
  if (best) return best;
  const have = count(p, 'shovel') > 0;
  const up = ceilingAbove(state);
  if (up) {
    if (!canShaft(state, up.x, up.y)) return null;
    return { kind: 'ceil', id: cellOf(map, up.x, up.y), x: up.x + 0.5, y: up.y + 0.5, have };
  }
  const w = wallAhead(state);
  if (w && diggable(map, w.x, w.y)) {
    const d = ensureDig(map, w.x, w.y);
    if (d.done) return null;
    return { kind: 'dig', id: d.id, x: w.x + 0.5, y: w.y + 0.5, have, dig: d };
  }
  return null;
}

const ceilWork = new WeakMap<TunnelMap, Map<number, number>>();
function ceilProgress(m: TunnelMap): Map<number, number> {
  let c = ceilWork.get(m);
  if (!c) {
    c = new Map();
    ceilWork.set(m, c);
  }
  return c;
}

/** Seconds a dig takes: loose clay is quick, an unmarked wall is slow, hard clay slower; a brace helps. */
export function digTime(state: SimState, d: Dig): number {
  const base = d.id >= GEN_DIG ? (state.map.hard[cellOf(state.map, d.x, d.y)] ? HARD_DIG_TIME : GEN_DIG_TIME) : DIG_TIME[d.kind];
  return base * (state.player.braced ? 0.7 : 1);
}

/** Hard clay that has not been wetted: the shovel only skids. */
export function digBlocked(state: SimState, d: Dig): boolean {
  const m = state.map;
  const i = cellOf(m, d.x, d.y);
  return d.id >= GEN_DIG && m.hard[i] === 1 && !(m.wet[i]! & 1);
}

export function ceilBlocked(state: SimState, x: number, y: number): boolean {
  const m = state.map;
  const i = cellOf(m, x, y);
  return m.hardCeil[i] === 1 && !(m.wet[i]! & 2);
}

/** The line on the prompt plate for the job in front of you. */
export function workPrompt(state: SimState): { key: string; text: string } | null {
  const t = workTarget(state);
  if (!t) return null;
  if (t.kind === 'revive') return { key: 'HOLD E', text: `REVIVE ${t.peer!.name}` };
  if (t.kind === 'brush') return t.have ? { key: 'HOLD E', text: 'BRUSH SIGN' } : { key: 'E', text: 'CAKED IN DIRT. NEED BRUSH' };
  if (t.kind === 'ceil') {
    if (!t.have) return { key: 'E', text: 'NEED SHOVEL TO DIG UP' };
    return ceilBlocked(state, Math.floor(t.x), Math.floor(t.y)) ? { key: 'T', text: 'HARD CEILING. POUR WATER' } : { key: 'HOLD E', text: 'DIG UP' };
  }
  const d = t.dig!;
  if (d.id >= GEN_DIG) {
    if (!t.have) return { key: 'E', text: 'WALL. NEED SHOVEL' };
    return digBlocked(state, d) ? { key: 'T', text: 'HARD CLAY. POUR WATER' } : { key: 'HOLD E', text: 'DIG WALL' };
  }
  if (!t.have) return { key: 'E', text: d.kind === 'cavein' ? 'CAVE-IN. NEED SHOVEL' : d.kind === 'buried' ? 'MOUND. NEED SHOVEL' : 'LOOSE CLAY. NEED SHOVEL' };
  return { key: 'HOLD E', text: d.kind === 'buried' ? 'DIG MOUND' : d.kind === 'cavein' ? 'DIG OUT CAVE-IN' : 'DIG LOOSE CLAY' };
}

/** A pressed E with no tool in hand tells you what is missing. */
export function workPress(state: SimState, h: ToolHooks): boolean {
  const t = workTarget(state);
  if (!t) return false;
  if (t.kind === 'dig' && t.dig!.id >= GEN_DIG && tapWall(state, h)) return true;
  if (!t.have) {
    h.say(workPrompt(state)!.text + '.', 2.6);
    h.push({ type: 'probe', found: false });
  }
  return true;
}

/** A clean sign close enough, in front of you: its mark and meaning. */
export function signReadout(state: SimState): { sign: Sign; mark: string; hint: string; rel: number | null } | null {
  if (state.mode !== 'playing') return null;
  const { player: p, map } = state;
  let best: Sign | null = null;
  let bd = Infinity;
  for (const s of map.signs) {
    if (s.dirt > 0) continue;
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d > READ_REACH || offAxis(state, s.x, s.y) > 0.6) continue;
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  if (!best) return null;
  let rel: number | null = null;
  if (best.dir !== null) {
    rel = best.dir - p.angle;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
  }
  const t = SIGN_TEXT[best.kind];
  return { sign: best, mark: t.mark, hint: t.hint, rel };
}

/** What a finished dig does to the map: the clay becomes floor, or the mound gives up what is under it. */
export function openDig(map: TunnelMap, d: Dig): void {
  d.done = true;
  d.progress = 1;
  if (d.kind === 'buried') {
    if (d.item && !map.items.some((i) => i.id === 9000 + d.id)) addItem(map, d.item, d.x + 0.5, d.y + 0.5, 9000 + d.id);
    return;
  }
  const i = d.y * map.width + d.x;
  let f = 0;
  let n = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const j = (d.y + dy) * map.width + d.x + dx;
    if (map.cells[j] === 'floor') {
      f += map.floorZ[j]!;
      n++;
    }
  }
  map.cells[i] = 'floor';
  map.floorZ[i] = n ? f / n : map.floorZ[i]!;
  map.ceilZ[i] = map.floorZ[i]! + 0.52;
  map.wallTex[i] = 0;
}

function finishDig(state: SimState, d: Dig, h: ToolHooks): void {
  openDig(state.map, d);
  if (d.id >= GEN_DIG && state.map.secrets[cellOf(state.map, d.x, d.y)]) h.say('THROUGH. IT WAS HOLLOW.', 3.4);
  else if (d.kind === 'buried') h.say('SOMETHING UNDER THE DIRT.', 3);
  else h.say(d.kind === 'cavein' ? 'CAVE-IN CLEARED.' : 'THROUGH.', 3);
  h.push({ type: 'dig', kind: d.kind, done: true });
  h.noise(d.x + 0.5, d.y + 0.5, DIG_NOISE[d.kind] + 1);
}

/** Ticks the held-E job: strokes of the shovel or brush, noise for the shovel, wear on the brush. */
export function updateWork(state: SimState, held: boolean, dt: number, h: ToolHooks): boolean {
  const p = state.player;
  p.brushBreakT = Math.max(0, p.brushBreakT - dt);
  if (state.mode !== 'playing' || p.fallT > 0 || p.downed || state.invOpen || p.melee) {
    p.work = null;
    return false;
  }
  const t = held ? workTarget(state) : null;
  if (!t || !t.have) {
    p.work = null;
    return false;
  }
  if (!p.work || p.work.kind !== t.kind || p.work.id !== t.id) p.work = { kind: t.kind, id: t.id, t: 0 };
  const before = p.work.t;
  p.work.t += dt;
  const quiet = p.braced ? 0.6 : 1;
  if (t.kind === 'ceil') {
    const cx = Math.floor(t.x);
    const cy = Math.floor(t.y);
    const stroke = Math.floor(p.work.t / DIG_STROKE) !== Math.floor(before / DIG_STROKE);
    if (ceilBlocked(state, cx, cy)) {
      if (stroke || before === 0) {
        h.push({ type: 'tap', hollow: false });
        h.say('HARD LATERITE. WET IT FIRST.', 2.4);
      }
      return true;
    }
    const prog = ceilProgress(state.map);
    const need = CEIL_DIG_TIME * (p.braced ? 0.7 : 1);
    const got = (prog.get(t.id) ?? 0) + dt;
    prog.set(t.id, got);
    if (stroke) {
      h.push({ type: 'dig', kind: 'wall', done: false });
      h.noise(p.x, p.y, DIG_NOISE.wall * quiet);
    }
    if (got >= need) {
      prog.delete(t.id);
      openShaft(state.map, cx, cy, false);
      h.push({ type: 'dig', kind: 'wall', done: true });
      h.say('THROUGH. DAYLIGHT ABOVE.', 3.4);
      h.noise(p.x, p.y, DIG_NOISE.wall + 1);
      p.work = null;
    }
    return true;
  }
  if (t.kind === 'revive') {
    const q = t.peer!;
    q.revive = Math.min(1, q.revive + dt / 3);
    if (q.revive >= 1) {
      q.downed = false;
      h.push({ type: 'revive' });
      h.say(`${q.name} IS UP.`, 3);
    }
    return true;
  }
  if (t.kind === 'dig') {
    const d = t.dig!;
    const stroke = Math.floor(p.work.t / DIG_STROKE) !== Math.floor(before / DIG_STROKE);
    if (digBlocked(state, d)) {
      d.hitT += dt;
      if (stroke || before === 0) {
        d.hitT = 0;
        h.push({ type: 'tap', hollow: false });
        h.say('HARD CLAY. WET IT FIRST.', 2.4);
      }
      return true;
    }
    d.progress = Math.min(1, d.progress + dt / digTime(state, d));
    d.hitT += dt;
    if (stroke) {
      d.hitT = 0;
      h.push({ type: 'dig', kind: d.kind, done: false });
      h.noise(p.x, p.y, DIG_NOISE[d.kind] * quiet);
    }
    if (d.progress >= 1) {
      finishDig(state, d, h);
      p.work = null;
    }
    return true;
  }
  const s = t.sign!;
  s.dirt = Math.max(0, s.dirt - dt / BRUSH_TIME);
  if (Math.floor(p.work.t / BRUSH_STROKE) !== Math.floor(before / BRUSH_STROKE)) {
    h.push({ type: 'brush', done: false });
    h.noise(p.x, p.y, 1.2);
  }
  if (s.dirt <= 0) {
    p.work = null;
    p.brushUses += 1;
    h.push({ type: 'brush', done: true });
    h.say(`${SIGN_TEXT[s.kind].mark}. ${SIGN_TEXT[s.kind].hint}.`, 4);
    if (p.brushUses >= BRUSH_USES) {
      take(p, 'brush');
      p.brushUses = 0;
      p.brushBreakT = 1.1;
      h.push({ type: 'brush_break' });
    }
  }
  return true;
}

/** Brush wear for the pack and the little plate: bristles left, out of three. */
export function brushPips(state: SimState): number {
  return count(state.player, 'brush') > 0 ? BRUSH_USES - state.player.brushUses : 0;
}

/** E with a knife or shovel in hand and nothing else to do: prod the floor ahead for a pit under leaves. */
export function probe(state: SimState, h: ToolHooks): boolean {
  const p = state.player;
  const tool = (p.knifeOut && count(p, 'knife') > 0) || (p.shovelOut && count(p, 'shovel') > 0);
  if (state.mode !== 'playing') return false;
  if (!tool) return tapWall(state, h);
  for (const t of state.map.traps) {
    if (t.kind !== 'punji' || !t.armed || t.noticed) continue;
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    if (d > 1.15 || (offAxis(state, t.x, t.y) > 0.6 && d > 0.5)) continue;
    t.noticed = true;
    h.push({ type: 'probe', found: true });
    h.say('HOLLOW. PIT UNDER THE LEAVES.', 3.4);
    return true;
  }
  if (tapWall(state, h)) return true;
  h.push({ type: 'probe', found: false });
  h.say('SOLID.', 1.4);
  return true;
}

/** How far through the current dig or brush job the player is, 0..1. */
export function workProgress(state: SimState): number {
  const t = workTarget(state);
  const p = state.player;
  if (!t || !p.work) return 0;
  if (t.kind === 'revive') return t.peer!.revive;
  if (t.kind === 'ceil') return Math.min(1, (ceilProgress(state.map).get(t.id) ?? 0) / (CEIL_DIG_TIME * (p.braced ? 0.7 : 1)));
  if (t.kind === 'dig') return t.dig!.progress;
  return 1 - t.sign!.dirt;
}
