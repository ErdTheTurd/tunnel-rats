import { FOV } from '../game/constants';
import { ceilAt, floorAt } from '../game/map';
import { castRay, type RayHit, WIRE_KINDS } from '../game/sim';
import { missionDef, objectiveHud, objectPrompt, visibleObjects } from '../game/missions';
import { MISSION_ART, MISSION_WIDTH } from './missionSprites';
import type { Enemy, SimState, Trap, TunnelMap, Xform } from '../game/types';
import { EYE_COLOR, enemyBitmap } from './enemies';
import { PEER_SCARF, peerBitmap } from './peerSprites';
import { BRUSH_FRAMES, crawlFrame, DIG_FRAMES, HAND_W, type HandFrame, HANDS, meleeBeat, SHOVEL_CARRY } from './hands';
import { brushPips, signReadout, workProgress, workPrompt, workTarget, BRUSH_USES } from '../game/tools';
import { brushBitmap, drawPit, signBitmap, SIGN_WIDTH, TOOL_ART } from './toolSprites';
import { furniturePrompt } from '../game/furniture';
import { gasLevel } from '../game/traproom';
import { FURNITURE_ART, FURNITURE_STATES } from './furnitureArt';
import { ITEM_ART, ITEM_WORLD_W, PROP_ART } from './itemSprites';
import { LADDER_STANDING } from './gearSprites';
import { RECIPES, blocked } from '../game/craft';
import { terrainPrompt } from '../game/terrain';
import { drawBookSheet } from './bookView';
import { drawMapSheet } from './mapView';
import { BATTERY_MAX, BATTERY_START, ITEM_DEFS, count as itemCount, packList, waterCap, pickupTarget } from '../game/items';
import { meleeHint } from '../game/melee';
import { CLIMB_UP, CRAFT_PICK, PACK_CLOSE, PACK_TAB0, PACK_TAB1, PACK_USE, doorPrompt } from '../game/sim';
import { benchOrigin, drawBench } from './benchView';
import { drawReading } from './reading';
import { drawControlsCard, drawControlsHint, drawPause } from './controlsCard';
import { DISPLAY_H, drawDisplay } from './display';
import { CHAR_W, drawText, drawTextCentered, textWidth, wrapText } from './font';
import { drawTitle, fitTitle, titleHeight } from './hudType';
import { PAL } from './palette';
import { Briefing } from './briefing';
import { Descent } from './descent';
import { drawTitleScene } from './title';
import {
  type Bitmap,
  AMMO,
  BAR,
  CANTEEN,
  CRATE,
  MAT,
  MEDKIT,
  ROOTS,
} from './sprites';
import { TRAP_ART } from './trapSprites';
import { makeTextureSet, TEX_W, type TextureSet } from './textures';

export interface RenderUi {
  /** Pointer lock is held. */
  locked: boolean;
  /** Fallback hover-look is active (no pointer lock available). */
  hover?: boolean;
  touch: boolean;
  muted: boolean;
}

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
const BAYER_T = BAYER4.map((r) => r.map((v) => (v + 0.5) / 16));
const LEVELS = 18;
const MAX_DIST = 16;

interface SpriteDef {
  bm: Bitmap;
  wWorld: number;
  hang: boolean;
  lift: number;
  /** Light sources: their bright parts glow whatever the torch is doing. */
  emit?: boolean;
}

const SPRITE_DEFS: Record<string, SpriteDef> = {
  crate: { bm: CRATE, wWorld: 0.58, hang: false, lift: 0 },
  canteen: { bm: CANTEEN, wWorld: 0.17, hang: false, lift: 0 },
  root: { bm: ROOTS, wWorld: 0.22, hang: true, lift: 0 },
  ammo: { bm: AMMO, wWorld: 0.2, hang: false, lift: 0 },
  bar: { bm: BAR, wWorld: 0.34, hang: false, lift: 0 },
  medkit: { bm: MEDKIT, wWorld: 0.2, hang: false, lift: 0 },
  mat: { bm: MAT, wWorld: 0.62, hang: false, lift: 0 },
  ...Object.fromEntries(Object.entries(FURNITURE_ART).map(([k, v]) => [k, { bm: v.bm, wWorld: v.wWorld, hang: v.hang, lift: 0, emit: v.emit }])),
  ...Object.fromEntries(Object.entries(PROP_ART).map(([k, v]) => [k, { bm: v.bm, wWorld: v.wWorld, hang: v.hang, lift: 0, emit: v.emit }])),
};

interface Billboard {
  x: number;
  y: number;
  bm: Bitmap;
  wWorld: number;
  hang: boolean;
  /** World units: lowers a hanging sprite, or raises a floor sprite. */
  dz?: number;
  enemy?: Enemy;
  peerId?: string;
  /** 1 = booby-trap device (glints, lifted contrast); 2 = a subtle tell that must read at the beam edge. */
  trap?: 1 | 2;
  /** Something you can pick up: catches the beam with a glint. */
  item?: number;
  emit?: boolean;
}

/** Everyone in the room gets the same colour on every screen: slots follow sorted ids. */
function peerSlots(state: SimState): Map<string, number> {
  const ids = state.peers.map((q) => q.id);
  if (state.coop) ids.push(state.coop.id);
  ids.sort();
  return new Map(ids.map((id, i) => [id, i]));
}

const MASKS = new WeakMap<Bitmap, Uint8Array>();

