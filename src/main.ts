import { RECIPES } from './game/craft';
import { Sfx } from './audio/sfx';
import { DT, MAX_FRAME_DT, TICK_HZ } from './game/constants';
import {
  loadSave,
  readMutedPreference,
  recordRunResult,
  writeMutedPreference,
} from './game/save';
import { floorAt } from './game/map';
import { briefAt, briefTimeline } from './game/cutscene';
import { MISSION_IDS } from './game/missions';
import { isKey } from './input/bindings';
import { rigSite, TRAP_SITES } from './game/traproom';
import type { ItemKind, TrapRoomKind } from './game/types';
import { grantItem } from './game/items';
import { applyLook, createSim, doorPrompt, drainEvents, startCoopRun, startMission, startRun, stepSim } from './game/sim';
import type { InputFrame, SaveData, SimState } from './game/types';
import { InputManager } from './input/inputManager';
import { textToDataUrl } from './render/font';
import { benchOrigin } from './render/benchView';
import { Renderer } from './render/renderer';
import { randomId } from './net/codes';
import { SupabaseLink } from './net/link';
import { LobbyUi } from './net/lobbyUi';
import { CoopSession } from './net/session';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const reducedMotion =
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let save: SaveData = loadSave();
const sfx = new Sfx(readMutedPreference(save));
const sim = createSim(reducedMotion, !new URLSearchParams(location.search).has('notut'));
if (typeof save.lastMission === 'string' && (MISSION_IDS as string[]).includes(save.lastMission)) {
  sim.lastMission = save.lastMission as SimState['lastMission'];
}
const input = new InputManager(canvas, uiRoot);
const renderer = new Renderer(canvas);
input.packHit = (x, y) => renderer.packHitTest(x, y, sim);
input.benchPoint = (x, y) => renderer.benchPoint(x, y, sim);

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
  window.removeEventListener('pointerdown', onFirstGesture, true);
  window.removeEventListener('keydown', onFirstGesture, true);
}
window.addEventListener('pointerdown', onFirstGesture, true);
window.addEventListener('keydown', onFirstGesture, true);

/** Co-op: one room at a time, opened from the title screen, closed whenever the tab hides. */
let session = new CoopSession(() => new SupabaseLink(), randomId(), 'RAT');
function makeSession(name: string): CoopSession {
  session.leave();
  session = new CoopSession(() => new SupabaseLink(), randomId(), name);
  session.onChange = () => lobby.refresh();
  session.onStart = (mission, seed, options) => {
    startCoopRun(sim, mission, seed, options);
    session.attach(sim);
  };
  return session;
}
const lobby = new LobbyUi(uiRoot, () => session, makeSession, () => {
  void ensureAudio();
  startRun(sim, sim.runSeed);
}, () => sim.options);
const leaveRoom = (): void => {
  if (session.phase !== 'off') session.leave();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) leaveRoom();
});
window.addEventListener('pagehide', leaveRoom);

function heldOnly(frame: InputFrame): InputFrame {
  return {
    ...frame,
    lookDelta: 0,
    pitchDelta: 0,
    flashlightPressed: false,
    firePressed: false,
    interactPressed: false,
    meleePressed: false,
    shovePressed: false,
    inventoryPressed: false,
    menuNav: 0,
    menuPick: -1,
    menuTab: 0,
    pourPressed: false,
    mapPressed: false,
    bookPressed: false,
    jumpPressed: false,
    stanceDownPressed: false,
    stanceUpPressed: false,
    startPressed: false,
    skipPressed: false,
    mutePressed: false,
    controlsPressed: false,
    pausePressed: false,
    pauseSet: false,
    clickPressed: false,
    cancelPressed: false,
    pointer: frame.pointer ? { ...frame.pointer, pressed: false, released: false } : undefined,
  };
}

let voiceKey = '';
function driveVoice(): void {
  if (sim.mode !== 'briefing' || !sim.mission) {
    if (voiceKey) {
      sfx.stopVoice();
      voiceKey = '';
    }
    return;
  }
  const id = sim.mission.id;
  const tl = briefTimeline(id);
  for (const l of tl.lines) if (l.voice) void sfx.preloadVoice(`${import.meta.env.BASE_URL}audio/brief/${l.voice.file}`);
  const f = briefAt(id, sim.sceneT);
  const line = tl.lines[f.lineIdx]!;
  if (!line.voice || sim.sceneT < line.typeStart || sim.sceneT >= line.typeEnd) return;
  const key = `${id}:${f.lineIdx}`;
  if (key === voiceKey) return;
  voiceKey = key;
  void sfx.playVoice(`${import.meta.env.BASE_URL}audio/brief/${line.voice.file}`, sim.sceneT - line.typeStart);
}

