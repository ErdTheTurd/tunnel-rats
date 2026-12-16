import type { TutState } from './tutorial';

export type ScreenMode = 'title' | 'tutorial' | 'briefing' | 'descent' | 'playing' | 'dead' | 'escaped' | 'complete';

export type MissionId =
  | 'rescue_pow'
  | 'intel_docs'
  | 'destroy_cache'
  | 'radio_codebook'
  | 'map_network'
  | 'dog_tags'
  | 'ammo_store'
  | 'officer_case'
  | 'hospital_intel'
  | 'recon_film';

export type MissionObjectKind =
  | 'pow'
  | 'docs'
  | 'cache'
  | 'radio'
  | 'marker'
  | 'tags'
  | 'ammostore'
  | 'mapcase'
  | 'ledger'
  | 'medcrate'
  | 'camera'
  | 'charge';

export interface MissionObject {
  id: number;
  kind: MissionObjectKind;
  level: number;
  x: number;
  y: number;
  /** Taken, used or planted. */
  done: boolean;
}

export interface MissionState {
  id: MissionId;
  seed: number;
  objects: MissionObject[];
  /** Objective met; the exit now counts. */
  complete: boolean;
  /** Mission-specific progress: markers charted, intel gathered, charge planted... */
  progress: number;
  total: number;
  /** Seconds left on a planted charge, or null. */
  fuse: number | null;
  /** Length of the fuse as set, for the HUD. */
  fuseLen: number;
  /** The rescued man, once cut loose. */
  pow: { x: number; y: number; level: number; phase: number; wait: number; moving: boolean } | null;
  /** The enemy id carrying the case, for the officer mission. */
  carrierId: number | null;
  /** Briefing map pin positions as level + cell. */
  flash: number;
  /** Seconds of play, for the debrief. */
  clock: number;
}

export type SimEvent =
  | { type: 'drip' }
  | { type: 'rummage'; kind: PropKind }
  | { type: 'radio_tune'; clip: number }
  | { type: 'eat' }
  | { type: 'bench_open' }
  | { type: 'bench_close' }
  | { type: 'bench'; kind: 'slide' | 'lift' | 'click' | 'thunk' | 'rattle' | 'wheel' | 'crank' | 'paper' | 'drop' | 'unlock' | 'splash' | 'snip'; v?: number }
  | { type: 'crawl'; intensity: number }
  | { type: 'distant_scrape' }
  | { type: 'trap_click' }
  | { type: 'trap_trigger'; kind: TrapKind }
  | { type: 'blast'; kind: TrapKind }
  | { type: 'ring' }
  | { type: 'door_creak'; kind: DoorKind }
  | { type: 'door_locked' }
  | { type: 'plate_click' }
  | { type: 'door_slam'; kind: TrapRoomKind }
  | { type: 'room_work'; kind: 'dig' | 'pry'; v: number }
  | { type: 'gas_hiss' }
  | { type: 'draft' }
  | { type: 'pickup'; item: ItemKind | PropKind }
  | { type: 'use_item'; item: ItemKind }
  | { type: 'melee'; kind: MeleeKind; hit: boolean }
  | { type: 'battery_dead' }
  | { type: 'level_change' }
  | { type: 'melee_hit' }
  | { type: 'jump' }
  | { type: 'land' }
  | { type: 'stance'; stance: number }
  | { type: 'buzz'; pan: number; vol: number }
  | { type: 'enemy_sound'; kind: EnemySound; pan: number; vol: number }
  | { type: 'enemy_die'; pan: number; vol: number }
  | { type: 'enemy_hit'; pan: number }
  | { type: 'pistol_fire' }
  | { type: 'hurt' }
  | { type: 'listen_cue' }
  | { type: 'escape' }
  | { type: 'objective'; step: 'take' | 'plant' | 'free' | 'chart' | 'done' | 'blocked' }
  | { type: 'fuse_tick' }
  | { type: 'mission_blast' }
  | { type: 'scene'; scene: 'briefing' | 'descent' | 'end' }
  | { type: 'die' }
  | { type: 'flashlight_toggle'; on: boolean }
  | { type: 'dig'; kind: DigKind; done: boolean }
  | { type: 'brush'; done: boolean }
  | { type: 'tap'; hollow: boolean }
  | { type: 'blip' }
  | { type: 'pour' }
  | { type: 'fill' }
  | { type: 'craft' }
  | { type: 'climb'; stage: 'up' | 'top' | 'down' }
  | { type: 'mark' }
  | { type: 'unfold' }
  | { type: 'fit' }
  | { type: 'brush_break' }
  | { type: 'probe'; found: boolean }
  | { type: 'pit_fall'; stage: 'drop' | 'land' }
  | { type: 'wake' }
  | { type: 'lid_pop' }
  | { type: 'revive' }
  | { type: 'down' }
  | { type: 'whack'; hit: boolean }
  | { type: 'peer_hurt'; id: string; amount: number }
  | { type: 'noise_out'; level: number; x: number; y: number; r: number };

