export type ScreenMode = 'title' | 'playing' | 'dead' | 'escaped';

export type SimEvent =
  | { type: 'drip' }
  | { type: 'crawl'; intensity: number }
  | { type: 'distant_scrape' }
  | { type: 'trap_click' }
  | { type: 'trap_trigger' }
  | { type: 'pistol_fire' }
  | { type: 'hurt' }
  | { type: 'listen_cue' }
  | { type: 'escape' }
  | { type: 'die' }
  | { type: 'flashlight_toggle'; on: boolean };

export type CellKind = 'wall' | 'floor' | 'exit';

export interface Trap {
  id: string;
  x: number;
  y: number;
  /** World angle the tripwire faces (perpendicular to corridor). */
  facing: number;
  armed: boolean;
  noticed: boolean;
  kind: 'tripwire';
  /** Axis the wire runs along. Stakes sit in the walls at both ends. */
  axis: 'x' | 'y';
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type PropKind = 'crate' | 'canteen' | 'root';

export interface Prop {
  kind: PropKind;
  x: number;
  y: number;
  /** Collision radius; 0 = walk-through. */
  solidR: number;
}

export interface ListenPoint {
  id: string;
  x: number;
  y: number;
  fired: boolean;
}

export interface TunnelMap {
  width: number;
  height: number;
  cells: CellKind[];
  /** Per-cell floor / ceiling height at cell centre (world units). Walls hold the blur of their neighbours. */
  floorZ: number[];
  ceilZ: number[];
  /** Wall texture variant per cell. */
  wallTex: number[];
  props: Prop[];
  spawnX: number;
  spawnY: number;
  spawnAngle: number;
  traps: Trap[];
  listenPoints: ListenPoint[];
}

export interface PlayerState {
  x: number;
  y: number;
  angle: number;
  health: number;
  ammo: number;
  flashlightOn: boolean;
  pistolCd: number;
  crawling: boolean;
  /** Vertical look as a y-shear amount (radians-ish, small). */
  pitch: number;
  /** Floor height under the player, smoothed. */
  z: number;
  /** Advances with distance crawled; drives bob, sway and arm cycle. */
  crawlPhase: number;
}

export interface SimState {
  mode: ScreenMode;
  map: TunnelMap;
  player: PlayerState;
  time: number;
  /** Accumulated events since last drain. */
  events: SimEvent[];
  message: string | null;
  messageT: number;
  reducedMotion: boolean;
  escaped: boolean;
  died: boolean;
  trapsDisarmed: number;
  listenHeard: number;
}

export interface InputFrame {
  forward: number;
  strafe: number;
  turn: number;
  /** Yaw change in radians for this frame (mouse / touch drag). */
  lookDelta: number;
  /** Pitch change in radians for this frame; optional. */
  pitchDelta?: number;
  flashlightPressed: boolean;
  firePressed: boolean;
  interactPressed: boolean;
  startPressed: boolean;
  mutePressed: boolean;
}

export interface SaveData {
  v: number;
  muted: boolean;
  completedOnce: boolean;
  bestDisarmed: number;
  listenCuesHeard: number;
  runs: number;
  /** Preserve unknown future keys. */
  [key: string]: unknown;
}