function frame(now: number): void {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > MAX_FRAME_DT) dt = MAX_FRAME_DT;
  accum += dt;

  input.tutorialOpen = sim.mode === 'tutorial';
  input.packOpen = ((sim.invOpen || sim.mapOpen || sim.bookOpen) && sim.mode === 'playing') || sim.mode === 'tutorial';
  input.setBench(!!sim.bench && sim.mode === 'playing');
  sim.view = { w: renderer.size.w, h: renderer.size.h };
  if (sim.mode === 'title') sim.runSeed = (Math.random() * 4294967296) >>> 0;

  const look = input.takeLook();
  if (sim.mode === 'playing' && !sim.invOpen && !sim.mapOpen && !sim.bookOpen && sim.player.climbDir === 0 && !sim.card && !sim.paused && !sim.bench && !sim.reading && (look.yaw || look.pitch)) applyLook(sim, look.yaw, look.pitch);

  let steps = 0;
  if (accum >= DT) {
    // Sample only when a tick will consume it, so look deltas and presses are never dropped.
    const sampled = input.sample();
    if (session.active && sim.mode === 'title') sampled.startPressed = false;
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

  if (session.phase === 'playing' && sim.mode === 'title') session.leave();
  session.tick(sim, dt);
  lobby.update(sim.mode, sim.card);
  const events = drainEvents(sim);
  sfx.handleEvents(events, now);
  const scene = sim.mode === 'briefing' || sim.mode === 'tutorial' ? 'briefing' : sim.mode === 'descent' ? 'descent' : 'none';
  driveVoice();
  sfx.update(scene, sim.sceneT, now, reducedMotion);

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
  ['btn-melee', 'HIT'],
  ['btn-pack', 'PACK'],
] as const) {
  const el = document.getElementById(id);
  if (el) el.style.backgroundImage = `url(${textToDataUrl(label, '#e6d8b8', 2, '#120a07')})`;
}

const muteBtn = document.getElementById('btn-mute') as HTMLButtonElement | null;
const volSlider = document.getElementById('vol') as HTMLInputElement | null;
function syncAudioUi(): void {
  if (muteBtn) {
    muteBtn.style.backgroundImage = `url(${textToDataUrl(sfx.muted ? 'MUTED' : 'SOUND', sfx.muted ? '#d8a850' : '#e6d8b8', 1, '#120a07')})`;
    muteBtn.setAttribute('aria-pressed', sfx.muted ? 'true' : 'false');
  }
  if (volSlider) volSlider.value = String(Math.round(sfx.volume * 100));
}
muteBtn?.addEventListener('click', () => {
  save = writeMutedPreference(sfx.toggleMute(), save);
  syncAudioUi();
  void ensureAudio();
});
volSlider?.addEventListener('input', () => {
  sfx.setVolume(Number(volSlider.value) / 100);
  void ensureAudio();
});
document.getElementById('btn-help')?.addEventListener('click', () => input.pressControls());
window.addEventListener('keydown', (e) => {
  if (isKey(e.code, 'volumeDown') || isKey(e.code, 'volumeUp')) {
    sfx.setVolume(sfx.volume + (isKey(e.code, 'volumeDown') ? -0.1 : 0.1));
    syncAudioUi();
  }
  if (isKey(e.code, 'mute')) setTimeout(syncAudioUi, 60);
});
syncAudioUi();

requestAnimationFrame(frame);

declare global {
  interface Window {
    __tunnelRats?: {
      getMode: () => string;
      start: () => void;
      getPlayer: () => { x: number; y: number; angle: number; pitch: number };
      isLocked: () => boolean;
      /** Test helper: where a point in the top-down view sits on the screen, in CSS pixels. */
      benchClient: (x: number, y: number) => { x: number; y: number } | null;
      getRenderSize: () => { w: number; h: number; scale: number };
      /** Test helper: put an item (or a found map) in the pack. */
      grant: (kind: string, n: number) => void;
      /** Test helper: where a recipe sits in the crafting table, or -1. */
      recipeIndex: (id: string) => number;
      /** Test helper: start a mission and place the player. */
      pose: (x: number, y: number, angle: number) => void;
      /** Test/preview helper: place near tripwire looking at it. */
      poseNearTrap: () => void;
      /** Test helper: the live sim, for browser verification. */
      sim: () => SimState;
      /** Test helper: teammates whose sprite pixels reached the screen last frame, by id. */
      peersOnScreen: () => Record<string, number>;
      /** Test helper: the prompt line a door or jammed grate would show. */
      prompt: () => string | null;
      /** Test helper: rig a trap room at one of the authored sites. */
      rig: (site: number, kind: TrapRoomKind) => void;
      rigged: () => { level: number };
      /** Test helper: jump to a point in a mission's briefing or descent. */
      /** Test helper: start a mission straight into play. */
      mission: (mission: string, seed: number) => void;
      scene: (mode: 'briefing' | 'descent', mission: string, seed: number, t: number) => void;
    };
  }
}

window.__tunnelRats = {
  getMode: () => sim.mode,
  grant: (kind, n) => {
    for (let i = 0; i < n; i++) grantItem(sim, kind as ItemKind, 1, 77 + i, { push: () => {}, say: () => {} });
  },
  recipeIndex: (id) => RECIPES.findIndex((r) => r.id === id),
  sim: () => sim,
  peersOnScreen: () => Object.fromEntries(renderer.peerPx),
  prompt: () => doorPrompt(sim),
  rig: (site, kind) => {
    rigSite(sim, TRAP_SITES[site]!, kind);
  },
  rigged: () => ({ level: sim.levels.findIndex((m) => m.trapRooms.length > 0) }),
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
  benchClient: (x, y) => {
    const b = sim.bench;
    if (!b) return null;
    const r = renderer.canvas.getBoundingClientRect();
    const o = benchOrigin(renderer.size.w, renderer.size.h, b);
    return { x: r.left + ((o.x + x) / renderer.size.w) * r.width, y: r.top + ((o.y + y) / renderer.size.h) * r.height };
  },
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
