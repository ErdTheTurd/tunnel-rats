import { Sfx } from './audio/sfx';
import { DT, MAX_FRAME_DT, TICK_HZ } from './game/constants';
import {
  loadSave,
  readMutedPreference,
  recordRunResult,
  writeMutedPreference,
} from './game/save';
import { floorAt } from './game/map';
import { briefAt } from './game/cutscene';
import { MISSION_IDS } from './game/missions';
import { createSim, drainEvents, startMission, stepSim } from './game/sim';
import type { InputFrame, SaveData, SimState } from './game/types';
import { InputManager } from './input/inputManager';
import { textToDataUrl } from './render/font';
import { Renderer } from './render/renderer';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const reducedMotion =
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let save: SaveData = loadSave();
const sfx = new Sfx(readMutedPreference(save));
const sim = createSim(reducedMotion);
if (typeof save.lastMission === 'string' && (MISSION_IDS as string[]).includes(save.lastMission)) {
  sim.lastMission = save.lastMission as SimState['lastMission'];
}
const input = new InputManager(canvas, uiRoot);
const renderer = new Renderer(canvas);

let accum = 0;
let last = performance.now();
let runRecorded = false;
let audioReady = false;

async function ensureAudio(): Promise<void> {
  if (audioReady) return;
  audioReady = true;
  await sfx.unlock();
}

function onFirstGesture(): void {
  void ensureAudio();
  window.removeEventListener('pointerdown', onFirstGesture);
  window.removeEventListener('keydown', onFirstGesture);
}
window.addEventListener('pointerdown', onFirstGesture);
window.addEventListener('keydown', onFirstGesture);

function heldOnly(frame: InputFrame): InputFrame {
  return {
    ...frame,
    lookDelta: 0,
    pitchDelta: 0,
    flashlightPressed: false,
    firePressed: false,
    interactPressed: false,
    jumpPressed: false,
    stanceDownPressed: false,
    stanceUpPressed: false,
    startPressed: false,
    skipPressed: false,
    mutePressed: false,
  };
}

function frame(now: number): void {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > MAX_FRAME_DT) dt = MAX_FRAME_DT;
  accum += dt;

  if (sim.mode === 'title') sim.runSeed = (Math.random() * 4294967296) >>> 0;

  let steps = 0;
  if (accum >= DT) {
    // Sample only when a tick will consume it, so look deltas and presses are never dropped.
    const sampled = input.sample();
    if (sampled.mutePressed) {
      save = writeMutedPreference(sfx.toggleMute(), save);
    }
    while (accum >= DT && steps < TICK_HZ) {
      const use = steps === 0 ? sampled : heldOnly(sampled);
      stepSim(sim, use, DT);
      accum -= DT;
      steps += 1;
    }
  }

  const events = drainEvents(sim);
  sfx.handleEvents(events, now);
  const scene = sim.mode === 'briefing' ? 'briefing' : sim.mode === 'descent' ? 'descent' : 'none';
  const speaking = sim.mode === 'briefing' && sim.mission ? briefAt(sim.mission.id, sim.sceneT).speaking : false;
  sfx.update(scene, sim.sceneT, speaking, now, reducedMotion);

  if ((sim.mode === 'escaped' || sim.mode === 'complete' || sim.mode === 'dead') && !runRecorded) {
    runRecorded = true;
    save = recordRunResult(save, {
      escaped: sim.escaped,
      disarmed: sim.trapsDisarmed,
      listenHeard: sim.listenHeard,
      mission: sim.mission?.id,
    });
  }
  if (sim.mode === 'title') runRecorded = false;

  if (document.body.dataset.mode !== sim.mode) document.body.dataset.mode = sim.mode;
  renderer.render(sim, now, { locked: input.locked, hover: input.hoverLook, touch: input.touchEnabled, muted: sfx.muted });
  requestAnimationFrame(frame);
}

for (const [id, label] of [
  ['btn-light', 'LIGHT'],
  ['btn-clip', 'USE'],
  ['btn-fire', 'FIRE'],
  ['btn-jump', 'JUMP'],
  ['btn-up', 'UP'],
  ['btn-down', 'DOWN'],
] as const) {
  const el = document.getElementById(id);
  if (el) el.style.backgroundImage = `url(${textToDataUrl(label, '#e6d8b8', 2, '#120a07')})`;
}

requestAnimationFrame(frame);

declare global {
  interface Window {
    __tunnelRats?: {
      getMode: () => string;
      start: () => void;
      getPlayer: () => { x: number; y: number; angle: number; pitch: number };
      isLocked: () => boolean;
      getRenderSize: () => { w: number; h: number; scale: number };
      /** Test helper: start a mission and place the player. */
      pose: (x: number, y: number, angle: number) => void;
      /** Test/preview helper: place near tripwire looking at it. */
      poseNearTrap: () => void;
      /** Test helper: the live sim, for browser verification. */
      sim: () => SimState;
      /** Test helper: jump to a point in a mission's briefing or descent. */
      /** Test helper: start a mission straight into play. */
      mission: (mission: string, seed: number) => void;
      scene: (mode: 'briefing' | 'descent', mission: string, seed: number, t: number) => void;
    };
  }
}

window.__tunnelRats = {
  getMode: () => sim.mode,
  sim: () => sim,
  mission: (mission, seed) => {
    startMission(sim, { mission: mission as never, seed });
    sim.lastMission = mission as never;
    sim.player.flashlightOn = true;
  },
  scene: (mode, mission, seed, t) => {
    startMission(sim, { mission: mission as never, seed });
    sim.mode = mode;
    sim.sceneT = t;
  },
  start: () => startMission(sim),
  getPlayer: () => ({
    x: sim.player.x,
    y: sim.player.y,
    angle: sim.player.angle,
    pitch: sim.player.pitch,
  }),
  isLocked: () => input.locked,
  getRenderSize: () => renderer.size,
  pose: (x, y, angle) => {
    if (sim.mode !== 'playing') startMission(sim);
    sim.player.x = x;
    sim.player.y = y;
    sim.player.angle = angle;
    sim.player.z = floorAt(sim.map, x, y);
  },
  poseNearTrap: () => {
    startMission(sim);
    const trap = sim.map.traps[0];
    if (!trap) return;
    // Narrow shaft, looking south at the wire: stakes, walls and clay all read.
    sim.player.x = trap.x;
    sim.player.y = trap.y - 1.6;
    sim.player.angle = Math.PI / 2;
    sim.player.flashlightOn = true;
    trap.noticed = true;
    sim.message = 'Tripwire. Thin as fishing line. Stop.';
    sim.messageT = 4;
  },
};