export type TrapKind =
  | 'tripwire'
  | 'grenade'
  | 'punji'
  | 'mace'
  | 'whip'
  | 'arrow'
  | 'canwire'
  | 'deadfall'
  | 'viper'
  | 'hornets'
  | 'collapse'
  | 'nail'
  | 'flood';
export type EnemySound = 'step' | 'scrape' | 'whisper' | 'snore' | 'breath';
export type DoorKind = 'hatch' | 'floor' | 'ceiling';
export type EnemyState = 'patrol' | 'investigate' | 'chase' | 'search' | 'dead' | 'sleep' | 'waking' | 'hidden' | 'lunge';
export type EnemyRole = 'patrol' | 'sleeper' | 'ambusher' | 'sentry';

export interface Door {
  id: number;
  kind: DoorKind;
  /** Cell coordinates. */
  x: number;
  y: number;
  material: 'wood' | 'bamboo';
  /** 0 closed .. 1 open. */
  open: number;
  wantOpen: boolean;
  hidden: boolean;
  revealed: boolean;
  locked: boolean;
  /** Trapdoors: the level and door index this one connects to. */
  link: { level: number; door: number } | null;
  hinted?: boolean;
  /** A spike board waits below this trapdoor until it is levered out. */
  spikes?: boolean;
  spikeSeen?: boolean;
  /** A trap room's door: it stands open until the plate is stepped on, then it is jammed shut. */
  slam?: boolean;
}

export type TrapRoomKind = 'slam_dig' | 'grate_gap' | 'gas_pry';

/** A dead-end chamber that shuts behind you. There is always a way out. */
export interface TrapRoom {
  id: string;
  kind: TrapRoomKind;
  level: number;
  room: string;
  /** The hidden pressure plate, as a cell. */
  plate: { x: number; y: number };
  /** Index into the level's doors. */
  door: number;
  state: 'armed' | 'clicked' | 'sprung' | 'free';
  /** Seconds since the plate clicked, then since the door slammed. */
  t: number;
  /** Dig or pry progress, 0..1. */
  progress: number;
  /** Cells of the crawl gap, still looking like boards in the clay until found. */
  gap: { x: number; y: number }[];
  gapOpen: boolean;
  /** Seconds the gas has been seeping. */
  gasT: number;
  /** Seconds since the last dig or pry press. */
  workT: number;
}

export interface Enemy {
  id: number;
  variant: number;
  x: number;
  y: number;
  facing: number;
  hp: number;
  state: EnemyState;
  stateT: number;
  patrol: { x: number; y: number }[];
  patrolIdx: number;
  target: { x: number; y: number } | null;
  path: { x: number; y: number }[];
  repathT: number;
  attackCd: number;
  windup: number;
  stepT: number;
  walkPhase: number;
  voiceT: number;
  moving: boolean;
  seesPlayer: boolean;
  hitFlash: number;
  deadT: number;
  /** 0..1 how alert the enemy is (drives the stealth read). */
  alert: number;
  /** Carries the map case in the officer mission. */
  officer?: boolean;
  /** Seconds left reeling from a shove or a punch. */
  stunT?: number;
  role?: EnemyRole;
  /** Where a sleeper lies or an ambusher waits. */
  home?: { x: number; y: number };
  /** Seconds of torch light on a sleeper's face. */
  lightT?: number;
  /** Where the host last said he was; a guest eases toward it. */
  nx?: number;
  ny?: number;
}