/** Per-pixel flags for trap art: 1 = bare metal or pale wire that glints, 2 = an edge facing the light. */
function litMask(bm: Bitmap): Uint8Array {
  let m = MASKS.get(bm);
  if (m) return m;
  m = new Uint8Array(bm.w * bm.h);
  const clear = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= bm.w || y >= bm.h) return true;
    const c = bm.px[y * bm.w + x];
    return !c || c[0] + c[1] + c[2] < 60;
  };
  for (let y = 0; y < bm.h; y++) {
    for (let x = 0; x < bm.w; x++) {
      const c = bm.px[y * bm.w + x];
      if (!c || c[0] + c[1] + c[2] < 60) continue;
      const lum = (c[0] + c[1] + c[2]) / 3;
      let f = 0;
      if (lum > 150 && Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) < 52) f |= 1;
      if (clear(x - 1, y) || clear(x, y - 1)) f |= 2;
      m[y * bm.w + x] = f;
    }
  }
  MASKS.set(bm, m);
  return m;
}

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  private buf: HTMLCanvasElement;
  private bctx: CanvasRenderingContext2D;
  private frame!: ImageData;
  private w = 320;
  private h = 200;
  private scale = 4;
  private devW = 0;
  private devH = 0;
  private zbuf = new Float32Array(0);
  private colCos = new Float32Array(0);
  private portalD = new Float32Array(0);
  private rx = 0;
  private ry = 0;
  private colDx = new Float32Array(0);
  private colDy = new Float32Array(0);
  private tex: TextureSet;
  private move = 0;
  private scratch = new Uint8ClampedArray(4);
  private punjiAt = new WeakMap<TunnelMap, Map<number, number>>();
  private briefing = new Briefing();
  private descent = new Descent();
  private nowMs = 0;
  private itemPrompt: { x: number; y: number; text: string } | null = null;
  private lastNow = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2d context unavailable');
    this.ctx = ctx;
    this.buf = document.createElement('canvas');
    const bctx = this.buf.getContext('2d', { alpha: false });
    if (!bctx) throw new Error('buffer 2d unavailable');
    this.bctx = bctx;
    this.tex = makeTextureSet();
    this.resize();
  }

  /** Current internal resolution (for tests / debugging). */
  get size(): { w: number; h: number; scale: number } {
    return { w: this.w, h: this.h, scale: this.scale };
  }

  /**
   * Backing store matches device pixels. The internal buffer is sized so one
   * game pixel is a whole number of device pixels and the buffer covers the
   * whole screen (a few edge pixels may crop) instead of letterboxing.
   */
  private resize(): void {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const devW = Math.max(1, Math.floor(window.innerWidth * dpr));
    const devH = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (devW === this.devW && devH === this.devH) return;
    this.devW = devW;
    this.devH = devH;
    this.canvas.width = devW;
    this.canvas.height = devH;
    const portrait = devH > devW * 1.1;
    const targetW = portrait ? 200 : 320;
    const scale = Math.max(1, Math.floor(devW / targetW));
    this.scale = scale;
    this.w = Math.ceil(devW / scale);
    this.h = Math.ceil(devH / scale);
    this.buf.width = this.w;
    this.buf.height = this.h;
    this.bctx.imageSmoothingEnabled = false;
    this.ctx.imageSmoothingEnabled = false;
    this.frame = this.bctx.createImageData(this.w, this.h);
    this.zbuf = new Float32Array(this.w);
    this.colCos = new Float32Array(this.w);
    this.portalD = new Float32Array(this.w);
    this.colDx = new Float32Array(this.w);
    this.colDy = new Float32Array(this.w);
  }

  render(state: SimState, now: number, ui: RenderUi): void {
    this.resize();
    const dt = Math.min(0.1, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    if (state.mode === 'title') {
      drawTitleScene(this.bctx, this.w, this.h, now, state.reducedMotion, ui.touch, this.tex.walls[0]!);
    } else if (state.mode === 'tutorial') {
      this.packRects = [];
      this.briefing.renderTutorial(this.bctx, this.w, this.h, state, this.packRects, ui.touch, state.reducedMotion);
    } else if (state.mode === 'briefing') {
      this.briefing.render(this.bctx, this.w, this.h, state, ui.touch, state.reducedMotion);
    } else if (state.mode === 'descent') {
      this.descent.render(this.bctx, this.w, this.h, state, state.reducedMotion);
    } else if (state.bench && state.mode === 'playing') {
      drawBench(this.bctx, this.w, this.h, state, now, ui.touch);
    } else {
      this.drawWorld(state, now, dt);
      this.drawHud(state, ui);
      if (state.mode === 'playing') this.drawPlayingExtras(state, ui);
      if (state.mode === 'dead') {
        this.drawGameOver(state, ui);
      }
      if (state.mode === 'escaped') this.drawOverlay('ESCAPED', 'PRESS ANY KEY');
      if (state.mode === 'complete') this.drawComplete(state, ui);
    }
    if (state.reading && state.mode === 'playing' && !state.card && !state.paused) drawReading(this.bctx, this.w, this.h, state, ui.touch);
    if (state.card) drawControlsCard(this.bctx, this.w, this.h, ui.touch);
    else if (state.paused && state.mode === 'playing') drawPause(this.bctx, this.w, this.h, ui.touch);
    this.blit();
  }

  private ensureTrapIndex(map: TunnelMap): void {
    if (this.punjiAt.has(map)) return;
    const m = new Map<number, number>();
    map.traps.forEach((t, i) => {
      if (t.kind === 'punji' || t.kind === 'collapse') m.set(Math.floor(t.y) * map.width + Math.floor(t.x), i);
      if (t.kind === 'flood') for (const c of t.region ?? []) m.set(c.y * map.width + c.x, i);
    });
    this.punjiAt.set(map, m);
  }

  private pix(r: number, g: number, b: number, k = 1): { data: Uint8ClampedArray; i: number; k: number } {
    const d = this.scratch;
    d[0] = r;
    d[1] = g;
    d[2] = b;
    return { data: d, i: 0, k };
  }

  /** Trapdoor lid or open hole drawn onto the floor or ceiling plane. */
  private doorDecal(cx: number, cy: number, wx: number, wy: number, open: number, lid: Uint8ClampedArray) {
    const u = wx - (cx + 0.5);
    const v = wy - (cy + 0.5);
    const au = Math.abs(u);
    const av = Math.abs(v);
    if (au > 0.42 || av > 0.42) return null;
    if (au > 0.37 || av > 0.37) return this.pix(46, 28, 17, 0.9);
    const lidW = 0.74 * (1 - open);
    const lx = u + 0.37;
    if (lx < lidW) {
      const tu = Math.min(TEX_W - 1, Math.floor((lx / 0.74) * TEX_W));
      const tv = Math.min(TEX_W - 1, Math.floor(((v + 0.37) / 0.74) * TEX_W));
      const i = (tv * TEX_W + tu) * 4;
      if (open > 0 && lx > lidW - 0.04) return this.pix(24, 14, 8, 0.8);
      return { data: lid, i, k: 1 };
    }
    // the hole: black, with the faint pale rungs of a ladder
    const rung = Math.abs(((v + 0.37) * 10) % 1 - 0.5) < 0.1 && au < 0.2;
    return rung ? this.pix(70, 48, 28, 0.5) : this.pix(8, 5, 4, 1);
  }

  private floorTrapPixel(trap: Trap, wx: number, wy: number) {
    if (trap.kind === 'punji') return this.punjiPixel(trap, wx, wy);
    if (trap.kind === 'collapse') return this.collapsePixel(trap, wx, wy);
    if (trap.kind === 'flood') return this.floodPixel(trap, wx, wy);
    return null;
  }

  /** Planks laid over a pit and skinned with dust: seams show only if you look. */
  private collapsePixel(trap: Trap, wx: number, wy: number) {
    const u = wx - trap.x;
    const v = wy - trap.y;
    if (Math.abs(u) > 0.47 || Math.abs(v) > 0.47) return null;
    const iu = Math.floor((u + 0.47) * 76);
    const iv = Math.floor((v + 0.47) * 76);
    if (trap.triggered) {
      const splinter = (iu * 5 + iv * 3) % 13 < 2 && Math.abs(u) > 0.3;
      return splinter ? this.pix(120, 86, 48) : this.pix(6, 4, 3, 1);
    }
    if (!trap.armed) return null;
    const seam = iv % 19 === 0;
    const crack = trap.noticed && ((iu * 7 + iv) % 41 < 1 || (iu + iv * 3) % 53 < 1);
    const dust = (iu * 11 + iv * 17) % 9 < 3;
    if (seam) return trap.noticed ? this.pix(36, 22, 12, 0.9) : dust ? this.pix(120, 82, 48, 0.9) : this.pix(84, 56, 34, 0.9);
    if (crack) return this.pix(30, 18, 10, 0.9);
    if (!trap.noticed) return dust ? this.pix(124, 86, 50, 0.85) : null;
    return dust ? this.pix(126, 94, 56, 0.9) : this.pix(96, 64, 36, 0.9);
  }

  /** A freshly dug patch that is slightly too neat. When it goes it is black water. */
  private floodPixel(trap: Trap, wx: number, wy: number) {
    const iu = Math.floor((wx - Math.floor(wx)) * 76);
    const iv = Math.floor((wy - Math.floor(wy)) * 76);
    if (trap.triggered) {
      const ripple = Math.sin(iu * 0.21 + iv * 0.33 + this.nowMs * 0.004) + Math.sin(iu * 0.09 - iv * 0.17 + this.nowMs * 0.0027);
      if (ripple > 1.55) return this.pix(150, 184, 190, 1.1);
      return ripple > 0.4 ? this.pix(34, 52, 60, 0.9) : this.pix(16, 26, 32, 0.9);
    }
    if (!trap.armed) return null;
    const spade = (iu + iv * 2) % 13 === 0;
    if (spade) return this.pix(62, 38, 22, 0.9);
    if (trap.noticed && (iu * 3 + iv * 7) % 29 < 2) return this.pix(60, 78, 82, 0.8);
    return (iu * 5 + iv) % 11 < 4 ? this.pix(110, 74, 44, 0.85) : null;
  }

  /** Three small litters of leaves that are a shade off from the clay around them: the only mark on a covered pit. */
  private leafTell(trap: Trap, iu: number, iv: number) {
    for (let c = 0; c < 3; c++) {
      const hx = Math.sin(trap.x * 12.9898 + trap.y * 78.233 + c * 37.719) * 43758.5453;
      const hy = Math.sin(trap.x * 39.346 + trap.y * 11.135 + c * 83.155) * 24634.6345;
      const cx = 16 + (hx - Math.floor(hx)) * 44;
      const cy = 16 + (hy - Math.floor(hy)) * 44;
      const r = 9 + c * 1.5;
      const dx = iu - cx;
      const dy = iv - cy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > r) continue;
      const n = Math.sin((iu >> 1) * 127.1 + (iv >> 1) * 311.7 + c * 74.7 + trap.x * 3.3 + trap.y * 5.1) * 43758.5453;
      const f = n - Math.floor(n);
      if (f > 0.46 * (1 - d / r) ** 0.6) continue;
      const g = Math.floor(f * 100) % 3;
      if (g === 0) return this.pix(104, 88, 46, 0.92);
      if (g === 1) return this.pix(116, 66, 40, 0.88);
      return this.pix(88, 84, 46, 0.9);
    }
    return null;
  }

  private punjiPixel(trap: Trap, wx: number, wy: number) {
    const u = wx - trap.x;
    const v = wy - trap.y;
    if (Math.abs(u) > 0.42 || Math.abs(v) > 0.42) return null;
    const iu = Math.floor((u + 0.42) * 76);
    const iv = Math.floor((v + 0.42) * 76);
    if (trap.armed) {
      if (!trap.noticed) return this.leafTell(trap, iu, iv);
      // brush and twigs laid over a hole
      const stick = (iu * 3 + iv * 5) % 17 < 2 || (iu * 7 - iv * 2 + 400) % 23 < 2;
      const leaf = (iu * 13 + iv * 29) % 7 === 0;
      return stick ? this.pix(52, 36, 20) : leaf ? this.pix(86, 82, 44) : this.pix(112, 78, 44, 0.8);
    }
    if (trap.triggered) {
      const tip = iu % 7 === 3 && iv % 7 === 3;
      const shaft = iu % 7 === 3 && iv % 7 === 4;
      if (tip) return this.pix(214, 204, 160, 1.3);
      if (shaft) return this.pix(110, 86, 52, 0.9);
      return this.pix(10, 6, 5, 1);
    }
    return null;
  }

  private drawSlab(
    state: SimState,
    col: number,
    s: RayHit,
    mid: number,
    eyeZ: number,
    focal: number,
    cosF: number,
    bright: (col: number, y: number, d: number) => number,
  ): void {
    const { map } = state;
    const door = map.doors[s.door]!;
    const perp = Math.max(0.04, s.dist * cosF);
    const hx = state.player.x + this.colDx[col]! * (s.dist - 0.03);
    const hy = state.player.y + this.colDy[col]! * (s.dist - 0.03);
    const topZ = ceilAt(map, hx, hy);
    const botZ = floorAt(map, hx, hy);
    const H = topZ - botZ;
    const yT = Math.max(0, Math.round(mid - (topZ - eyeZ) * (focal / perp)));
    const slabBot = botZ + door.open * H;
    const yB = Math.min(this.h, Math.round(mid + (eyeZ - slabBot) * (focal / perp)));
    const variant = map.wallTex[s.mapY * map.width + s.mapX] ?? 5;
    const t = this.tex.walls[variant]!;
    const texX = ((s.wallX * TEX_W) | 0) & (TEX_W - 1);
    const dim = s.side === 1 ? 0.88 : 1;
    const pix = this.frame.data;
    for (let y = yT; y < yB; y++) {
      const z = eyeZ - ((y - mid) * perp) / focal;
      const texY = Math.min(TEX_W - 1, Math.max(0, Math.floor(((topZ + door.open * H - z) / H) * TEX_W)));
      const ti = (texY * TEX_W + texX) * 4;
      const b = bright(col, y, s.dist) * dim * (y > yB - 3 ? 0.7 : 1);
      const q = Math.floor(b * LEVELS + BAYER_T[y & 3]![col & 3]!) / LEVELS;
      const oi = (y * this.w + col) * 4;
      pix[oi] = Math.min(255, t[ti]! * q * 1.08);
      pix[oi + 1] = Math.min(255, t[ti + 1]! * q * 0.97);
      pix[oi + 2] = Math.min(255, t[ti + 2]! * q * 0.84);
    }
  }

  /** The map point a ray reaches at distance wd, following it through any portals it has crossed. */
  private realPt(segs: { d0: number; t: Xform }[] | undefined, wd: number, px0: number, py0: number, dx: number, dy: number): void {
    const vx = px0 + dx * wd;
    const vy = py0 + dy * wd;
    if (segs) {
      for (let k = segs.length - 1; k >= 0; k--) {
        const sg = segs[k]!;
        if (wd >= sg.d0) {
          const t = sg.t;
          this.rx = t.a * vx + t.b * vy + t.tx;
          this.ry = t.c * vx + t.d * vy + t.ty;
          return;
        }
      }
    }
    this.rx = vx;
    this.ry = vy;
  }

  private blit(): void {
    const { ctx, canvas, buf, scale } = this;
    ctx.imageSmoothingEnabled = false;
    const dw = this.w * scale;
    const dh = this.h * scale;
    const ox = -Math.floor((dw - canvas.width) / 2);
    const oy = -Math.floor((dh - canvas.height) / 2);
    ctx.drawImage(buf, 0, 0, this.w, this.h, ox, oy, dw, dh);
  }

  private drawWorld(state: SimState, now: number, dt: number): void {
    const g = this.bctx;
    const { w, h } = this;
    const { player, map } = state;
    const pix = this.frame.data;
    const tex = this.tex;
    const lightOn = player.flashlightOn;
    const reduced = state.reducedMotion;
    this.nowMs = now;

    this.ensureTrapIndex(map);
    const tanHalf = Math.tan(FOV / 2);
    const focal = w / 2 / tanHalf;

    // Crawl: two bobs per full arm cycle, sway rolls the view a hair.
    this.move += ((player.crawling ? 1 : 0) - this.move) * Math.min(1, dt * 5);
    const amp = (reduced ? 0.3 : 1) * this.move;
    const phase = player.crawlPhase;
    const bobY = Math.sin(phase * 2) * 1.7 * amp + (reduced ? 0 : Math.sin(now * 0.0016) * 0.5);
    const swayA = Math.sin(phase) * 0.014 * amp;
    const shk = reduced ? 0 : state.shake;
    const shakeY = shk > 0 ? Math.sin(now * 0.09 + 1.3) * shk * 6 : 0;
    const shakeX = shk > 0 ? (Math.sin(now * 0.07) + Math.sin(now * 0.113)) * 0.5 * shk * 0.03 : 0;
    const climbK = player.climbT > 0 ? Math.min(1, player.climbT / CLIMB_UP) : 0;
    const climbE = climbK * climbK * (3 - 2 * climbK);
    const mid = Math.round(h / 2 + bobY + shakeY + (player.pitch + climbE * 0.75) * focal);
    let eyeZ = player.z + player.eye + player.jumpH;
    if (climbE > 0) eyeZ = Math.min(eyeZ + climbE * 1.1, ceilAt(map, player.x, player.y) - 0.07);
    const viewAngle = player.angle + swayA + shakeX;

    const px0 = player.x;
    const py0 = player.y;

    // Beam centre sits just below the horizon, nudged toward the hand holding the torch.
    const beamCx = w * 0.53 + swayA * focal * 0.6;
    const beamCy = mid + h * 0.06;
    const beamNorm = 1 / Math.max(w * 0.5, h * 0.3);
    const vNorm = 1.15 * beamNorm;

    const shafts = map.shafts;
    let exitX = -99;
    let exitY = -99;
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (map.cells[y * map.width + x] === 'exit') {
          exitX = x + 0.5;
          exitY = y + 0.5;
        }
      }
    }

    const lvl = player.lightLevel;
    const wide = 1 + lvl * 0.12;
    const reachK = 1 / (12 * (1 + lvl * 0.22));
    const attK = 0.2 / (1 + lvl * 0.3);
    const gain = 1.9 * (1 + lvl * 0.12);
    const bright = (col: number, y: number, d: number): number => {
      const ddx = (col + 0.5 - beamCx) * beamNorm;
      const ddy = (y + 0.5 - beamCy) * vNorm;
      const r2 = ddx * ddx + ddy * ddy;
      let cone = 0;
      if (lightOn) {
        cone = r2 < 0.05 * wide ? 1 : Math.max(0, 1 - (r2 - 0.05 * wide) / (0.55 * wide));
        cone = cone * cone * (3 - 2 * cone);
      }
      const att = 1 / (1 + d * d * attK);
      const far = Math.max(0, 1 - d * reachK);
      let b = cone * att * far * gain;
      b += (lightOn ? 0.045 : 0.07) / (1 + d * d * 1.6);
      return b;
    };

    // --- columns ---
    for (let col = 0; col < w; col++) {
      const camX = ((col + 0.5) / w) * 2 - 1;
      const off = Math.atan(camX * tanHalf);
      const ra = viewAngle + off;
      this.colCos[col] = Math.cos(off);
      this.colDx[col] = Math.cos(ra);
      this.colDy[col] = Math.sin(ra);
    }
    // castRay reads the player's angle only for its own shape; origin is player.x/y.
    for (let col = 0; col < w; col++) {
      const cosF = this.colCos[col]!;
      const dx = this.colDx[col]!;
      const dy = this.colDy[col]!;
      const ang = Math.atan2(dy, dx);
      let hit = castRay(state, ang, MAX_DIST);
      const segs = hit.segs;
      let slab: RayHit | null = null;
      if (!segs && hit.door >= 0 && map.doors[hit.door]!.open > 0.001) {
        slab = hit;
        hit = castRay(state, ang, MAX_DIST, hit.door);
      }
      const dist = hit.dist;
      let perp = dist * cosF;
      if (perp < 0.04) perp = 0.04;
      this.zbuf[col] = slab && map.doors[slab.door]!.open < 0.5 ? Math.max(0.04, slab.dist * cosF) : perp;
      this.portalD[col] = segs ? segs[0]!.d0 : 1e9;
      if (segs) this.zbuf[col] = Math.min(this.zbuf[col]!, Math.max(0.04, segs[0]!.d0 * cosF));

      this.realPt(segs, dist - 0.03, px0, py0, dx, dy);
      const hx = this.rx;
      const hy = this.ry;
      const topZ = ceilAt(map, hx, hy);
      const botZ = floorAt(map, hx, hy);
      const sc = focal / perp;
      const yTopF = mid - (topZ - eyeZ) * sc;
      const yBotF = mid + (eyeZ - botZ) * sc;
      const yT = Math.round(yTopF);
      const yB = Math.round(yBotF);

      const wallCell = hit.mapY * map.width + hit.mapX;
      const variant = map.wallTex[wallCell] ?? 0;
      const wallTex = tex.walls[variant]!;
      const wallWet = (map.wet[wallCell] ?? 0) & 1;
      const texX = ((hit.wallX * TEX_W) | 0) & (TEX_W - 1);
      const isDoorTex = variant >= 5 && variant <= 7;
      const wallH = topZ - botZ;
      const sideDim = hit.side === 1 ? 0.88 : 1;

      for (let y = 0; y < h; y++) {
        const oi = (y * w + col) * 4;
        let r: number;
        let gg: number;
        let bb: number;
        let b: number;
        let wx: number;
        let wy: number;
        let glintHit = false;
        let sky = false;
        if (y < yT) {
          // ceiling
          const rowOff = mid - y;
          if (rowOff <= 0.5) {
            pix[oi] = pix[oi + 1] = pix[oi + 2] = 0;
            pix[oi + 3] = 255;
            continue;
          }
          let dPerp = ((topZ + 0.05) - eyeZ) * focal / rowOff;
          let cz = topZ;
          for (let it = 0; it < 2; it++) {
            const wd = dPerp / cosF;
            this.realPt(segs, wd, px0, py0, dx, dy);
            cz = ceilAt(map, this.rx, this.ry);
            dPerp = (cz - eyeZ) * focal / rowOff;
          }
          const wd = dPerp / cosF;
          this.realPt(segs, wd, px0, py0, dx, dy);
          wx = this.rx;
          wy = this.ry;
          b = bright(col, y, wd) * 0.82;
          const ti = (((wy * TEX_W) & (TEX_W - 1)) * TEX_W + ((wx * TEX_W) & (TEX_W - 1))) * 4;
          let c = tex.ceiling;
          let tix = ti;
          const dgi = (wy | 0) * map.width + (wx | 0);
          const di = wx >= 0 && wy >= 0 && dgi < map.doorGrid.length ? map.doorGrid[dgi]! : -1;
          let dk = 1;
          if (di >= 0) {
            const dr = map.doors[di]!;
            if (dr.kind === 'ceiling' && dr.revealed) {
              const dc = this.doorDecal(dr.x, dr.y, wx, wy, dr.open, tex.lid);
              if (dc) {
                c = dc.data;
                tix = dc.i;
                dk = dc.k;
              }
            }
          }
          r = c[tix]!;
          gg = c[tix + 1]!;
          bb = c[tix + 2]!;
          b *= dk;
          // contact shadow where ceiling meets wall
          if (y > yT - 3) b *= 0.7;
          if (map.wet[dgi]! & 2) {
            r *= 0.55;
            gg *= 0.52;
            bb *= 0.5;
            if (tex.glint[ti >> 2] && b > 0.1) glintHit = reduced || Math.sin(now * 0.0031 + (ti >> 2) * 0.7) > -0.2;
          }
          for (let k = 0; k < shafts.length; k++) {
            const sh = shafts[k]!;
            const ddx = wx - sh.x - 0.5;
            const ddy = wy - sh.y - 0.5;
            const dd = ddx * ddx + ddy * ddy;
            if (dd < 0.17 && climbK > 0.04 && climbK < 0.85) {
              b = Math.min(1.1, b * 0.8 + 0.16 + climbK * 0.5);
            } else if (dd < 0.17) {
              const rim = dd > 0.12 ? 0.62 : 1;
              r = 236 * rim;
              gg = 240 * rim;
              bb = 214 * rim;
              b = 1.25;
              sky = true;
            }
          }
        } else if (y < yB) {
          // wall
          const z = eyeZ - ((y - mid) * perp) / focal;
          const texY = isDoorTex
            ? Math.min(TEX_W - 1, Math.max(0, Math.floor(((topZ - z) / wallH) * TEX_W)))
            : Math.floor((topZ - z) * TEX_W) & (TEX_W - 1);
          const ti = (texY * TEX_W + texX) * 4;
          r = wallTex[ti]!;
          gg = wallTex[ti + 1]!;
          bb = wallTex[ti + 2]!;
          wx = hx;
          wy = hy;
          b = bright(col, y, dist) * sideDim;
          if (wallWet) {
            r *= 0.55;
            gg *= 0.52;
            bb *= 0.5;
            const gi = texY * TEX_W + texX;
            if (tex.glint[gi] && b > 0.1) glintHit = reduced || Math.sin(now * 0.003 + gi * 0.77) > -0.2;
          }
          // rounded corners: tuck wall into shadow where it meets floor / ceiling
          const edge = Math.min(y - yT, yB - y);
          if (edge < 4) b *= 0.62 + edge * 0.095;
        } else {
          const rowOff = y - mid;
          if (rowOff <= 0.5) {
            pix[oi] = pix[oi + 1] = pix[oi + 2] = 0;
            pix[oi + 3] = 255;
            continue;
          }
          let dPerp = (eyeZ - botZ) * focal / rowOff;
          for (let it = 0; it < 2; it++) {
            const wd = dPerp / cosF;
            this.realPt(segs, wd, px0, py0, dx, dy);
            const fz = floorAt(map, this.rx, this.ry);
            dPerp = (eyeZ - fz) * focal / rowOff;
          }
          const wd = dPerp / cosF;
          this.realPt(segs, wd, px0, py0, dx, dy);
          wx = this.rx;
          wy = this.ry;
          b = bright(col, y, wd);
          const ti = ((((wy * TEX_W) | 0) & (TEX_W - 1)) * TEX_W + (((wx * TEX_W) | 0) & (TEX_W - 1))) * 4;
          let c = tex.floor;
          let tix = ti;
          let dk = 1;
          const dgi = (wy | 0) * map.width + (wx | 0);
          if (wx >= 0 && wy >= 0 && dgi < map.doorGrid.length) {
            const di = map.doorGrid[dgi]!;
            if (di >= 0) {
              const dr = map.doors[di]!;
              if (dr.kind === 'floor' && dr.revealed) {
                const dc = this.doorDecal(dr.x, dr.y, wx, wy, dr.open, tex.lid);
                if (dc) {
                  c = dc.data;
                  tix = dc.i;
                  dk = dc.k;
                }
              }
            }
            const ti2 = this.punjiAt.get(map)?.get(dgi);
            if (ti2 !== undefined) {
              const trap = map.traps[ti2]!;
              const pc = this.floorTrapPixel(trap, wx, wy);
              if (pc) {
                c = pc.data;
                tix = pc.i;
                dk = pc.k;
              }
            }
          }
          r = c[tix]!;
          gg = c[tix + 1]!;
          bb = c[tix + 2]!;
          b *= dk;
          if (y < yB + 3) b *= 0.72 + (y - yB) * 0.09;
          if (wx >= 0 && wy >= 0 && dgi < map.wet.length && map.wet[dgi]! & 1) {
            r *= 0.56;
            gg *= 0.53;
            bb *= 0.5;
            if (tex.glint[ti >> 2] && b > 0.1) glintHit = reduced || Math.sin(now * 0.0027 + (ti >> 2) * 0.9) > -0.2;
          }
        }
        const q = Math.floor(b * LEVELS + BAYER_T[y & 3]![col & 3]!) / LEVELS;
        let gl = 0;
        const gx = wx - exitX;
        const gy = wy - exitY;
        const gd = gx * gx + gy * gy;
        if (gd < 12) {
          gl = (1 - gd / 12) ** 2 * 0.55;
          gl = Math.floor(gl * LEVELS + BAYER_T[y & 3]![col & 3]!) / LEVELS;
        }
        let or = r * (q * 1.08 + gl * 0.9);
        let og = gg * (q * 0.97 + gl * 1.0);
        let ob = bb * (q * 0.84 + gl * 0.85);
        if (shafts.length && !sky) {
          let sd = 99;
          for (let k = 0; k < shafts.length; k++) {
            const sh = shafts[k]!;
            const ddx = wx - sh.x - 0.5;
            const ddy = wy - sh.y - 0.5;
            const dd = ddx * ddx + ddy * ddy;
            if (dd < sd) sd = dd;
          }
          if (sd < 6) {
            const dl = (1 - sd / 6) ** 2 * 0.5;
            const dq = Math.floor(dl * LEVELS + BAYER_T[y & 3]![col & 3]!) / LEVELS;
            or += dq * 150 * (0.4 + r / 400);
            og += dq * 160 * (0.4 + gg / 400);
            ob += dq * 150 * (0.4 + bb / 400);
          }
        }
        if (glintHit) {
          const gk = Math.min(1, 0.35 + b * 0.9);
          or = or * 0.45 + 214 * gk * 0.55;
          og = og * 0.45 + 214 * gk * 0.55;
          ob = ob * 0.45 + 190 * gk * 0.55;
        }
        pix[oi] = or > 255 ? 255 : or;
        pix[oi + 1] = og > 255 ? 255 : og;
        pix[oi + 2] = ob > 255 ? 255 : ob;
        pix[oi + 3] = 255;
      }
      if (slab) this.drawSlab(state, col, slab, mid, eyeZ, focal, cosF, bright);
    }

    // --- tripwires (anchored to stakes at both wall ends) ---
    for (const trap of map.traps) {
      if (!trap.armed || trap.prop !== undefined || !WIRE_KINDS.includes(trap.kind)) continue;
      for (let col = 0; col < w; col++) {
        const dx = this.colDx[col]!;
        const dy = this.colDy[col]!;
        let d: number;
        let s: number;
        if (trap.axis === 'x') {
          if (Math.abs(dy) < 1e-6) continue;
          d = (trap.y0 - py0) / dy;
          if (d <= 0) continue;
          s = (px0 + dx * d - trap.x0) / (trap.x1 - trap.x0);
        } else {
          if (Math.abs(dx) < 1e-6) continue;
          d = (trap.x0 - px0) / dx;
          if (d <= 0) continue;
          s = (py0 + dy * d - trap.y0) / (trap.y1 - trap.y0);
        }
        if (s < 0 || s > 1) continue;
        if (d > this.portalD[col]!) continue;
        const perp = d * this.colCos[col]!;
        if (perp > this.zbuf[col]! + 0.04 || perp < 0.08) continue;
        const wx = px0 + dx * d;
        const wy = py0 + dy * d;
        const fz = floorAt(map, wx, wy);
        const sag = 0.012 * 4 * s * (1 - s);
        const sc = focal / perp;
        const yWire = Math.round(mid + (eyeZ - (fz + 0.1 - sag)) * sc);
        const b = bright(col, yWire, d) * 1.5;
        // With the light off a wire is only a hint, a few pixels of grey close by.
        if (b < 0.06 && (d > 3.2 || (col & 1) === 0)) continue;
        const lv = Math.min(1, Math.max(b, 0.1));
        // A taut wire catches the beam in short bright runs that slide as you turn.
        const sparkle = b > 0.3 && (reduced || Math.sin(col * 0.42 + now * 0.0021 + trap.x * 7) > 0.15);
        const near = perp < 1.4;
        const put = (y: number, r: number, gn: number, bl: number, k: number) => {
          if (y < 0 || y >= h) return;
          const oi = (y * w + col) * 4;
          pix[oi] = r * k;
          pix[oi + 1] = gn * k;
          pix[oi + 2] = bl * k;
        };
        const stake = s < 0.05 || s > 0.95;
        if (stake) {
          // Stake driven into the floor against the wall: pointed top, tied off at wire height.
          const top = yWire - Math.max(2, Math.round(0.05 * sc));
          const bottom = Math.round(mid + (eyeZ - fz) * sc);
          for (let y = top; y <= bottom; y++) {
            const edge = y === top || y === bottom || s < 0.012 || s > 0.988;
            const tip = y - top < 2;
            put(y, tip ? 235 : edge ? 70 : 150, tip ? 210 : edge ? 44 : 100, tip ? 160 : edge ? 24 : 58, lv);
          }
        } else {
          if (sparkle) {
            put(yWire, 255, 252, 232, 1);
            put(yWire - 1, 255, 238, 190, lv * 0.55);
            if (near) put(yWire + 1, 200, 190, 150, lv * 0.7);
          } else {
            put(yWire, 238, 232, 205, lv);
            if (near) put(yWire + 1, 120, 112, 90, lv);
          }
        }
      }
    }

    // --- world sprites (billboards), far to near ---
    const fx = Math.cos(viewAngle);
    const fy = Math.sin(viewAngle);
    const boards: Billboard[] = [];
    map.props.forEach((pr, pi) => {
      const def = SPRITE_DEFS[pr.kind]!;
      let art: { bm: Bitmap; wWorld: number; emit?: boolean } = def;
      const st = pr.use ? FURNITURE_STATES[pr.kind] : undefined;
      if (st) {
        if (pr.use!.used && st.used) art = { ...st.used, emit: false };
        else if (!pr.use!.used && st.wired && map.traps.some((t) => t.prop === pi && t.armed)) art = st.wired;
      }
      boards.push({ x: pr.x, y: pr.y, bm: art.bm, wWorld: art.wWorld, hang: def.hang, emit: art.emit, dz: pr.kind === 'lantern' ? 0.34 : pr.kind === 'vent' ? 0 : undefined });
    });
    const target = state.mode === 'playing' && !state.invOpen ? pickupTarget(state) : null;
    this.itemPrompt = null;
    for (const it of map.items) {
      if (it.taken) continue;
      boards.push({ x: it.x, y: it.y, bm: ITEM_ART[it.kind], wWorld: ITEM_WORLD_W[it.kind], hang: false, item: it.id + 1, dz: 0.012 });
    }
    for (const sg of map.signs) {
      let oct = 0;
      if (sg.dir !== null) {
        let rel = sg.dir - viewAngle;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        oct = ((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8;
      }
      boards.push({ x: sg.x, y: sg.y, bm: signBitmap(sg.kind, sg.dirt, oct), wWorld: SIGN_WIDTH, hang: false, dz: 0.16 });
    }
    for (const sh of map.shafts) {
      if (sh.ladder) boards.push({ x: sh.x + 0.5, y: sh.y + 0.5, bm: LADDER_STANDING, wWorld: 0.3, hang: false, dz: 0 });
    }
    for (const dg of map.digs) {
      if (dg.kind === 'buried' && !dg.done) boards.push({ x: dg.x + 0.5, y: dg.y + 0.5, bm: TOOL_ART.mound, wWorld: 0.42, hang: false, dz: 0 });
    }
    for (const e of map.enemies) {
      if (e.state === 'hidden') {
        boards.push({ x: e.x + Math.cos(e.facing) * 0.28, y: e.y + Math.sin(e.facing) * 0.28, bm: TOOL_ART.lid, wWorld: 0.38, hang: false, dz: 0.02, trap: 2 });
        continue;
      }
      if (e.state === 'lunge' && e.stateT < 0.5) boards.push({ x: e.x + Math.cos(e.facing) * 0.4, y: e.y + Math.sin(e.facing) * 0.4, bm: TOOL_ART.lidOff, wWorld: 0.38, hang: false, dz: 0 });
      const ang = Math.atan2(py0 - e.y, px0 - e.x);
      let rel = ang - e.facing;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const ar = Math.abs(rel);
      const view = ar < Math.PI * 0.3 ? 'front' : ar > Math.PI * 0.7 ? 'back' : 'side';
      const stepN = e.moving ? ((Math.floor(e.walkPhase) & 1) + 1) as 1 | 2 : 0;
      const asleep = e.state === 'sleep';
      const dead = e.state === 'dead' || asleep;
      const attack = e.windup > 0;
      // The side sprite faces screen-right; flip when the enemy turns the other way.
      const flip = view === 'side' && rel > 0;
      const bm = enemyBitmap(e.variant, view, stepN, attack, dead, flip, asleep);
      boards.push({ x: e.x, y: e.y, bm, wWorld: dead ? 0.7 : 0.4, hang: false, enemy: e });
    }
    this.peerPx.clear();
    this.view = { focal, mid, eyeZ, px0, py0, fx, fy };
    const slotOf = peerSlots(state);
    for (const q of state.peers) {
      if (q.level !== map.level) continue;
      const ang = Math.atan2(py0 - q.y, px0 - q.x);
      let rel = ang - q.angle;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const ar = Math.abs(rel);
      const view = ar < Math.PI * 0.3 ? 'front' : ar > Math.PI * 0.7 ? 'back' : 'side';
      const stepN = q.moving ? ((Math.floor(now / 260) & 1) + 1) as 1 | 2 : 0;
      const bm = peerBitmap(slotOf.get(q.id) ?? 0, view, stepN, q.downed, view === 'side' && rel > 0);
      boards.push({ x: q.x, y: q.y, bm, wWorld: q.downed ? 0.8 : 0.42, hang: false, dz: q.stance === 0 ? 0 : -0.02, peerId: q.id });
    }
    const trapFrom = boards.length;
    this.trapBoards(state, boards);
    for (let i = trapFrom; i < boards.length; i++) boards[i]!.trap ??= 1;
    this.missionBoards(state, boards, now);
    const list = boards
      .map((p) => {
        const ddx = p.x - px0;
        const ddy = p.y - py0;
        return { p, depth: ddx * fx + ddy * fy, lat: -ddx * fy + ddy * fx };
      })
      .filter((sp) => sp.depth > 0.18 && sp.depth < MAX_DIST)
      .sort((a, b) => b.depth - a.depth);
    for (const sp of list) {
      const bm = sp.p.bm;
      const sc = focal / sp.depth;
      const screenW = sp.p.wWorld * sc;
      const screenH = ((sp.p.wWorld * bm.h) / bm.w) * sc;
      const sx = w / 2 + sp.lat * sc;
      let yTop: number;
      if (sp.p.hang) {
        yTop = mid - (ceilAt(map, sp.p.x, sp.p.y) - eyeZ - (sp.p.dz ?? 0)) * sc;
      } else {
        yTop = mid + (eyeZ - floorAt(map, sp.p.x, sp.p.y) - (sp.p.dz ?? 0)) * sc - screenH;
      }
      const x0 = Math.floor(sx - screenW / 2);
      const x1 = Math.ceil(sx + screenW / 2);
      const y0 = Math.floor(yTop);
      const y1 = Math.ceil(yTop + screenH);
      const dist = Math.hypot(sp.p.x - px0, sp.p.y - py0);
      const flash = sp.p.enemy ? sp.p.enemy.hitFlash > 0 : false;
      const kind = sp.p.trap ?? (sp.p.item ? 3 : 0);
      const mask = kind ? litMask(bm) : null;
      let beamOnItem = 0;
      for (let cx = Math.max(0, x0); cx < Math.min(w, x1); cx++) {
        if (sp.depth >= this.zbuf[cx]!) continue;
        const u = Math.min(bm.w - 1, Math.floor(((cx - x0) / (x1 - x0)) * bm.w));
        for (let cy = Math.max(0, y0); cy < Math.min(h, y1); cy++) {
          const v = Math.min(bm.h - 1, Math.floor(((cy - y0) / (y1 - y0)) * bm.h));
          const c = bm.px[v * bm.w + u];
          if (!c) continue;
          let bb = bright(cx, cy, dist) * 1.1;
          if (sp.p.emit) bb += 0.2 / (1 + dist * 0.35);
          let cr = c[0];
          let cg = c[1];
          let cb = c[2];
          let glint = false;
          if (kind === 3) {
            const m = mask![v * bm.w + u]!;
            bb = bb * 1.25 + 0.03;
            if (bb > 0.3) beamOnItem = Math.max(beamOnItem, bb);
            if (m & 2 && bb > 0.26) {
              bb = Math.min(1.1, bb + 0.14);
              cr *= 1.12;
              cg *= 1.08;
            }
            if (m & 3 && bb > 0.34) glint = reduced || Math.sin(now * 0.005 + cx * 0.9 + cy * 0.6 + sp.p.x * 5) > 0.35;
          } else if (kind) {
            // Trap parts stay faintly there with the light off, read with more contrast under it,
            // and catch the beam on their metal and their lit edges.
            const m = mask![v * bm.w + u]!;
            if (kind === 2) bb = bb * 1.5 + 0.035;
            else {
              bb = bb * 1.3 + 0.055;
              cr = Math.min(255, (cr - 46) * 1.2 + 50);
              cg = Math.min(255, (cg - 46) * 1.2 + 50);
              cb = Math.min(255, (cb - 46) * 1.2 + 50);
              if (m & 2 && bb > 0.28) {
                bb = Math.min(1.1, bb + 0.16);
                cr *= 1.14;
                cg *= 1.1;
                cb *= 1.04;
              }
              if (m & 1 && bb > 0.4) glint = reduced || Math.sin(now * 0.0034 + cx * 0.83 + cy * 0.47 + sp.p.x * 5) > 0.2;
            }
          }
          let q = Math.floor(bb * LEVELS + BAYER_T[cy & 3]![cx & 3]!) / LEVELS;
          if (sp.p.emit && cr + cg + cb > 450) {
            q = 0.96;
            cr = Math.min(255, cr * 1.05 + 16);
          }
          // Eyes catch the beam and glint even at the edge of it.
          if (c === EYE_COLOR && bb > 0.12) q = Math.max(q, 0.95);
          const oi = (cy * w + cx) * 4;
          if (glint) {
            const gq = Math.min(0.9, 0.45 + bb * 0.4);
            pix[oi] = 255 * gq;
            pix[oi + 1] = 244 * gq;
            pix[oi + 2] = 206 * gq;
            continue;
          }
          pix[oi] = Math.min(255, cr * q * 1.08 + (flash ? 90 : 0));
          pix[oi + 1] = Math.min(255, cg * q * 0.97 + (flash ? 70 : 0));
          pix[oi + 2] = Math.min(255, cb * q * 0.84 + (flash ? 50 : 0));
          if (sp.p.peerId) this.peerPx.set(sp.p.peerId, (this.peerPx.get(sp.p.peerId) ?? 0) + 1);
        }
      }
    }

    if (state.peers.length) this.drawPeerBeams(state, { pix, w, h, focal, mid, eyeZ, px0, py0, fx, fy, now });

    g.putImageData(this.frame, 0, 0);

    for (const sp of list) {
      if (!sp.p.item) continue;
      const bm = sp.p.bm;
      const sc = focal / sp.depth;
      const sx = w / 2 + sp.lat * sc;
      const screenH = ((sp.p.wWorld * bm.h) / bm.w) * sc;
      const yTop = mid + (eyeZ - floorAt(map, sp.p.x, sp.p.y) - (sp.p.dz ?? 0)) * sc - screenH;
      const cxp = Math.round(sx);
      const cyp = Math.round(yTop + screenH * 0.4);
      if (cxp < 0 || cxp >= w || sp.depth >= this.zbuf[cxp]!) continue;
      const lit = bright(cxp, cyp, Math.hypot(sp.p.x - px0, sp.p.y - py0));
      const isTarget = target && target.id === sp.p.item - 1;
      if (lit > 0.32 || isTarget) {
        const tw = reduced ? 1 : 0.5 + 0.5 * Math.sin(now * 0.009 + sp.p.x * 11 + sp.p.y * 3);
        const arm = Math.max(1, Math.min(4, Math.round(1 + tw * 2 + (isTarget ? 1 : 0) - sp.depth * 0.2)));
        g.fillStyle = `rgba(255,248,214,${(0.35 + 0.6 * tw).toFixed(2)})`;
        g.fillRect(cxp - arm, cyp, arm * 2 + 1, 1);
        g.fillRect(cxp, cyp - arm, 1, arm * 2 + 1);
        g.fillStyle = 'rgba(255,255,255,0.9)';
        g.fillRect(cxp, cyp, 1, 1);
      }
      if (isTarget) this.itemPrompt = { x: cxp, y: Math.round(yTop) - 4, text: `TAKE ${ITEM_DEFS[target.kind].noun}` };
    }

    if (lightOn) this.drawMotes(g, now, beamCx, beamCy, reduced);
    if (!state.mapOpen && !state.bookOpen && state.player.climbDir === 0) {
      this.drawHands(state, now, phase, lightOn);
      if (state.player.pourT > 0) this.drawPourHands(state, now);
    }
    if (state.player.climbDir !== 0 || state.player.climbT > 0) this.drawClimbFx(state);

    if (state.player.pistolCd > 0.74) {
      g.fillStyle = 'rgba(255,226,150,0.14)';
      g.fillRect(0, 0, w, h);
    }
    this.drawBlastFx(state, now);
  }

  private missionBoards(state: SimState, boards: Billboard[], now: number): void {
    const ms = state.mission;
    if (!ms) return;
    for (const o of visibleObjects(state)) {
      if (o.done) continue;
      let bm: Bitmap;
      if (o.kind === 'charge') bm = MISSION_ART.charge[Math.floor(now / 160) % 2 === 0 ? 0 : 1]!;
      else bm = MISSION_ART[o.kind]!;
      boards.push({ x: o.x, y: o.y, bm, wWorld: MISSION_WIDTH[o.kind] ?? 0.3, hang: false });
    }
    const pow = ms.pow;
    if (pow && pow.level === state.map.level) {
      const step = pow.moving ? ((Math.floor(pow.phase) & 1) + 1) : 0;
      boards.push({ x: pow.x, y: pow.y, bm: MISSION_ART.powStand[step]!, wWorld: 0.38, hang: false });
    }
  }

  /** Billboards for every trap that has a physical device. */
  private trapBoards(state: SimState, boards: Billboard[]): void {
    const { map } = state;
    for (const t of map.traps) {
      const ax = t.axis === 'x' ? [1, 0] : [0, 1];
      const at = (o: number) => ({ x: t.x + ax[0]! * o, y: t.y + ax[1]! * o });
      const fired = t.triggered ? t.firedT ?? 0 : -1;
      const floorH = floorAt(map, t.x, t.y);
      const room = ceilAt(map, t.x, t.y) - floorH;
      if (t.armed && t.prop === undefined) {
        const side = (Math.round(t.x * 3 + t.y * 7) & 1) === 0 ? 1 : -1;
        if (t.kind === 'mace' || t.kind === 'deadfall' || t.kind === 'viper') {
          boards.push({ ...at(side * 0.3), bm: TRAP_ART.cutVine, wWorld: 0.06, hang: true, dz: 0.32, trap: 2 });
        } else if (WIRE_KINDS.includes(t.kind)) {
          boards.push({ ...at(side * 0.42), bm: TRAP_ART.dirt, wWorld: 0.16, hang: false, trap: 2 });
        }
      }
      switch (t.kind) {
        case 'viper':
          if (t.armed || (fired >= 0 && fired < 0.8)) boards.push({ ...at(0), bm: TRAP_ART.viper, wWorld: 0.13, hang: true, dz: fired >= 0 ? -0.1 : 0 });
          break;
        case 'hornets':
          boards.push({ ...at(0), bm: TRAP_ART.hornets, wWorld: 0.3, hang: false });
          break;
        case 'nail':
          if (t.armed) boards.push({ ...at(0), bm: TRAP_ART.nail, wWorld: 0.13, hang: false });
          break;
        case 'mace': {
          if (!t.armed && !(fired >= 0 && fired < 3)) break;
          const off = fired < 0 ? 0.36 : 0.36 * Math.cos((Math.PI * fired) / 0.45) * Math.exp(-fired / 1.4);
          boards.push({ ...at(off), bm: TRAP_ART.mace, wWorld: 0.3, hang: true });
          break;
        }
        case 'whip':
          if (t.armed) boards.push({ ...at(-0.38), bm: TRAP_ART.whipArched, wWorld: 0.5, hang: false });
          else if (fired >= 0) boards.push({ ...at(fired < 0.6 ? 0 : -0.38), bm: TRAP_ART.whipSprung, wWorld: 0.5, hang: false, dz: fired < 0.6 ? 0.2 : 0.02 });
          break;
        case 'arrow':
          if (t.armed || fired >= 0) boards.push({ ...at(0.38), bm: t.armed ? TRAP_ART.arrowLoaded : TRAP_ART.arrowSpent, wWorld: 0.3, hang: false });
          break;
        case 'deadfall': {
          const h = 0.55 * (18 / 34);
          if (t.armed) boards.push({ ...at(0), bm: TRAP_ART.deadfall, wWorld: 0.55, hang: true });
          else if (fired >= 0) {
            const k = Math.min(1, fired / 0.65);
            const lying = fired >= 0.65;
            boards.push({ ...at(0), bm: TRAP_ART.deadfall, wWorld: 0.55, hang: !lying, dz: lying ? 0 : Math.max(0, room - h) * k * k });
          }
          break;
        }
        case 'canwire':
        case 'grenade':
          if (t.armed) boards.push({ ...at(-0.4), bm: TRAP_ART.can, wWorld: 0.1, hang: false });
          break;
        default:
          break;
      }
    }
  }

  /** Flash, drifting dust and the level-change fade. Reduced motion keeps a soft, non-strobing wash. */
  private drawBlastFx(state: SimState, now: number): void {
    const g = this.bctx;
    const { w, h } = this;
    const reduced = state.reducedMotion;
    if (state.flash > 0.02) {
      const a = (reduced ? 0.45 : 1) * Math.min(1, state.flash);
      g.fillStyle = `rgba(255,244,214,${(a * 0.92).toFixed(2)})`;
      g.fillRect(0, 0, w, h);
    }
    if (state.blastT < 5) {
      const life = 1 - state.blastT / 5;
      const n = 90;
      for (let i = 0; i < n; i++) {
        const r1 = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
        const r2 = ((Math.sin(i * 78.233) * 24634.6345) % 1 + 1) % 1;
        const r3 = ((Math.sin(i * 39.346) * 11731.1317) % 1 + 1) % 1;
        const drift = reduced ? 0 : state.blastT;
        const x = Math.floor(r1 * w + Math.sin(drift * (0.6 + r3) + i) * 8);
        const y = Math.floor(((r2 * h * 0.9 + drift * (4 + r3 * 12)) % h));
        const a = Math.max(0, life * (0.35 + r3 * 0.4)) * (state.blastT < 0.15 ? state.blastT / 0.15 : 1);
        g.fillStyle = `rgba(150,108,70,${a.toFixed(2)})`;
        g.fillRect(x, y, r3 > 0.7 ? 3 : 2, r3 > 0.7 ? 2 : 1);
      }
      g.fillStyle = `rgba(110,76,48,${(life * life * 0.32).toFixed(2)})`;
      g.fillRect(0, 0, w, h);
    }
    const pl = state.player;
    if (pl.poisonT > 0) {
      g.fillStyle = `rgba(40,90,30,${(0.12 + 0.08 * Math.sin(now * 0.004)).toFixed(2)})`;
      g.fillRect(0, 0, w, h);
    }
    const gas = gasLevel(state);
    if (gas > 0) {
      g.fillStyle = `rgba(150,160,40,${(0.1 + gas * 0.26 + (reduced ? 0 : 0.03 * Math.sin(now * 0.005))).toFixed(2)})`;
      g.fillRect(0, 0, w, h);
      g.fillStyle = `rgba(210,215,110,${(0.1 + gas * 0.2).toFixed(2)})`;
      const t = reduced ? 0 : Math.floor(now / 120);
      for (let i = 0; i < 30 + Math.floor(gas * 40); i++) {
        const sx = (i * 61 + t * 7 + ((i * i) % 13)) % w;
        const sy = (i * 37 + ((t + i) % 9) * 3) % h;
        g.fillRect(sx, sy, 2 + (i % 3), 1);
      }
    }
    if (pl.floodT > 0 && state.map.traps.some((t) => t.kind === 'flood' && t.triggered && t.region?.some((c) => c.x === Math.floor(pl.x) && c.y === Math.floor(pl.y)))) {
      g.fillStyle = 'rgba(20,50,64,0.38)';
      g.fillRect(0, Math.floor(h * 0.62), w, h);
      g.fillStyle = 'rgba(120,160,170,0.35)';
      for (let x = 0; x < w; x += 9) g.fillRect(x + ((Math.floor(now / 90) + x) % 5), Math.floor(h * 0.62) + ((x * 7) % 3), 5, 1);
    }
    if (pl.swarmT > 0) {
      const t = reduced ? 0 : now * 0.001;
      for (let i = 0; i < 26; i++) {
        const sx = Math.floor(w / 2 + Math.sin(t * (3 + (i % 5)) + i * 2.1) * w * 0.4);
        const sy = Math.floor(h / 2 + Math.cos(t * (2.4 + (i % 4)) + i * 1.3) * h * 0.38);
        g.fillStyle = '#e0b040';
        g.fillRect(sx, sy, 2, 1);
        g.fillStyle = '#1a1410';
        g.fillRect(sx + 2, sy, 1, 1);
        g.fillRect(sx, sy - 1, 1, 1);
      }
    }
    if (state.fade > 0.01) {
      g.fillStyle = `rgba(8,5,4,${Math.min(1, state.fade).toFixed(2)})`;
      g.fillRect(0, 0, w, h);
    }
    void now;
  }

  private drawMotes(
    g: CanvasRenderingContext2D,
    now: number,
    cx: number,
    cy: number,
    reduced: boolean,
  ): void {
    const { w, h } = this;
    const t = reduced ? 0 : now * 0.001;
    const spread = w * 0.42;
    for (let i = 0; i < 46; i++) {
      const a = Math.sin(i * 12.9898) * 43758.5453;
      const r1 = a - Math.floor(a);
      const b = Math.sin(i * 78.233) * 24634.6345;
      const r2 = b - Math.floor(b);
      const c = Math.sin(i * 39.346) * 11731.1317;
      const r3 = c - Math.floor(c);
      const x = Math.floor(cx + (r1 - 0.5) * 2 * spread + Math.sin(t * (0.25 + r3 * 0.3) + i) * 7);
      const yy = (r2 * h * 0.9 + t * (3 + r3 * 5)) % (h * 0.9);
      const y = Math.floor(cy - h * 0.34 + yy * 0.8);
      const dx = (x - cx) / spread;
      const dy = (y - cy) / (h * 0.4);
      const inBeam = 1 - (dx * dx * 0.8 + dy * dy);
      if (inBeam <= 0.1) continue;
      const tw = reduced ? 1 : 0.6 + 0.4 * Math.sin(t * 2.2 + i * 1.7);
      const alpha = Math.min(0.75, inBeam * 0.8 * tw);
      g.fillStyle = `rgba(255,226,160,${alpha.toFixed(2)})`;
      g.fillRect(x, y, i % 6 === 0 ? 2 : 1, 1);
    }
  }

  private drawBitmap(g: CanvasRenderingContext2D, bm: Bitmap, x0: number, y0: number, dim: number): void {
    for (let y = 0; y < bm.h; y++) {
      let x = 0;
      while (x < bm.w) {
        const c = bm.px[y * bm.w + x];
        if (!c) {
          x++;
          continue;
        }
        let x2 = x + 1;
        while (x2 < bm.w && bm.px[y * bm.w + x2] === c) x2++;
        g.fillStyle = `rgb(${(c[0] * dim) | 0},${(c[1] * dim) | 0},${(c[2] * dim) | 0})`;
        g.fillRect(x0 + x, y0 + y, x2 - x, 1);
        x = x2;
      }
    }
  }

  private drawClimbFx(state: SimState): void {
    const g = this.bctx;
    const { w, h } = this;
    const k = Math.max(0, Math.min(1, state.player.climbT / CLIMB_UP));
    const white = Math.max(0, (k - 0.72) / 0.28);
    if (white > 0) {
      g.fillStyle = `rgba(250,246,222,${(white * 0.85).toFixed(2)})`;
      g.fillRect(0, 0, w, h);
    }
    // the opening above grows as the climb goes on
    const rad = 10 + k * 78;
    const ccx = Math.floor(w / 2);
    const ccy = Math.floor(h * 0.12);
    for (const [scl, col] of [[1.5, '#6a5236'], [1.2, '#9a8458'], [0.95, '#d6c48c'], [0.7, '#fff6d4']] as const) {
      const rr = rad * scl;
      for (let y = Math.max(0, Math.floor(ccy - rr * 0.8)); y < Math.min(h, ccy + rr * 0.8); y += 1) {
        const dy = (y - ccy) / (rr * 0.8);
        const half = Math.floor(Math.sqrt(Math.max(0, 1 - dy * dy)) * rr);
        g.fillStyle = col;
        g.fillRect(ccx - half, y, half * 2, 1);
      }
    }
    // rails of the ladder slide past either side while climbing
    const off = Math.floor(k * 90) % 14;
    g.fillStyle = '#4a3016';
    g.fillRect(Math.floor(w * 0.3), 0, 3, h);
    g.fillRect(Math.floor(w * 0.7), 0, 3, h);
    g.fillStyle = '#6a4a26';
    for (let y = -14 + off; y < h; y += 14) g.fillRect(Math.floor(w * 0.3), y, Math.floor(w * 0.4) + 3, 3);
  }

  /** A canteen or bucket tipped over the aimed surface, with a thin stream of drops. */
  private drawPourHands(state: SimState, now: number): void {
    const g = this.bctx;
    const { h } = this;
    const p = state.player;
    const t = 1 - p.pourT / 1.1;
    const bucket = itemCount(p, 'bucket') > 0 && (p.water > 3 || !itemCount(p, 'canteen'));
    const bm = ITEM_ART[bucket ? 'bucket' : 'canteen'];
    const tip = Math.sin(Math.min(1, t * 3) * Math.PI * 0.5) * 1.0;
    const sc = 3;
    const ccx = 40;
    const ccy = h - 70;
    const cs = Math.cos(tip);
    const sn = Math.sin(tip);
    const place = (x: number, y: number): [number, number] => {
      const rx = (x - bm.w / 2) * sc;
      const ry = (y - bm.h / 2) * sc;
      return [Math.round(ccx + rx * cs - ry * sn), Math.round(ccy + rx * sn + ry * cs)];
    };
    for (let y = 0; y < bm.h; y++) {
      for (let x = 0; x < bm.w; x++) {
        const c = bm.px[y * bm.w + x];
        if (!c) continue;
        const [qx, qy] = place(x, y);
        g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
        g.fillRect(qx, qy, sc, sc);
      }
    }
    if (t > 0.3) {
      const [mx, my] = place(bm.w / 2, 1);
      for (let i = 0; i < 10; i++) {
        const ph = (now * 0.014 + i * 2.3) % 9;
        g.fillStyle = i % 2 ? '#8cb0c4' : '#cfe4ee';
        g.fillRect(mx + Math.round(ph * 3.2), my + Math.round(ph * ph * 0.45), 1, 3);
      }
    }
  }

  private drawHands(state: SimState, now: number, phase: number, lightOn: boolean): void {
    const g = this.bctx;
    const { w, h } = this;
    const { player } = state;
    const dim = lightOn ? 1 : 0.38;
    const reduced = state.reducedMotion;
    const moving = !reduced && this.move > 0.2;
    const breathe = reduced ? 0 : Math.sin(now * 0.0016) * 0.7;
    const bob = moving ? Math.sin(phase * 2) * 1.2 : 0;
    const stance = player.stance;

    // Right hand: the torch. Crawling, the arms take turns planting forward and dragging back.
    const melee = player.melee;
    const beat = melee ? meleeBeat(melee.kind, Math.min(0.999, melee.t / melee.dur)) : null;
    let torch: HandFrame;
    let tdy = breathe + (stance > 0 ? bob : 0);
    if (beat) {
      torch = HANDS.torch.stance[stance === 0 ? 1 : stance]!;
      tdy += beat.ry;
    } else if (player.reachT > 0) {
      torch = HANDS.torch.reach;
      tdy -= Math.sin((player.reachT / 0.45) * Math.PI) * 4;
    } else if (stance === 0) {
      torch = HANDS.torch.crawl[moving ? crawlFrame(phase, 0.5) : 0]!;
    } else {
      torch = HANDS.torch.stance[stance]!;
    }
    const showRight = beat?.right && (melee!.kind !== 'takedown' || player.knifeOut || beat.right);
    this.drawBitmap(g, showRight ? beat!.right! : torch.bm, w - HAND_W - 1 + (showRight ? beat!.rx : 0), h - 92 + Math.round(tdy), dim);

    // Left hand: the pistol. Fires with a raise-and-kick, lowers out of the way while the other hand reaches.
    const cd = player.pistolCd;
    let pistol: HandFrame;
    let pdy = breathe * 0.8 + (stance > 0 ? bob : 0);
    let tool: { bm: Bitmap; lx: number; ly: number } | null = null;
    if (!beat) {
      const wk = player.work;
      if (wk && wk.kind === 'brush') tool = BRUSH_FRAMES[Math.floor(wk.t / 0.28) % BRUSH_FRAMES.length]!;
      else if (wk && wk.kind === 'dig') tool = DIG_FRAMES[Math.floor(((wk.t % 0.9) / 0.9) * DIG_FRAMES.length) % DIG_FRAMES.length]!;
      else if (player.shovelOut && player.reachT <= 0) tool = { bm: SHOVEL_CARRY, lx: 0, ly: 0 };
    }
    if (beat?.left || tool || player.pourT > 0) {
      pistol = HANDS.pistol.lowered;
      pdy = 0;
    } else if (cd > 0.7) pistol = HANDS.pistol.kick;
    else if (cd > 0.5) pistol = HANDS.pistol.settle;
    else if (player.reachT > 0) pistol = HANDS.pistol.lowered;
    else if (stance === 0) pistol = HANDS.pistol.crawl[moving ? crawlFrame(phase, 0) : 0]!;
    else pistol = HANDS.pistol.stance[stance]!;
    if (cd > 0.5 && stance === 0) pdy += 3;
    const lx = 1;
    const ly = h - 92 + Math.round(pdy);
    if (beat?.left) this.drawBitmap(g, beat.left, lx + beat.lx, ly + beat.ly + (stance === 0 ? 4 : 0), dim);
    else if (tool) this.drawBitmap(g, tool.bm, lx + tool.lx, ly + tool.ly + Math.round(breathe) + (stance === 0 ? 4 : 0), dim);
    else this.drawBitmap(g, pistol.bm, lx, ly, dim);
    if (!beat && cd > 0.74 && pistol.muzzle) {
      const mx = lx + Math.round(pistol.muzzle.x);
      const my = ly + Math.round(pistol.muzzle.y);
      g.fillStyle = '#fff2c0';
      g.fillRect(mx - 1, my - 7, 3, 9);
      g.fillRect(mx - 5, my - 3, 11, 3);
      g.fillStyle = '#e8a840';
      g.fillRect(mx - 2, my - 11, 5, 4);
      g.fillRect(mx - 8, my - 2, 4, 1);
      g.fillRect(mx + 5, my - 2, 4, 1);
    }
  }

  private drawBitmapScaled(g: CanvasRenderingContext2D, bm: Bitmap, x0: number, y0: number, sc: number, dim = 1): void {
    for (let y = 0; y < bm.h; y++) {
      for (let x = 0; x < bm.w; x++) {
        const c = bm.px[y * bm.w + x];
        if (!c) continue;
        g.fillStyle = `rgb(${(c[0] * dim) | 0},${(c[1] * dim) | 0},${(c[2] * dim) | 0})`;
        g.fillRect(x0 + x * sc, y0 + y * sc, sc, sc);
      }
    }
  }

  private chip(g: CanvasRenderingContext2D, x: number, y: number, label: string): number {
    const cw = textWidth(label, 1) + 7;
    g.fillStyle = '#d8a850';
    g.fillRect(x, y, cw, 11);
    g.fillStyle = '#7a4a1c';
    g.fillRect(x, y + 10, cw, 1);
    drawText(g, label, x + 4, y + 2, '#1a0f08', 1);
    return cw;
  }

  private promptPlate(g: CanvasRenderingContext2D, cx: number, y: number, key: string, text: string): void {
    const kw = textWidth(key, 1) + 7;
    const tw = textWidth(text, 1);
    const pw = kw + tw + 16;
    const x = Math.max(2, Math.min(this.w - pw - 2, Math.round(cx - pw / 2)));
    this.panel(g, x, y, pw, 15);
    this.chip(g, x + 4, y + 2, key);
    drawText(g, text, x + kw + 10, y + 4, PAL.lantern, 1, PAL.textShadow);
  }

  /** Pixels of each teammate's sprite that reached the screen last frame, by id. */
  readonly peerPx = new Map<string, number>();
  private view = { focal: 1, mid: 0, eyeZ: 0, px0: 0, py0: 0, fx: 1, fy: 0 };

  /**
   * Marks for teammates who are hard to see: a small diamond and name that show through clay,
   * a faint lamp glow around them, and an edge arrow when they are behind or off to the side.
   */
  private drawPeerMarks(state: SimState): void {
    const g = this.bctx;
    const { w, h } = this;
    const { focal, mid, eyeZ, px0, py0, fx, fy } = this.view;
    const slots = peerSlots(state);
    for (const q of state.peers) {
      if (q.level !== state.map.level) continue;
      const dx = q.x - px0;
      const dy = q.y - py0;
      const dist = Math.hypot(dx, dy);
      if (dist > 16) continue;
      const depth = dx * fx + dy * fy;
      const lat = -dx * fy + dy * fx;
      const col = PEER_SCARF[(slots.get(q.id) ?? 0) % 4]![0];
      const seen = (this.peerPx.get(q.id) ?? 0) > 12;
      const a = seen ? 0.9 : Math.max(0.35, 0.8 - dist * 0.03);
      if (depth > 0.3) {
        const sc = focal / depth;
        const sx = Math.round(w / 2 + lat * sc);
        const sy = Math.round(mid + (eyeZ - floorAt(state.map, q.x, q.y) - 0.7) * sc);
        if (sx > 6 && sx < w - 6) {
          const y = Math.max(40, Math.min(h - 40, sy - 2));
          if (!seen && q.flashlightOn && !q.downed) this.glow(g, sx, Math.max(12, Math.min(h - 40, sy + 8)), Math.max(5, Math.min(22, 40 / (1 + dist * 0.35))));
          g.globalAlpha = a;
          g.fillStyle = col;
          if (seen) {
            const feet = Math.round(mid + (eyeZ - floorAt(state.map, q.x, q.y)) * sc);
            const tw0 = textWidth(q.name, 1);
            drawText(g, q.name, Math.max(2, Math.min(w - tw0 - 2, sx - Math.floor(tw0 / 2))), Math.min(h - 24, feet + 3), col, 1, PAL.textShadow);
            g.globalAlpha = 1;
            continue;
          }
          g.fillRect(sx - 1, y - 4, 3, 1);
          g.fillRect(sx - 2, y - 3, 5, 1);
          g.fillRect(sx - 1, y - 2, 3, 1);
          g.fillRect(sx, y - 1, 1, 1);
          const tw = textWidth(q.name, 1);
          drawText(g, q.name, Math.max(2, Math.min(w - tw - 2, sx - Math.floor(tw / 2))), y - 14, col, 1, PAL.textShadow);
          g.globalAlpha = 1;
          continue;
        }
      }
      const rel = Math.atan2(lat, depth);
      const left = rel < 0;
      const ex = left ? 6 : w - 7;
      const ey = Math.round(h * 0.45);
      g.globalAlpha = 0.75;
      g.fillStyle = col;
      for (let i = 0; i < 4; i++) g.fillRect(left ? ex + i : ex - i, ey - 3 + i, 1, 7 - i * 2);
      const tw = textWidth(q.name, 1);
      drawText(g, q.name, left ? ex + 7 : ex - 7 - tw, ey - 3, col, 1, PAL.textShadow);
      g.globalAlpha = 1;
    }
  }

  /** A dithered warm glow: reads as lamp light bleeding round a corner. */
  private glow(g: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
    g.fillStyle = '#d8a850';
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const k = 1 - Math.hypot(x, y) / r;
        if (k <= 0) continue;
        if (k * 0.62 > BAYER_T[(cy + y) & 3 & 3]![(cx + x) & 3]!) {
          g.globalAlpha = 0.3 + k * 0.4;
          g.fillRect(cx + x, cy + y, 1, 1);
        }
      }
    }
    g.globalAlpha = 1;
  }

  /** A teammate's torch: a stippled cone from the lamp to where it lands, and a bright spot there. */
  private drawPeerBeams(
    state: SimState,
    v: { pix: Uint8ClampedArray; w: number; h: number; focal: number; mid: number; eyeZ: number; px0: number; py0: number; fx: number; fy: number; now: number },
  ): void {
    const { map } = state;
    const { pix, w, h, focal, mid, eyeZ, px0, py0, fx, fy } = v;
    const project = (x: number, y: number, z: number): { sx: number; sy: number; d: number } | null => {
      const dx = x - px0;
      const dy = y - py0;
      const d = dx * fx + dy * fy;
      if (d < 0.2) return null;
      const lat = -dx * fy + dy * fx;
      return { sx: w / 2 + (lat * focal) / d, sy: mid + ((eyeZ - z) * focal) / d, d };
    };
    const blend = (cx: number, cy: number, a: number, d: number): void => {
      if (cx < 0 || cy < 0 || cx >= w || cy >= h || d >= this.zbuf[cx]! - 0.05) return;
      if (a * 6 <= BAYER_T[cy & 3]![cx & 3]!) return;
      const oi = (cy * w + cx) * 4;
      pix[oi] = Math.min(255, pix[oi]! + 46);
      pix[oi + 1] = Math.min(255, pix[oi + 1]! + 40);
      pix[oi + 2] = Math.min(255, pix[oi + 2]! + 22);
    };
    for (const q of state.peers) {
      if (q.level !== map.level || !q.flashlightOn || q.downed) continue;
      const fz = floorAt(map, q.x, q.y);
      const lampZ = fz + (q.stance === 0 ? 0.2 : q.stance === 1 ? 0.4 : 0.6);
      const ca = Math.cos(q.angle);
      const sa = Math.sin(q.angle);
      let dist = 7;
      for (let t = 0.2; t < 7; t += 0.1) {
        const cx = Math.floor(q.x + ca * t);
        const cy = Math.floor(q.y + sa * t);
        if (cx < 0 || cy < 0 || cx >= map.width || cy >= map.height || map.cells[cy * map.width + cx] === 'wall') {
          dist = t;
          break;
        }
      }
      const ex = q.x + ca * dist;
      const ey = q.y + sa * dist;
      const ez = floorAt(map, ex, ey) + 0.12;
      const spread = Math.min(dist, 5) * 0.3 + 0.1;
      const L = project(q.x + ca * 0.12, q.y + sa * 0.12, lampZ);
      const E = project(ex, ey, ez);
      const A = project(ex - sa * spread, ey + ca * spread, ez);
      const B = project(ex + sa * spread, ey - ca * spread, ez);
      if (L) {
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
          const cx = Math.round(L.sx) + dx - 1;
          const cy = Math.round(L.sy) + dy - 1;
          if (cx >= 0 && cy >= 0 && cx < w && cy < h && L.d < this.zbuf[cx]!) {
            const oi = (cy * w + cx) * 4;
            pix[oi] = 255;
            pix[oi + 1] = 242;
            pix[oi + 2] = 176;
          }
        }
      }
      if (!L || !A || !B) continue;
      const minX = Math.max(0, Math.floor(Math.min(L.sx, A.sx, B.sx)));
      const maxX = Math.min(w - 1, Math.ceil(Math.max(L.sx, A.sx, B.sx)));
      const minY = Math.max(0, Math.floor(Math.min(L.sy, A.sy, B.sy)));
      const maxY = Math.min(h - 1, Math.ceil(Math.max(L.sy, A.sy, B.sy)));
      const den = (A.sy - B.sy) * (L.sx - B.sx) + (B.sx - A.sx) * (L.sy - B.sy);
      if (Math.abs(den) < 1e-3) continue;
      for (let cy = minY; cy <= maxY; cy++) {
        for (let cx = minX; cx <= maxX; cx++) {
          const l1 = ((A.sy - B.sy) * (cx - B.sx) + (B.sx - A.sx) * (cy - B.sy)) / den;
          const l2 = ((B.sy - L.sy) * (cx - B.sx) + (L.sx - B.sx) * (cy - B.sy)) / den;
          const l3 = 1 - l1 - l2;
          if (l1 < 0 || l2 < 0 || l3 < 0) continue;
          const d = l1 * L.d + l2 * A.d + l3 * B.d;
          blend(cx, cy, 0.16 * l1 + 0.05 * (1 - l1), d);
        }
      }
      if (E) {
        const r = Math.max(2, Math.min(14, 0.26 * (focal / E.d)));
        for (let cy = Math.floor(E.sy - r * 0.6); cy <= Math.ceil(E.sy + r * 0.6); cy++) {
          for (let cx = Math.floor(E.sx - r); cx <= Math.ceil(E.sx + r); cx++) {
            const k = ((cx - E.sx) / r) ** 2 + ((cy - E.sy) / (r * 0.6)) ** 2;
            if (k <= 1) blend(cx, cy, 0.34 * (1 - k * 0.7), E.d - 0.04);
          }
        }
      }
    }
  }

  private drawPlayingExtras(state: SimState, ui: RenderUi): void {
    const g = this.bctx;
    const { w, h } = this;
    const { player } = state;
    const key = ui.touch ? 'USE' : 'E';
    if (player.downed) {
      g.fillStyle = 'rgba(40,6,4,0.45)';
      g.fillRect(0, 0, w, h);
      const left = Math.max(0, Math.ceil(45 - player.downedT));
      drawTextCentered(g, 'DOWN', w / 2, Math.round(h * 0.22), '#d0402c', 2, PAL.textShadow);
      drawTextCentered(g, `${left}`, w / 2, Math.round(h * 0.22) + 20, PAL.textDim, 1, PAL.textShadow);
    }
    if (state.peers.length) this.drawPeerMarks(state);
    if (state.peers.length) {
      const slots = peerSlots(state);
      state.peers.forEach((q, i) => {
        const y = 58 + i * 11;
        const col = PEER_SCARF[(slots.get(q.id) ?? 0) % 4]![0];
        g.fillStyle = col;
        const nx = w - 6 - textWidth(q.name, 1);
        g.fillRect(nx - 6, y + 1, 4, 6);
        drawText(g, q.name, nx, y, q.downed ? '#d0402c' : PAL.text, 1, PAL.textShadow);
      });
    }
    if (player.fallT > 0) {
      const t = player.fallT;
      if (t < 0.34) {
        g.fillStyle = `rgba(6,3,2,${(t / 0.34).toFixed(2)})`;
        g.fillRect(0, 0, w, h);
      } else {
        drawPit(g, w, h, Math.min(1, (t - 0.34) / 1.56), state.reducedMotion);
      }
    }
    if (!state.invOpen && !state.mapOpen && !state.bookOpen && player.fallT <= 0 && player.climbDir === 0) {
      this.drawWorkFx(state, ui);
      if (this.itemPrompt) {
        const p = this.itemPrompt;
        this.promptPlate(g, p.x, Math.max(20, Math.min(h - 60, p.y - 14)), key, p.text);
      }
      const mh = meleeHint(state);
      if (mh) this.promptPlate(g, w / 2, h - 58, ui.touch ? 'HIT' : 'V', mh);
      const dp = doorPrompt(state);
      if (dp) this.promptPlate(g, w / 2, h - (mh ? 76 : 58), key, dp);
      const tp = terrainPrompt(state);
      if (tp && !dp && !this.itemPrompt) this.promptPlate(g, w / 2, h - (mh ? 76 : 58), key, tp.text);
      const fp = tp ? null : furniturePrompt(state);
      if (fp && !dp && !this.itemPrompt) this.promptPlate(g, w / 2, h - (mh ? 76 : 58), key, fp);
      const wp = tp ? null : workPrompt(state);
      if (wp && !player.work && !dp && !fp && !this.itemPrompt) this.promptPlate(g, w / 2, h - (mh ? 76 : 58), ui.touch ? 'USE' : wp.key, wp.text);
      if (wp && !player.work && workTarget(state)?.kind === 'brush' && brushPips(state) > 0) this.drawPips(g, Math.round(w / 2 - 11), h - (mh ? 76 : 58) + 17, brushPips(state));
      const sr = signReadout(state);
      if (sr && !wp && !dp && !fp) this.signPlate(g, sr);
      if (player.pickT > 0 && state.pickKind) {
        const def = ITEM_DEFS[state.pickKind];
        const label = `TOOK ${def.name}`;
        const a = Math.min(1, player.pickT / 0.5);
        const tw = textWidth(label, 1);
        const pw = tw + 30;
        const x = Math.floor((w - pw) / 2);
        const y = Math.floor(h * 0.3);
        g.globalAlpha = a;
        this.panel(g, x, y, pw, 22);
        this.drawBitmapScaled(g, ITEM_ART[state.pickKind], x + 3, y + 3, 1);
        drawText(g, label, x + 24, y + 7, PAL.text, 1, PAL.textShadow);
        g.globalAlpha = 1;
      }
      if (state.roomT > 0 && state.roomId) {
        const [lv, id] = state.roomId.split(':');
        const room = state.levels[Number(lv)]?.rooms.find((r) => r.id === id);
        if (room) {
          const a = Math.min(1, state.roomT / 0.9, (3.4 - state.roomT) / 0.4);
          const y = Math.round(h * 0.2);
          g.globalAlpha = Math.max(0, a);
          drawDisplay(g, room.name, w / 2, y, { scale: 1, color: '#d8c8a0', shadow: PAL.textShadow, align: 'center' });
          g.globalAlpha = 1;
        }
      }
    }
    this.packRects = [];
    if (state.invOpen) this.drawPack(state, ui);
    else if (state.bookOpen) drawBookSheet(this.bctx, this.w, this.h, state, this.packRects, ui.touch);
    else if (state.mapOpen) drawMapSheet(this.bctx, this.w, this.h, state, this.nowMs, this.packRects, ui.touch);
    else if (!state.card && !state.paused && state.time < 60) {
      const a = Math.min(1, (60 - state.time) / 6);
      drawControlsHint(g, w, ui.muted ? 90 : 72, ui.touch, 0.8 * a);
    }
    void DISPLAY_H;
  }

  private drawPips(g: CanvasRenderingContext2D, x: number, y: number, left: number): void {
    for (let i = 0; i < BRUSH_USES; i++) {
      const on = i < left;
      g.fillStyle = '#1a0f08';
      g.fillRect(x + i * 8, y, 7, 9);
      g.fillStyle = on ? '#d8c490' : '#3a2a1c';
      g.fillRect(x + i * 8 + 1, y + 1, 5, 7);
      if (on) {
        g.fillStyle = '#f0e2b0';
        g.fillRect(x + i * 8 + 1, y + 1, 2, 7);
      }
    }
  }

  private signPlate(g: CanvasRenderingContext2D, sr: NonNullable<ReturnType<typeof signReadout>>): void {
    const { w } = this;
    let way = '';
    if (sr.rel !== null) {
      const a = Math.abs(sr.rel);
      way = a < 0.6 ? 'AHEAD' : a > 2.5 ? 'BEHIND' : sr.rel > 0 ? 'RIGHT' : 'LEFT';
    }
    const line2 = way ? `${sr.hint}. ${way}.` : `${sr.hint}.`;
    const pw = Math.max(textWidth(sr.mark, 1), textWidth(line2, 1)) + 14;
    const x = Math.round((w - pw) / 2);
    const y = Math.round(this.h * 0.3);
    this.panel(g, x, y, pw, 26);
    drawText(g, sr.mark, x + 7, y + 4, PAL.lantern, 1, PAL.textShadow);
    drawText(g, line2, x + 7, y + 15, PAL.text, 1, PAL.textShadow);
  }

  /** Dust off the brush and clay off the blade while a job runs, the progress bar, and a snapped brush in two halves. */
  private drawWorkFx(state: SimState, ui: RenderUi): void {
    const g = this.bctx;
    const { w, h } = this;
    const { player } = state;
    const reduced = state.reducedMotion;
    const wk = player.work;
    if (wk) {
      const stroke = wk.kind === 'brush' ? 0.28 : 0.9;
      const ph = (wk.t % stroke) / stroke;
      const n = wk.kind === 'brush' ? 14 : 18;
      const ox = w * (wk.kind === 'brush' ? 0.58 : 0.5);
      const oy = h * (wk.kind === 'brush' ? 0.5 : 0.62);
      for (let i = 0; i < n; i++) {
        const r1 = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
        const r2 = ((Math.sin(i * 78.233) * 24634.6345) % 1 + 1) % 1;
        const age = reduced ? 0.5 : (ph * 0.6 + r1 + wk.t * 0.9) % 1;
        const x = ox + (r2 - 0.5) * 44 + (r1 - 0.5) * age * 26;
        const y = oy - age * 18 + age * age * 26 * (wk.kind === 'dig' ? 1 : 0.4);
        g.fillStyle = `rgba(${wk.kind === 'brush' ? '170,140,100' : '120,78,44'},${(0.75 * (1 - age)).toFixed(2)})`;
        const sz = wk.kind === 'dig' && r1 > 0.6 ? 2 : 1;
        g.fillRect(Math.round(x), Math.round(y), sz, sz);
      }
      const bw = 56;
      const bx = Math.round((w - bw) / 2);
      const by = h - 50;
      g.fillStyle = '#1a0f08';
      g.fillRect(bx - 1, by - 1, bw + 2, 7);
      g.fillStyle = '#d8a850';
      g.fillRect(bx, by, Math.round(bw * workProgress(state)), 5);
      if (wk.kind === 'brush') this.drawPips(g, bx + bw + 6, by - 2, BRUSH_USES - player.brushUses);
    }
    if (player.brushBreakT > 0) {
      const t = 1.1 - player.brushBreakT;
      const ox = w * 0.16;
      const oy = h - 50;
      const a = Math.min(1, player.brushBreakT / 0.3);
      g.globalAlpha = a;
      this.drawBitmapScaled(g, TOOL_ART.brushHandle, Math.round(ox - 14 * t * 3), Math.round(oy - 50 * t + 120 * t * t), 2);
      this.drawBitmapScaled(g, TOOL_ART.brushHead, Math.round(ox + 22 * t * 3), Math.round(oy - 70 * t + 120 * t * t), 2);
      g.globalAlpha = 1;
      this.drawPips(g, Math.round(ox + 4), h - 30, 0);
    }
    void ui;
  }

  private packRects: { idx: number; x: number; y: number; w: number; h: number }[] = [];

  private drawPack(state: SimState, ui: RenderUi): void {
    const g = this.bctx;
    const { w, h } = this;
    const { player } = state;
    const sh = PAL.textShadow;
    const list = packList(player);
    g.fillStyle = 'rgba(6,3,2,0.66)';
    g.fillRect(0, 0, w, h);

    const COLS = 4;
    const S = 34;
    const gridW = COLS * S;
    const wide = w >= 280;
    const detailW = wide ? 112 : gridW;
    const pw = wide ? gridW + detailW + 24 : gridW + 16;
    const crafting = state.packTab === 1;
    const maxRows = h >= 200 ? 4 : 3;
    const allRows = Math.max(3, Math.ceil(list.length / COLS));
    const rows = Math.min(allRows, maxRows);
    const rowOff = Math.max(0, Math.min(allRows - rows, Math.floor(state.invSel / COLS) - rows + 1));
    const craftVis = wide ? Math.max(6, Math.min(11, Math.floor((h - 70) / 11))) : Math.max(4, Math.min(8, Math.floor((h - 150) / 11)));
    const gridH = crafting ? Math.min(RECIPES.length, craftVis) * 11 : rows * S;
    const ph = wide ? Math.max(gridH, 118) + 42 : gridH + (crafting ? 70 : 112) + 42;
    const px = Math.floor((w - pw) / 2);
    const py = Math.max(4, Math.floor((h - ph) / 2));
    this.panel(g, px, py, pw, ph);
    g.fillStyle = '#2a1812';
    g.fillRect(px + 1, py + 1, pw - 2, 17);
    drawDisplay(g, 'PACK', px + 7, py + 4, { scale: 1, color: PAL.lantern, shadow: sh, align: 'left' });
    if (wide) {
      const stat = `ROUNDS ${player.ammo}`;
      drawText(g, stat, px + pw - textWidth(stat, 1) - 24, py + 6, PAL.amber, 1, sh);
    }
    let tx = px + 50;
    for (const [i, label] of ['GEAR', 'CRAFT'].entries()) {
      const tw = textWidth(label, 1) + 10;
      const on = state.packTab === i;
      g.fillStyle = on ? '#6a3a1a' : '#3a2316';
      g.fillRect(tx, py + 4, tw, 12);
      if (on) {
        g.fillStyle = '#d8a850';
        g.fillRect(tx, py + 4, tw, 1);
      }
      drawText(g, label, tx + 5, py + 7, on ? '#fbe8c0' : PAL.textDim, 1, sh);
      this.packRects.push({ idx: i === 0 ? PACK_TAB0 : PACK_TAB1, x: tx, y: py + 2, w: tw, h: 16 });
      tx += tw + 3;
    }
    // close button
    const cx = px + pw - 17;
    g.fillStyle = '#4a2415';
    g.fillRect(cx, py + 3, 13, 12);
    drawText(g, 'X', cx + 4, py + 5, PAL.text, 1, sh);
    this.packRects.push({ idx: PACK_CLOSE, x: cx - 3, y: py, w: 19, h: 18 });

    const gx = px + 8;
    const gy = py + 24;
    if (crafting) {
      this.drawCraftPage(g, state, ui, { px, py, pw, ph, gx, gy, gridW, gridH, wide, detailW });
      return;
    }
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(gx, gy, gridW, gridH);
    for (let ri = 0; ri < rows * COLS; ri++) {
      const i = ri + rowOff * COLS;
      const sx = gx + (ri % COLS) * S;
      const sy = gy + Math.floor(ri / COLS) * S;
      const sel = i === state.invSel && list.length > 0;
      g.fillStyle = sel ? '#4a2c18' : '#241711';
      g.fillRect(sx + 1, sy + 1, S - 2, S - 2);
      g.fillStyle = sel ? '#e0a850' : '#3a2518';
      g.fillRect(sx + 1, sy + 1, S - 2, 1);
      g.fillRect(sx + 1, sy + S - 2, S - 2, 1);
      g.fillRect(sx + 1, sy + 1, 1, S - 2);
      g.fillRect(sx + S - 2, sy + 1, 1, S - 2);
      const it = list[i];
      if (it) {
        this.drawBitmapScaled(g, it.kind === 'brush' ? brushBitmap(player.brushUses) : ITEM_ART[it.kind], sx + 1, sy + 1, 2, 1);
        if (it.count > 1) {
          const t = String(it.count);
          g.fillStyle = 'rgba(10,6,4,0.8)';
          g.fillRect(sx + S - 4 - textWidth(t, 1), sy + S - 12, textWidth(t, 1) + 3, 10);
          drawText(g, t, sx + S - 2 - textWidth(t, 1), sy + S - 11, PAL.text, 1, sh);
        }
        this.packRects.push({ idx: i, x: sx, y: sy, w: S, h: S });
      }
    }

    // detail pane
    const dx = wide ? gx + gridW + 8 : gx;
    let dy = wide ? gy : gy + gridH + 8;
    const sel = list[state.invSel];
    if (!sel) {
      drawText(g, 'PACK EMPTY', dx, dy + 2, PAL.textDim, 1, sh);
    } else {
      const def = ITEM_DEFS[sel.kind];
      const lines = wrapText(def.name, Math.floor(detailW / CHAR_W));
      for (const l of lines) {
        drawText(g, l, dx, dy, PAL.lantern, 1, sh);
        dy += 10;
      }
      dy += 2;
      for (const l of wrapText(def.desc, Math.floor(detailW / CHAR_W))) {
        drawText(g, l, dx, dy, PAL.text, 1, sh);
        dy += 10;
      }
      if (sel.kind === 'brush') {
        dy += 3;
        this.drawPips(g, dx, dy, BRUSH_USES - player.brushUses);
        dy += 11;
      }
      if (sel.kind === 'battery' || sel.kind === 'matches') {
        dy += 3;
        const frac = Math.max(0, Math.min(1, player.battery / BATTERY_MAX));
        g.fillStyle = '#241711';
        g.fillRect(dx, dy, detailW - 4, 6);
        g.fillStyle = PAL.lantern;
        g.fillRect(dx + 1, dy + 1, Math.round((detailW - 6) * frac), 4);
        dy += 9;
        drawText(g, `TORCH ${Math.round(player.battery)}S`, dx, dy, PAL.textDim, 1, sh);
        dy += 10;
      }
      if (def.mission) {
        drawText(g, 'TAKE TO EXIT', dx, dy + 2, PAL.amber, 1, sh);
      }
      const by = Math.max(dy + 6, wide ? gy + Math.max(gridH, 118) - 18 : dy + 6);
      if (def.use) {
        const label = `${def.verb}`;
        const bw = textWidth(label, 1) + 24;
        g.fillStyle = '#6a3a1a';
        g.fillRect(dx, by, bw, 15);
        g.fillStyle = '#d8a850';
        g.fillRect(dx, by, bw, 1);
        g.fillRect(dx, by, 1, 15);
        drawText(g, label, dx + 12, by + 4, '#fbe8c0', 1, sh);
        this.packRects.push({ idx: PACK_USE, x: dx, y: by, w: bw, h: 15 });
      } else {
        drawText(g, 'ALWAYS ACTIVE', dx, by + 4, PAL.textDim, 1, sh);
      }
    }
    if (allRows > rows) {
      const bh = Math.round((rows / allRows) * gridH);
      g.fillStyle = '#6a4a2a';
      g.fillRect(gx + gridW + 1, gy + Math.round((rowOff / allRows) * gridH), 2, bh);
    }
    const fy = py + ph - 14;
    const foot = state.message && state.messageT > 0 ? state.message : ui.touch ? 'TAP ITEM, THEN USE' : 'ARROWS: MOVE  E: USE  Q: CRAFT  TAB: CLOSE';
    const fl = wrapText(foot, Math.floor((pw - 12) / CHAR_W))[0] ?? '';
    drawText(g, fl, px + 7, fy, state.message && state.messageT > 0 ? PAL.amber : PAL.textDim, 1, sh);
  }

  /** A screen point in the top-down view's own pixels (the view sits centred in the buffer). */
  benchPoint(clientX: number, clientY: number, state: SimState): { x: number; y: number } | null {
    const b = state.bench;
    if (!b) return null;
    const r = this.canvas.getBoundingClientRect();
    const o = benchOrigin(this.w, this.h, b);
    return { x: ((clientX - r.left) / r.width) * this.w - o.x, y: ((clientY - r.top) / r.height) * this.h - o.y };
  }

  private drawCraftPage(
    g: CanvasRenderingContext2D,
    state: SimState,
    ui: RenderUi,
    L: { px: number; py: number; pw: number; ph: number; gx: number; gy: number; gridW: number; gridH: number; wide: boolean; detailW: number },
  ): void {
    const sh = PAL.textShadow;
    const { gx, gy, gridW, gridH } = L;
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(gx, gy, gridW, gridH);
    const vis = Math.round(gridH / 11);
    const off = Math.max(0, Math.min(RECIPES.length - vis, state.craftSel - Math.floor(vis / 2)));
    for (let row = 0; row < vis; row++) {
      const i = off + row;
      const r = RECIPES[i]!;
      const sy = gy + row * 11;
      const sel = i === state.craftSel;
      const ok = !blocked(state, r);
      g.fillStyle = sel ? '#4a2c18' : i % 2 ? '#241711' : '#2a1b14';
      g.fillRect(gx, sy, gridW, 11);
      if (sel) {
        g.fillStyle = '#e0a850';
        g.fillRect(gx, sy, 2, 11);
      }
      g.fillStyle = ok ? PAL.olive : PAL.lat1;
      g.fillRect(gx + 5, sy + 3, 4, 5);
      drawText(g, r.name, gx + 13, sy + 2, ok ? PAL.lantern : PAL.textDim, 1, sh);
      this.packRects.push({ idx: CRAFT_PICK + i, x: gx, y: sy, w: gridW, h: 11 });
    }
    if (RECIPES.length > vis) {
      const tag = `${state.craftSel + 1}/${RECIPES.length}`;
      drawText(g, tag, L.wide ? L.px + 150 : L.px + L.pw - 24 - textWidth(tag, 1), L.py + 6, PAL.textDim, 1, sh);
    }
    const dx = L.wide ? gx + gridW + 8 : gx;
    let dy = L.wide ? gy : gy + gridH + 6;
    const r = RECIPES[state.craftSel]!;
    drawText(g, r.name, dx, dy, PAL.lantern, 1, sh);
    dy += 11;
    for (const l of wrapText(r.makes, Math.floor(L.detailW / CHAR_W))) {
      drawText(g, l, dx, dy, PAL.text, 1, sh);
      dy += 10;
    }
    dy += 3;
    for (const [k, n] of r.needs) {
      const have = itemCount(state.player, k);
      const label = `${have}/${n} ${ITEM_DEFS[k].name}`;
      drawText(g, label, dx, dy, have >= n ? PAL.olive : '#d86a4a', 1, sh);
      dy += 10;
    }
    const why = blocked(state, r);
    if (why) {
      dy += 2;
      drawText(g, why, dx, dy, PAL.amber, 1, sh);
    }
    const by = L.wide ? Math.max(dy + 14, gy + Math.max(gridH, 118) - 18) : dy + 14;
    const label = r.id === 'combine' ? 'COMBINE' : 'MAKE';
    const bw = textWidth(label, 1) + 24;
    g.fillStyle = why ? '#3a2a20' : '#6a3a1a';
    g.fillRect(dx, by, bw, 15);
    g.fillStyle = why ? '#5a4a3a' : '#d8a850';
    g.fillRect(dx, by, bw, 1);
    g.fillRect(dx, by, 1, 15);
    drawText(g, label, dx + 12, by + 4, why ? PAL.textDim : '#fbe8c0', 1, sh);
    this.packRects.push({ idx: PACK_USE, x: dx, y: by, w: bw, h: 15 });
    const fy = L.py + L.ph - 14;
    const foot = state.message && state.messageT > 0 ? state.message : ui.touch ? 'TAP RECIPE, THEN MAKE' : 'ARROWS: PICK  E: MAKE  Q: GEAR';
    const fl = wrapText(foot, Math.floor((L.pw - 12) / CHAR_W))[0] ?? '';
    drawText(g, fl, L.px + 7, fy, state.message && state.messageT > 0 ? PAL.amber : PAL.textDim, 1, sh);
  }

  /** Which pack slot (or the USE and close buttons) is under a screen point, or -1. */
  packHitTest(clientX: number, clientY: number, state: SimState): number {
    if (!state.invOpen && !state.mapOpen && !state.bookOpen && state.mode !== 'tutorial') return -1;
    const r = this.canvas.getBoundingClientRect();
    const x = ((clientX - r.left) / r.width) * this.w;
    const y = ((clientY - r.top) / r.height) * this.h;
    for (const b of this.packRects) if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return b.idx;
    return -1;
  }

  private panel(g: CanvasRenderingContext2D, x: number, y: number, pw: number, ph: number): void {
    g.fillStyle = PAL.panel;
    g.fillRect(x, y, pw, ph);
    g.fillStyle = PAL.panelEdge;
    g.fillRect(x, y, pw, 1);
    g.fillRect(x, y + ph - 1, pw, 1);
    g.fillRect(x, y, 1, ph);
    g.fillRect(x + pw - 1, y, 1, ph);
  }

  private drawHud(state: SimState, ui: RenderUi): void {
    const g = this.bctx;
    const { w, h } = this;
    const { player } = state;
    const sh = PAL.textShadow;

    // Left status plate: health pips + rounds
    const px = 4;
    const py = 4;
    const pw = 72;
    const ph = 35;
    this.panel(g, px, py, pw, ph);
    drawText(g, 'HEALTH', px + 5, py + 5, PAL.textDim, 1, sh);
    const pips = 10;
    const filled = Math.ceil(player.health * pips - 1e-6);
    for (let i = 0; i < pips; i++) {
      g.fillStyle = i < filled ? (player.health > 0.35 ? PAL.olive : PAL.blood) : PAL.lat1;
      g.fillRect(px + 5 + i * 6, py + 15, 5, 5);
    }
    drawText(g, 'AMMO', px + 5, py + 24, PAL.textDim, 1, sh);
    drawText(g, String(player.ammo), px + 5 + textWidth('AMMO', 1) + 6, py + 24, player.ammo > 0 ? PAL.amber : PAL.blood, 1, sh);

    // Right: light + sound state
    const lightTxt = player.flashlightOn ? 'LIGHT ON' : 'LIGHT OFF';
    const rw = textWidth(lightTxt, 1) + 12;
    this.panel(g, w - rw - 4, 4, rw, 15);
    drawText(g, lightTxt, w - rw + 2, 8, player.flashlightOn ? PAL.lantern : PAL.textDim, 1, sh);
    if (ui.muted) {
      const mw = textWidth('MUTED', 1) + 12;
      this.panel(g, w - mw - 4, 22, mw, 15);
      drawText(g, 'MUTED', w - mw + 2, 26, PAL.textDim, 1, sh);
    }

    {
      const frac = Math.max(0, Math.min(1, player.battery / BATTERY_START));
      const pipsN = 6;
      const lit = Math.ceil(frac * pipsN - 1e-6);
      const low = player.battery < 60;
      const bw = pipsN * 5 + 9;
      const by = ui.muted ? 40 : 22;
      this.panel(g, w - bw - 4, by, bw, 11);
      for (let i = 0; i < pipsN; i++) {
        g.fillStyle = i < lit ? (low ? (Math.floor(this.nowMs / 300) % 2 ? PAL.blood : PAL.amber) : PAL.lantern) : PAL.lat1;
        g.fillRect(w - bw + 1 + i * 5, by + 4, 4, 3);
      }
    }

    {
      const by2 = (ui.muted ? 40 : 22) + 13;
      const lvl = player.lightLevel;
      const bw2 = textWidth('BEAM', 1) + 4 * 6 + 12;
      this.panel(g, w - bw2 - 4, by2, bw2, 13);
      drawText(g, 'BEAM', w - bw2 + 2, by2 + 3, PAL.textDim, 1, sh);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i < lvl ? PAL.lantern : PAL.lat1;
        g.fillRect(w - 4 - 4 * 6 - 3 + i * 6, by2 + 10 - (i + 1) * 2 - 0, 4, (i + 1) * 2);
      }
      if (waterCap(player) > 0) {
        const wy2 = by2 + 15;
        const cap = waterCap(player);
        const ww2 = textWidth('WATER', 1) + cap * 4 + 12;
        this.panel(g, w - ww2 - 4, wy2, ww2, 13);
        drawText(g, 'WATER', w - ww2 + 2, wy2 + 3, PAL.textDim, 1, sh);
        for (let i = 0; i < cap; i++) {
          g.fillStyle = i < player.water ? '#8cb0c4' : PAL.lat1;
          g.fillRect(w - 4 - cap * 4 - 2 + i * 4, wy2 + 4, 3, 5);
        }
      }
    }

    const stanceName = ['CRAWL', 'CROUCH', 'STAND'][player.stance]!;
    const sw = textWidth(stanceName, 1) + 38;
    this.panel(g, 4, 42, sw, 15);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = i <= player.stance ? PAL.amber : PAL.lat1;
      g.fillRect(9 + i * 4, 52 - i * 2 - 1, 3, 2 + i * 2 + 1);
    }
    drawText(g, stanceName, 26, 46, PAL.text, 1, sh);
    const status: string[] = [];
    if (player.poisonT > 0) status.push('POISONED');
    if (gasLevel(state) > 0) status.push('GAS');
    if (player.swarmT > 0) status.push('STUNG');
    if (player.slowT > 0 && player.swarmT <= 0) status.push('SLOWED');
    if (player.jumpH > 0.02) status.push('JUMPING');
    const narrow = w < 300;
    const hudTop = 60 + (narrow && state.mission ? 30 : 0);
    status.forEach((label, i) => {
      const lw = textWidth(label, 1) + 12;
      this.panel(g, 4, hudTop + i * 18, lw, 15);
      drawText(g, label, 10, hudTop + 4 + i * 18, label === 'JUMPING' ? PAL.textDim : '#d86a4a', 1, sh);
    });

    // The objective: a small plate, top centre on wide screens, under the stance plate on narrow ones.
    if (state.mission && state.mode === 'playing') {
      const o = objectiveHud(state);
      const flash = state.mission.flash > 0 && Math.floor(this.nowMs / 120) % 2 === 0;
      const lines = [o.title, o.line, o.extra].filter((l) => l.length > 0);
      const maxChars = narrow ? Math.floor((w - 20) / CHAR_W) : Math.max(20, Math.floor((w - 170) / CHAR_W));
      const wrapped: string[] = [];
      for (const [i, l] of lines.entries()) {
        if (l.length <= maxChars || i === 0) wrapped.push(l);
        else wrapped.push(...wrapText(l, maxChars));
      }
      const ow = Math.max(...wrapped.map((l) => textWidth(l, 1))) + 12;
      const oh = wrapped.length * 10 + 5;
      const ox = narrow ? 4 : Math.max(82, Math.floor((w - ow) / 2));
      const oy = narrow ? 60 : 4;
      this.panel(g, ox, oy, ow, oh);
      if (flash) {
        g.fillStyle = PAL.blood;
        g.fillRect(ox, oy, ow, 1);
        g.fillRect(ox, oy + oh - 1, ow, 1);
      }
      wrapped.forEach((l, i) => {
        const fuse = l.startsWith('FUSE');
        const colour = i === 0 ? PAL.amber : fuse ? (state.mission!.fuse! < 8 ? '#e0583a' : PAL.lantern) : flash ? '#ffb090' : PAL.text;
        drawText(g, l, ox + 6, oy + 4 + i * 10, colour, 1, sh);
      });
    }
    if (state.mode === 'playing' && player.climbDir === 0) {
      const prompt = objectPrompt(state);
      if (prompt) {
        const label = `${ui.touch ? 'USE' : 'E'}  ${prompt}`;
        const pw = textWidth(label, 1) + 12;
        this.panel(g, Math.floor((w - pw) / 2), h - 40, pw, 15);
        drawTextCentered(g, label, w / 2, h - 36, PAL.lantern, 1, sh);
      }
    }

    // Mouse hint
    if (!ui.touch && state.mode === 'playing' && !state.paused && !state.card && !state.mapOpen && !state.bookOpen) {
      if (!ui.locked && !ui.hover) {
        drawTextCentered(g, 'CLICK TO LOOK', w / 2, h - 12, PAL.amber, 1, sh);
      }
    }
  }

  private drawGameOver(state: SimState, ui: RenderUi): void {
    const g = this.bctx;
    const { w, h } = this;
    // Let the blast and dust play out over the world first, then close in.
    const t = Math.max(0, state.deadT - 0.8);
    if (t <= 0) return;
    const a = Math.min(0.9, t * 0.9);
    g.fillStyle = `rgba(14,4,3,${a.toFixed(2)})`;
    g.fillRect(0, 0, w, h);
    if (a < 0.35) return;
    const scale = w >= 300 ? 2 : 1;
    const ty = Math.floor(h * 0.32);
    const ts = fitTitle(w, 'GAME OVER', scale);
    const th = titleHeight(ts) + 4;
    drawTitle(g, 'GAME OVER', w / 2, ty, '#c85a3a', ts, '#5a2418');
    drawTextCentered(g, state.deathCause, w / 2, ty + th + 12, PAL.text, 1, PAL.textShadow);
    const tally = `TRAPS DISARMED ${state.trapsDisarmed}   ENEMY KIA ${state.enemiesKilled}`;
    drawTextCentered(g, tally, w / 2, ty + th + 28, PAL.textDim, 1, PAL.textShadow);
    if (state.deadT > 2.0) {
      const label = ui.touch ? 'TAP: TITLE' : 'PRESS E: TITLE';
      const bw = textWidth(label, 1) + 16;
      this.panel(g, Math.floor((w - bw) / 2), ty + th + 50, bw, 17);
      drawTextCentered(g, label, w / 2, ty + th + 55, PAL.lantern, 1, PAL.textShadow);
    }
  }

  private drawComplete(state: SimState, ui: RenderUi): void {
    const g = this.bctx;
    const { w, h } = this;
    const ms = state.mission;
    const t = state.sceneT;
    const a = Math.min(0.88, t * 0.9);
    g.fillStyle = `rgba(10,8,5,${a.toFixed(2)})`;
    g.fillRect(0, 0, w, h);
    if (a < 0.3 || !ms) return;
    const def = missionDef(ms.id);
    const sc = w >= 300 ? 2 : 1;
    const sh = PAL.textShadow;
    const maxChars = Math.max(18, Math.floor((w - 28) / CHAR_W));
    const debrief = wrapText(def.debrief, maxChars);
    const ty = Math.max(14, Math.floor(h * 0.18));
    const ts = fitTitle(w, 'MISSION COMPLETE', sc);
    const th = titleHeight(ts) + 4;
    drawTitle(g, 'MISSION COMPLETE', w / 2, ty, PAL.lantern, ts);
    drawTextCentered(g, def.name, w / 2, ty + th + 8, PAL.amber, 1, sh, 1);
    // a ruled strip: the debrief, then the numbers
    const bw = Math.min(w - 16, maxChars * CHAR_W + 16);
    const bx = Math.floor((w - bw) / 2);
    const by = ty + th + 26;
    const bh = debrief.length * 10 + 8;
    this.panel(g, bx, by, bw, bh);
    debrief.forEach((l, i) => drawText(g, l, bx + 8, by + 5 + i * 10, PAL.text, 1, sh));
    const secs = Math.floor(ms.clock);
    const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    const rows: [string, string][] = [
      ['TIME', time],
      ['ENEMY KIA', String(state.enemiesKilled)],
      ['TRAPS DISARMED', String(state.trapsDisarmed)],
    ];
    rows.forEach(([k, v], i) => {
      const y = by + bh + 12 + i * 12;
      drawText(g, k, bx + 8, y, PAL.textDim, 1, sh);
      drawText(g, v, bx + bw - 8 - textWidth(v, 1), y, PAL.text, 1, sh);
      g.fillStyle = PAL.panelEdge;
      g.fillRect(bx + 8, y + 9, bw - 16, 1);
    });
    if (t > 1.2) {
      const label = ui.touch ? 'TAP: CONTINUE' : 'PRESS ANY KEY';
      drawTextCentered(g, label, w / 2, by + bh + 12 + rows.length * 12 + 10, Math.floor(this.nowMs / 500) % 2 === 0 ? PAL.lantern : PAL.textDim, 1, sh);
    }
  }

  private drawOverlay(title: string, sub: string): void {
    const g = this.bctx;
    const { w, h } = this;
    g.fillStyle = 'rgba(10,6,5,0.74)';
    g.fillRect(0, 0, w, h);
    const scale = w >= 300 ? 2 : 1;
    const ty = Math.floor(h * 0.4);
    const ts = fitTitle(w, title, scale);
    const th = titleHeight(ts) + 4;
    drawTitle(g, title, w / 2, ty, PAL.lantern, ts);
    drawTextCentered(g, sub, w / 2, ty + th + 10, PAL.text, 1, PAL.textShadow);
  }
}

