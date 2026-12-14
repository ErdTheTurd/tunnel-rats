import { Sfx } from './audio/sfx';
import { DT, MAX_FRAME_DT, TICK_HZ } from './game/constants';
import {
  loadSave,
  readMutedPreference,
  recordRunResult,
  writeMutedPreference,
} from './game/save';
import { createSim, drainEvents, startMission, stepSim } from './game/sim';
import type { InputFrame, SaveData } from './game/types';
import { InputManager } from './input/inputManager';
import { Renderer } from './render/renderer';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const reducedMotion =
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let save: SaveData = loadSave();
const sfx = new Sfx(readMutedPreference(save));
const sim = createSim(reducedMotion);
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
    flashlightPressed: false,
    firePressed: false,
    interactPressed: false,
    startPressed: false,
    mutePressed: false,
  };
}

function frame(now: number): void {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > MAX_FRAME_DT) dt = MAX_FRAME_DT;
  accum += dt;

  const sampled = input.sample();
  if (sampled.mutePressed) {
    save = writeMutedPreference(sfx.toggleMute(), save);
  }

  let steps = 0;
  while (accum >= DT && steps < TICK_HZ) {
    const use = steps === 0 ? sampled : heldOnly(sampled);
    stepSim(sim, use, DT);
    accum -= DT;
    steps += 1;
  }

  const events = drainEvents(sim);
  sfx.handleEvents(events, now);

  if ((sim.mode === 'escaped' || sim.mode === 'dead') && !runRecorded) {
    runRecorded = true;
    save = recordRunResult(save, {
      escaped: sim.escaped,
      disarmed: sim.trapsDisarmed,
      listenHeard: sim.listenHeard,
    });
  }
  if (sim.mode === 'title') runRecorded = false;

  renderer.render(sim, now);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

declare global {
  interface Window {
    __tunnelRats?: {
      getMode: () => string;
      start: () => void;
      getPlayer: () => { x: number; y: number; angle: number };
      /** Test/preview helper: place near tripwire looking at it. */
      poseNearTrap: () => void;
    };
  }
}

window.__tunnelRats = {
  getMode: () => sim.mode,
  start: () => startMission(sim),
  getPlayer: () => ({
    x: sim.player.x,
    y: sim.player.y,
    angle: sim.player.angle,
  }),
  poseNearTrap: () => {
    startMission(sim);
    const trap = sim.map.traps[0];
    if (!trap) return;
    // Narrow shaft, looking south at the wire — walls + clay + trap all read.
    sim.player.x = 3.0;
    sim.player.y = trap.y - 1.55;
    sim.player.angle = Math.PI / 2;
    sim.player.flashlightOn = true;
    trap.noticed = true;
    sim.message = 'Tripwire. Thin as fishing line. Stop.';
    sim.messageT = 4;
  },
};