export type CellKind = 'wall' | 'floor' | 'exit';

export interface Trap {
  id: string;
  x: number;
  y: number;
  /** World angle the tripwire faces (perpendicular to corridor). */
  facing: number;
  armed: boolean;
  noticed: boolean;
  triggered?: boolean;
  /** Index into map.props when the charge sits in a lid or drawer instead of across a corridor. */
  prop?: number;
  /** Seconds until a delayed trap lands (mace, deadfall, arrow). 0 when idle. */
  pending?: number;
  /** Seconds since it went off, for animation. */
  firedT?: number;
  /** Flooded tunnel: the cells that fill. */
  region?: { x: number; y: number }[];
  kind: TrapKind;
  /** Axis the wire runs along. Stakes sit in the walls at both ends. */
  axis: 'x' | 'y';
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type PropKind =
  | 'plate'
  | 'crate'
  | 'canteen'
  | 'root'
  | 'bar'
  | 'ammo'
  | 'medkit'
  | 'mat'
  | 'lantern'
  | 'shrine'
  | 'stove'
  | 'vent'
  | 'well'
  | 'table'
  | 'rubble'
  | 'cot'
  | 'sacks'
  | 'pot'
  | 'radio'
  | 'shelf'
  | 'desk'
  | 'maptable'
  | 'ktable'
  | 'strongbox'
  | 'footlocker'
  | 'panel';

export type ItemKind =
  | 'ammo'
  | 'bandage'
  | 'matches'
  | 'battery'
  | 'knife'
  | 'cutters'
  | 'charge'
  | 'bar'
  | 'key'
  | 'intel'
  | 'tags'
  | 'codebook'
  | 'camera'
  | 'mapcase'
  | 'ledger'
  | 'brasskey'
  | 'note'
  | 'shovel'
  | 'brush'
  | 'bulb'
  | 'lamp'
  | 'canteen'
  | 'bucket'
  | 'map'
  | 'charcoal'
  | 'ladder'
  | 'torch'
  | 'parchment'
  | 'bamboo'
  | 'vine'
  | 'cloth'
  | 'stick'
  | 'fuel'
  | 'bristles'
  | 'wire'
  | 'brace'
  | 'kit'
  | 'manual'
  | 'scrap'
  | 'glass'
  | 'powder'
  | 'casing'
  | 'blade'
  | 'haft'
  | 'rope'
  | 'medkit';

/** A thing lying on the floor that E picks up. */
export interface PickupItem {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  taken: boolean;
}

export type RoomKind =
  | 'entry'
  | 'sleeping'
  | 'kitchen'
  | 'well'
  | 'shrine'
  | 'junction'
  | 'collapse'
  | 'aid'
  | 'ammo'
  | 'conference'
  | 'cell'
  | 'radio'
  | 'storeroom'
  | 'officer'
  | 'lantern'
  | 'exit'
  | 'vent';

/** A named, purpose-built chamber (or landmark) in the dug network. */
export interface Room {
  id: string;
  kind: RoomKind;
  name: string;
  level: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type MeleeKind = 'punch' | 'stab' | 'shove' | 'takedown' | 'whack';

export interface MeleeState {
  kind: MeleeKind;
  t: number;
  dur: number;
  /** The blow has landed (or missed) this swing. */
  done: boolean;
  /** Left or right hand throws it. */
  hand: 0 | 1;
}

export interface Prop {
  kind: PropKind;
  x: number;
  y: number;
  /** Collision radius; 0 = walk-through. */
  solidR: number;
  /** Items the player can pick up by walking over them (or pressing E for the bar). */
  pickup?: boolean;
  /** Present when E does something here: search, read, eat, tune. */
  use?: PropUse;
}

export type UseKind = 'search' | 'read' | 'eat' | 'radio' | 'ash' | 'well' | 'lock' | 'panel';

/** What a piece of furniture does when you work it, and what it has already done. */
export interface PropUse {
  kind: UseKind;
  /** The prompt, e.g. SEARCH DESK. */
  verb: string;
  /** Something has been opened, lifted or taken: the world sprite shows it. */
  used: boolean;
  /** What the drawers and lids hold. */
  loot: { kind: ItemKind; n: number } | null;
  /** Health recovered by eating or drinking. */
  heal: number;
  /** A paper that lies in the open. */
  doc: { title: string; lines: string[]; map?: boolean } | null;
  /** Radio: which clip plays next. */
  clip?: number;
  /** The key-and-lock chain this prop belongs to, and which end of it. */
  chain?: string;
  role?: 'source' | 'target';
  /** A desk keeps a copy of the field manual. */
  manual?: boolean;
  /** The top-down view of this prop, kept so a searched drawer stays open. */
  bench?: Bench;
}

export type ChainType = 'well_key' | 'combo' | 'map_panel' | 'radio_combo';

/** A multi-step puzzle: something found in one place opens something somewhere else. */
export interface Chain {
  id: string;
  type: ChainType;
  /** [level, prop index] of the prop that holds the clue or key. */
  source: [number, number];
  /** [level, prop index] of the lock. */
  target: [number, number];
  /** Three digits for the strongbox wheels. */
  code: number[];
  /** What the target gives. */
  reward: ItemKind[];
  opened: boolean;
}

export type BObjType =
  | 'drawer' | 'lid' | 'cloth' | 'papers' | 'jar' | 'bowl' | 'weight' | 'plate'
  | 'item' | 'doc' | 'wire' | 'lock' | 'wheel' | 'dial' | 'crank' | 'bucket' | 'cavity' | 'deco';

export interface BenchDoc {
  title: string;
  front: string[];
  back: string[];
  /** Dragging it to the pack gives this. */
  gives?: ItemKind;
  /** A sketch of the level with the chain's marks. */
  map?: boolean;
  mark?: { level: number; x: number; y: number };
  /** Code scrawled on the back, remembered in the notes. */
  note?: { title: string; lines: string[] };
}

/** One thing on the bench: a slab that slides, a thing you can pick up, a dial to twist. */
export interface BObj {
  id: number;
  type: BObjType;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Home position and the travel of a slider. */
  hx: number;
  hy: number;
  tx: number;
  ty: number;
  mode: 'slide' | 'free' | 'fixed';
  /** Open fraction of a slider, 0 shut and 1 fully out. */
  t: number;
  z: number;
  item?: ItemKind;
  doc?: BenchDoc;
  /** Food: drag it to the pack strip to eat. */
  food?: number;
  /** Rides with this slider (a drawer's contents). */
  inside?: number;
  rx?: number;
  ry?: number;
  /** Pieces that hide it until they are slid or shoved aside. */
  under?: number[];
  /** A key lock: what opens it, and whether it has. */
  lockKey?: ItemKind;
  locked?: boolean;
  /** A slider held shut by this lock object. */
  heldBy?: number;
  /** Wheel digit, or dial angle. */
  v?: number;
  taken?: boolean;
  trapWire?: boolean;
  clipped?: boolean;
  /** Short shake after a refusal. */
  rattle?: number;
  /** For art: which variant to draw. */
  style?: number;
  /** Where a released slider settles. */
  tt?: number;
  opened?: boolean;
  hidden?: boolean;
  label?: string;
}

export type BenchKind =
  | 'desk' | 'crate' | 'shelf' | 'maptable' | 'kitchen' | 'pot' | 'bunk' | 'radio' | 'stove'
  | 'well' | 'strongbox' | 'footlocker' | 'panel';

export interface Bench {
  kind: BenchKind;
  prop: number;
  level: number;
  w: number;
  h: number;
  objs: BObj[];
  /** An open paper close-up: object id and which face is up. */
  read: { id: number; back: boolean } | null;
  /** Pointer: drag in progress. */
  drag: { id: number; ox: number; oy: number; sx: number; sy: number; moved: number; fromStrip?: boolean } | null;
  cut: { x: number; y: number } | null;
  cursor: { x: number; y: number };
  t: number;
  /** Strongbox or well: current code, depth, and so on. */
  code?: number[];
  depth?: number;
  crank?: number;
  heard?: string | null;
  /** The well holds a key at the bottom. */
  bucketKey?: boolean;
  hasKey?: boolean;
  danger?: number;
  /** A short unobtrusive line (never a banner). */
  trapIndex?: number;
  /** Seconds since the last noise of each kind. */
  quiet: Record<string, number>;
  opened: boolean;
}

export interface ListenPoint {
  id: string;
  x: number;
  y: number;
  fired: boolean;
}

export type DigKind = 'wall' | 'cavein' | 'buried';

/** Layout switch: the plain tunnels, or tunnels that link up in ways the plan does not allow. */
export type LayoutMode = 'normal' | 'twisted';

/** The two choices on the mission screen. In co-op the host's choices apply to the whole room. */
export interface GameOptions {
  layout: LayoutMode;
  enemies: boolean;
}

/** A turn of the plane by a multiple of a quarter turn, then a shift: how a portal maps one cell onto another. */
export interface Xform {
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
}

/** A dead-end wall that is really the mouth of another tunnel. Walking or looking into it continues there. */
export interface Portal {
  /** The wall cell that stands for the far corridor. */
  x: number;
  y: number;
  /** Maps this cell's space onto the open cell it shows. */
  t: Xform;
  /** Angle added to the heading on crossing. */
  turn: number;
}

/** A hole dug up through the ceiling to the surface. */
export interface Shaft {
  x: number;
  y: number;
  ladder: boolean;
}

export type MarkKind = 'sign' | 'dead' | 'fork' | 'trap' | 'water' | 'exit' | 'aid' | 'door';

/** A map held in the pack: what has been charted per level, and the marks pencilled over it. */
export interface MapSheet {
  id: number;
  /** One byte per cell per level, 1 where the sheet shows that ground. */
  cover: Uint8Array[];
  marks: { level: number; x: number; y: number; kind: MarkKind }[];
  /** A sheet you made fills in as you walk. A found one is as it was drawn. */
  live: boolean;
}

/** Something the shovel works on: loose clay in a wall, a cave-in, or a mound with a find under it. */
export interface Dig {
  id: number;
  kind: DigKind;
  /** Cell. */
  x: number;
  y: number;
  /** 0 untouched .. 1 through. */
  progress: number;
  done: boolean;
  /** What a buried mound gives up. */
  item?: ItemKind;
  /** Seconds since the last stroke landed, for the little shake. */
  hitT: number;
}

export type SignKind = 'exit' | 'objective' | 'trap' | 'water' | 'store' | 'aid';

/** A board nailed to the tunnel wall. Its marking cannot be read until a brush clears the clay. */
export interface Sign {
  id: number;
  kind: SignKind;
  /** Where the board hangs, in world units, a hand off the wall. */
  x: number;
  y: number;
  /** Direction the arrow points, in world radians; null for markings without one. */
  dir: number | null;
  /** 1 caked .. 0 clean. */
  dirt: number;
  read: boolean;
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
  doors: Door[];
  trapRooms: TrapRoom[];
  enemies: Enemy[];
  /** Door index per cell, -1 when none. */
  doorGrid: number[];
  level: number;
  items: PickupItem[];
  rooms: Room[];
  /** Alternative places the descent can land. */
  entries: { x: number; y: number }[];
  /** Clay that gives to a shovel, and mounds with something under them. */
  digs: Dig[];
  /** Painted markers on the tunnel walls, caked in dirt until brushed. */
  signs: Sign[];
  /** Hard clay or laterite: 1 where the shovel needs the clay wet. Per cell (walls) */
  hard: Uint8Array;
  /** Ceiling above the cell is hard laterite. */
  hardCeil: Uint8Array;
  /** Soaked: bit 1 for the wall or floor, bit 2 for the ceiling. */
  wet: Uint8Array;
  /** Cells wetted in the order it happened, for co-op. */
  wetLog: number[];
  /** Wall cells that sound hollow: a side passage or a chamber behind. */
  secrets: Uint8Array;
  /** Holes up to the surface. */
  shafts: Shaft[];
  /** Index into portals per cell, or -1. */
  portalAt: Int16Array;
  portals: Portal[];
}

export interface PlayerState {
  x: number;
  y: number;
  angle: number;
  health: number;
  ammo: number;
  flashlightOn: boolean;
  pistolCd: number;
  /** Seconds left on the reach-out animation after an E press. */
  reachT: number;
  /** Carried gear, by kind. */
  inv: Partial<Record<ItemKind, number>>;
  /** Seconds of torch left. */
  battery: number;
  melee: MeleeState | null;
  meleeCd: number;
  /** The knife is drawn (punches become stabs). */
  knifeOut: boolean;
  /** Seconds since the last pickup, for the reach animation tint. */
  pickT: number;
  crawling: boolean;
  /** Vertical look as a y-shear amount (radians-ish, small). */
  pitch: number;
  /** Floor height under the player, smoothed. */
  z: number;
  /** Advances with distance crawled; drives bob, sway and arm cycle. */
  crawlPhase: number;
  hasBar: boolean;
  /** 0 crawl, 1 crouch, 2 stand. */
  stance: 0 | 1 | 2;
  /** Smoothed eye height above the floor. */
  eye: number;
  /** Height above the floor during a hop, and its vertical speed. */
  jumpH: number;
  jumpV: number;
  poisonT: number;
  slowT: number;
  swarmT: number;
  floodT: number;
  /** Seconds since the player last made a loud move; used for stealth. */
  stillT: number;
  noiseT: number;
  /** The shovel is in hand (V swings it). */
  shovelOut: boolean;
  /** Signs the carried brush has cleaned; it snaps at three. */
  brushUses: number;
  /** What the player is working at with E held, and for how long. */
  work: { kind: 'dig' | 'brush' | 'revive' | 'ceil'; id: number; t: number } | null;
  /** Seconds since the brush snapped, for the hand animation. */
  brushBreakT: number;
  /** Moving slowly enough to feel the ground. */
  creeping: boolean;
  /** Seconds into a fall down a punji pit, or 0. */
  fallT: number;
  /** Hurt badly and down: teammates can revive. */
  downed: boolean;
  reviveT: number;
  /** Seconds spent downed, in co-op. */
  downedT: number;
  /** Extra light fitted: each bulb is one step, a lamp two. */
  lightLevel: number;
  /** Water carried, in pours. */
  water: number;
  /** Seconds into a climb up a ladder. */
  climbT: number;
  /** 1 climbing up, -1 coming back down, 0 on foot. */
  climbDir: 0 | 1 | -1;
  /** The shovel has a brace on it: it will not break and digs a little faster. */
  braced: boolean;
  /** Maps carried. */
  sheets: MapSheet[];
  /** Cells seen so far, per level, one byte each. */
  seen: Uint8Array[];
  /** Seconds into a pour. */
  pourT: number;
  /** Seconds the last tap on a wall rang. */
  tapT: number;
}

/** Another crawler in a co-op run: where they are and what their torch is doing. */
export interface Peer {
  id: string;
  name: string;
  x: number;
  y: number;
  angle: number;
  level: number;
  stance: number;
  flashlightOn: boolean;
  moving: boolean;
  hp: number;
  downed: boolean;
  /** Seconds standing still, for the same stealth rules as the local player. */
  stillT: number;
  /** Where the last snapshot said they were; x and y ease toward it. */
  tx: number;
  ty: number;
  tangle: number;
  /** Seconds of revive work done on them, 0..1. */
  revive: number;
  /** Seconds since we last heard from them. */
  age: number;
}

export interface SimState {
  /** Other players in a co-op run. */
  peers: Peer[];
  /** Set while a co-op run is on: which side of the room this client is. */
  coop: { role: 'host' | 'guest'; id: string } | null;
  mode: ScreenMode;
  map: TunnelMap;
  levels: TunnelMap[];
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
  /** 0..1 white flash from a blast, decays. */
  flash: number;
  /** 0..1 shake amount, decays. Renderer ignores it when reducedMotion. */
  shake: number;
  /** Seconds since last blast; drives the dust cloud. */
  blastT: number;
  /** 0..1 fade used when changing levels. */
  fade: number;
  deadT: number;
  deathCause: string;
  enemiesKilled: number;
  /** Debug/testing: recent noises (x,y,radius,age). */
  noises: { x: number; y: number; r: number; t: number }[];
  mission: MissionState | null;
  /** The mission drawn for the next run, kept so a briefing can show its map. */
  lastMission: MissionId | null;
  /** Seconds into the briefing, descent, or debrief screen. */
  sceneT: number;
  runSeed: number;
  invOpen: boolean;
  /** A close-up of a paper or map is open. */
  /** The top-down view of a prop, with the world still running. */
  bench: Bench | null;
  chains: Chain[];
  notes: { title: string; lines: string[] }[];
  /** Size of the screen buffer, set by the host so the bench fits. */
  view: { w: number; h: number };
  reading: { title: string; lines: string[]; map: boolean } | null;
  /** The controls card is up. */
  card: boolean;
  /** Paused (P, or the mouse was released). */
  paused: boolean;
  /** What was last picked up (for the toast) and the room you are in (for the caption). */
  pickKind: ItemKind | null;
  roomId: string;
  roomT: number;
  invSel: number;
  options: GameOptions;
  /** The general's drill: its screen state, and whether this visit has already answered the prompt. */
  tut: TutState | null;
  tutAnswer: 'yes' | 'no' | null;
  /** Pack page: 0 gear, 1 crafting. */
  packTab: 0 | 1;
  craftSel: number;
  /** A map is held up to read and mark. */
  mapOpen: boolean;
  /** The field manual is held open, and which spread. */
  bookOpen: boolean;
  bookPage: number;
  mapSel: number;
  mapLevel: number;
  markSel: number;
  /** A pour asked for from the pack, done once it closes. */
  pourQ: boolean;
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
  /** E is held down (digging, brushing, reviving). */
  interactHeld?: boolean;
  /** V: strike (punch, or the knife if you carry one; a takedown from behind). */
  meleePressed?: boolean;
  /** G: shove. */
  shovePressed?: boolean;
  /** Tab or I: open or close the pack. */
  inventoryPressed?: boolean;
  /** Pack open: step the selection (-1 / +1, accumulated). */
  menuNav?: number;
  /** Pour water from the canteen or bucket (T). */
  pourPressed?: boolean;
  /** Hold the map up, or put it away (N). */
  mapPressed?: boolean;
  /** Open or close the field manual (B). */
  bookPressed?: boolean;
  /** Pack open: switch page (-1 / +1). */
  menuTab?: number;
  /** Pack open: select and use this slot (touch). */
  menuPick?: number;
  jumpPressed?: boolean;
  stanceDownPressed?: boolean;
  stanceUpPressed?: boolean;
  startPressed: boolean;
  mutePressed: boolean;
  /** Any key, click or tap: skips cutscenes. */
  skipPressed?: boolean;
  /** H or F1: open or close the controls card. */
  controlsPressed?: boolean;
  /** P: pause or resume. */
  pausePressed?: boolean;
  /** The mouse was released from the game: pause (never resumes). */
  pauseSet?: boolean;
  /** A click or tap on the game view (resumes from pause, closes the card). */
  clickPressed?: boolean;
  /** Esc, or a right click: back out. */
  cancelPressed?: boolean;
  /** The pointer in bench units while the top-down view is open. */
  pointer?: { x: number; y: number; down: boolean; pressed: boolean; released: boolean };
}

export interface SaveData {
  v: number;
  muted: boolean;
  completedOnce: boolean;
  bestDisarmed: number;
  listenCuesHeard: number;
  runs: number;
  lastMission?: string | null;
  missionsCompleted?: string[];
  /** Preserve unknown future keys. */
  [key: string]: unknown;
}
