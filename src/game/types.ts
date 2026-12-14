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
  lookDelta: number;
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
