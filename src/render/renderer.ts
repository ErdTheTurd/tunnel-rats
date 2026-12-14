import { EYE_HEIGHT, FOV } from '../game/constants';
import { ceilAt, floorAt } from '../game/map';
import { castRay } from '../game/sim';
import type { SimState } from '../game/types';
import { drawText, drawTextCentered, GLYPH_H, textWidth, wrapText } from './font';
import { PAL } from './palette';
import { drawTitleScene } from './title';
import {
  type Bitmap,
  CANTEEN,
  CRATE,
  HAND_LIGHT,
  HAND_PISTOL,
  ROOTS,
} from './sprites';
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
}

const SPRITE_DEFS: Record<string, SpriteDef> = {
  crate: { bm: CRATE, wWorld: 0.58, hang: false, lift: 0 },
  canteen: { bm: CANTEEN, wWorld: 0.17, hang: false, lift: 0 },
  root: { bm: ROOTS, wWorld: 0.22, hang: true, lift: 0 },
};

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
  private colDx = new Float32Array(0);
  private colDy = new Float32Array(0);
  private tex: TextureSet;
  private move = 0;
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
    this.colDx = new Float32Array(this.w);
    this.colDy = new Float32Array(this.w);
  }

  render(state: SimState, now: number, ui: RenderUi): void {
    this.resize();
    const dt = Math.min(0.1, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    if (state.mode === 'title') {
      drawTitleScene(this.bctx, this.w, this.h, now, state.reducedMotion, ui.touch, this.tex.walls[0]!);
    } else {
      this.drawWorld(state, now, dt);
      this.drawHud(state, ui);
      if (state.mode === 'dead') this.drawOverlay('YOU DID NOT MAKE IT', 'CLICK OR TAP TO RETURN');
      if (state.mode === 'escaped') this.drawOverlay('DAYLIGHT', 'CLICK OR TAP TO RETURN');
    }
    this.blit();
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

    const tanHalf = Math.tan(FOV / 2);
    const focal = w / 2 / tanHalf;

    // Crawl: two bobs per full arm cycle, sway rolls the view a hair.
    this.move += ((player.crawling ? 1 : 0) - this.move) * Math.min(1, dt * 5);
    const amp = (reduced ? 0.3 : 1) * this.move;
    const phase = player.crawlPhase;
    const bobY = Math.sin(phase * 2) * 1.7 * amp + (reduced ? 0 : Math.sin(now * 0.0016) * 0.5);
    const swayA = Math.sin(phase) * 0.014 * amp;
    const mid = Math.round(h / 2 + bobY + player.pitch * focal);
    const eyeZ = player.z + EYE_HEIGHT;
    const viewAngle = player.angle + swayA;

    const px0 = player.x;
    const py0 = player.y;

    // Beam centre sits just below the horizon, nudged toward the hand holding the torch.
    const beamCx = w * 0.53 + swayA * focal * 0.6;
    const beamCy = mid + h * 0.06;
    const beamNorm = 1 / Math.max(w * 0.5, h * 0.3);
    const vNorm = 1.15 * beamNorm;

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

    const bright = (col: number, y: number, d: number): number => {
      const ddx = (col + 0.5 - beamCx) * beamNorm;
      const ddy = (y + 0.5 - beamCy) * vNorm;
      const r2 = ddx * ddx + ddy * ddy;
      let cone = 0;
      if (lightOn) {
        cone = r2 < 0.05 ? 1 : Math.max(0, 1 - (r2 - 0.05) / 0.55);
        cone = cone * cone * (3 - 2 * cone);
      }
      const att = 1 / (1 + d * d * 0.2);
      const far = Math.max(0, 1 - d / 12);
      let b = cone * att * far * 1.9;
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
      const hit = castRay(state, Math.atan2(dy, dx), MAX_DIST);
      const dist = hit.dist;
      let perp = dist * cosF;
      if (perp < 0.04) perp = 0.04;
      this.zbuf[col] = perp;

      const hx = px0 + dx * (dist - 0.03);
      const hy = py0 + dy * (dist - 0.03);
      const topZ = ceilAt(map, hx, hy);
      const botZ = floorAt(map, hx, hy);
      const sc = focal / perp;
      const yTopF = mid - (topZ - eyeZ) * sc;
      const yBotF = mid + (eyeZ - botZ) * sc;
      const yT = Math.round(yTopF);
      const yB = Math.round(yBotF);

      const variant = map.wallTex[hit.mapY * map.width + hit.mapX] ?? 0;
      const wallTex = tex.walls[variant]!;
      const texX = ((hit.wallX * TEX_W) | 0) & (TEX_W - 1);
      const sideDim = hit.side === 1 ? 0.88 : 1;

      for (let y = 0; y < h; y++) {
        const oi = (y * w + col) * 4;
        let r: number;
        let gg: number;
        let bb: number;
        let b: number;
        let wx: number;
        let wy: number;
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
            cz = ceilAt(map, px0 + dx * wd, py0 + dy * wd);
            dPerp = (cz - eyeZ) * focal / rowOff;
          }
          const wd = dPerp / cosF;
          wx = px0 + dx * wd;
          wy = py0 + dy * wd;
          b = bright(col, y, wd) * 0.82;
          const ti = (((wy * TEX_W) & (TEX_W - 1)) * TEX_W + ((wx * TEX_W) & (TEX_W - 1))) * 4;
          const c = tex.ceiling;
          r = c[ti]!;
          gg = c[ti + 1]!;
          bb = c[ti + 2]!;
          // contact shadow where ceiling meets wall
          if (y > yT - 3) b *= 0.7;
        } else if (y < yB) {
          // wall
          const z = eyeZ - ((y - mid) * perp) / focal;
          const texY = Math.floor((topZ - z) * TEX_W) & (TEX_W - 1);
          const ti = (texY * TEX_W + texX) * 4;
          r = wallTex[ti]!;
          gg = wallTex[ti + 1]!;
          bb = wallTex[ti + 2]!;
          wx = hx;
          wy = hy;
          b = bright(col, y, dist) * sideDim;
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
            const fz = floorAt(map, px0 + dx * wd, py0 + dy * wd);
            dPerp = (eyeZ - fz) * focal / rowOff;
          }
          const wd = dPerp / cosF;
          wx = px0 + dx * wd;
          wy = py0 + dy * wd;
          b = bright(col, y, wd);
          const ti = ((((wy * TEX_W) | 0) & (TEX_W - 1)) * TEX_W + (((wx * TEX_W) | 0) & (TEX_W - 1))) * 4;
          const c = tex.floor;
          r = c[ti]!;
          gg = c[ti + 1]!;
          bb = c[ti + 2]!;
          if (y < yB + 3) b *= 0.72 + (y - yB) * 0.09;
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
        pix[oi] = or > 255 ? 255 : or;
        pix[oi + 1] = og > 255 ? 255 : og;
        pix[oi + 2] = ob > 255 ? 255 : ob;
        pix[oi + 3] = 255;
      }
    }

    // --- tripwires (anchored to stakes at both wall ends) ---
    for (const trap of map.traps) {
      if (!trap.armed) continue;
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
        const perp = d * this.colCos[col]!;
        if (perp > this.zbuf[col]! + 0.04 || perp < 0.08) continue;
        const wx = px0 + dx * d;
        const wy = py0 + dy * d;
        const fz = floorAt(map, wx, wy);
        const sag = 0.012 * 4 * s * (1 - s);
        const sc = focal / perp;
        const yWire = Math.round(mid + (eyeZ - (fz + 0.1 - sag)) * sc);
        const b = bright(col, yWire, d) * 1.5;
        if (b < 0.06) continue;
        const lv = Math.min(1, b);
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
            put(y, edge ? 70 : 150, edge ? 44 : 100, edge ? 24 : 58, lv);
          }
        } else {
          put(yWire, 238, 232, 205, lv);
          if (near) put(yWire + 1, 120, 112, 90, lv);
        }
      }
    }

    // --- world sprites (billboards), far to near ---
    const fx = Math.cos(viewAngle);
    const fy = Math.sin(viewAngle);
    const list = map.props
      .map((p) => {
        const ddx = p.x - px0;
        const ddy = p.y - py0;
        return { p, depth: ddx * fx + ddy * fy, lat: -ddx * fy + ddy * fx };
      })
      .filter((s) => s.depth > 0.18 && s.depth < MAX_DIST)
      .sort((a, b) => b.depth - a.depth);
    for (const s of list) {
      const def = SPRITE_DEFS[s.p.kind]!;
      const bm = def.bm;
      const sc = focal / s.depth;
      const sw = def.wWorld;
      const sh = (sw * bm.h) / bm.w;
      const screenW = sw * sc;
      const screenH = sh * sc;
      const sx = w / 2 + s.lat * sc;
      let yTop: number;
      if (def.hang) {
        yTop = mid - (ceilAt(map, s.p.x, s.p.y) - eyeZ) * sc;
      } else {
        yTop = mid + (eyeZ - floorAt(map, s.p.x, s.p.y)) * sc - screenH;
      }
      const x0 = Math.floor(sx - screenW / 2);
      const x1 = Math.ceil(sx + screenW / 2);
      const y0 = Math.floor(yTop);
      const y1 = Math.ceil(yTop + screenH);
      const dist = Math.hypot(s.p.x - px0, s.p.y - py0);
      for (let cx = Math.max(0, x0); cx < Math.min(w, x1); cx++) {
        if (s.depth >= this.zbuf[cx]!) continue;
        const u = Math.min(bm.w - 1, Math.floor(((cx - x0) / (x1 - x0)) * bm.w));
        for (let cy = Math.max(0, y0); cy < Math.min(h, y1); cy++) {
          const v = Math.min(bm.h - 1, Math.floor(((cy - y0) / (y1 - y0)) * bm.h));
          const c = bm.px[v * bm.w + u];
          if (!c) continue;
          const b = bright(cx, cy, dist) * 1.1;
          const q = Math.floor(b * LEVELS + BAYER_T[cy & 3]![cx & 3]!) / LEVELS;
          const oi = (cy * w + cx) * 4;
          pix[oi] = Math.min(255, c[0] * q * 1.08);
          pix[oi + 1] = Math.min(255, c[1] * q * 0.97);
          pix[oi + 2] = Math.min(255, c[2] * q * 0.84);
        }
      }
    }

    g.putImageData(this.frame, 0, 0);

    if (lightOn) this.drawMotes(g, now, beamCx, beamCy, reduced);
    this.drawHands(state, now, amp, phase, lightOn);

    if (state.player.pistolCd > 0.74) {
      g.fillStyle = 'rgba(255,226,150,0.14)';
      g.fillRect(0, 0, w, h);
    }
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

  private drawHands(state: SimState, now: number, amp: number, phase: number, lightOn: boolean): void {
    const g = this.bctx;
    const { w, h } = this;
    const { player } = state;
    const dim = lightOn ? 1 : 0.38;
    // Arms alternate with the crawl cycle: one reaches while the other drags back.
    const sl = Math.sin(phase);
    const reachL = sl * amp;
    const reachR = -sl * amp;
    const breathe = state.reducedMotion ? 0 : Math.sin(now * 0.0016) * 0.6;

    // flashlight arm (right)
    const rx = w - HAND_LIGHT.w - 4 + Math.round(reachR * 2);
    const ry = h - 70 + Math.round(-reachR * 4 + breathe);
    if (lightOn) {
      g.fillStyle = 'rgba(255,225,140,0.22)';
      g.fillRect(rx + 22, ry - 3, 22, 7);
    }
    this.drawBitmap(g, HAND_LIGHT, rx, ry, dim);

    // pistol arm (left)
    const kick = player.pistolCd > 0.74 ? 5 : player.pistolCd > 0.6 ? 2 : 0;
    const lx = 2 + Math.round(reachL * 2);
    const ly = h - 68 + Math.round(-reachL * 4 + breathe) + kick;
    this.drawBitmap(g, HAND_PISTOL, lx, ly, dim);
    if (player.pistolCd > 0.74) {
      const mx = lx + 31;
      const my = ly + 1;
      g.fillStyle = '#fff2c0';
      g.fillRect(mx - 1, my - 7, 3, 9);
      g.fillRect(mx - 5, my - 3, 11, 3);
      g.fillStyle = '#e8a840';
      g.fillRect(mx - 2, my - 11, 5, 4);
      g.fillRect(mx - 8, my - 2, 4, 1);
      g.fillRect(mx + 5, my - 2, 4, 1);
    }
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
    drawText(g, 'ROUNDS', px + 5, py + 24, PAL.textDim, 1, sh);
    drawText(g, String(player.ammo), px + 5 + 6 * 7, py + 24, player.ammo > 0 ? PAL.amber : PAL.blood, 1, sh);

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

    // Message strip under the status plate
    if (state.message && state.messageT > 0) {
      const maxChars = Math.max(16, Math.floor((w - 24) / 6));
      const lines = wrapText(state.message, maxChars);
      const lw = Math.max(...lines.map((l) => textWidth(l, 1)));
      const bh = lines.length * 10 + 6;
      const bx = Math.floor((w - lw) / 2) - 5;
      const by = 44;
      this.panel(g, bx, by, lw + 10, bh);
      let y = by + 4;
      for (const line of lines) {
        drawTextCentered(g, line, w / 2, y, PAL.text, 1, sh);
        y += 10;
      }
    }

    // Mouse hint
    if (!ui.touch && state.mode === 'playing') {
      if (!ui.locked && !ui.hover) {
        drawTextCentered(g, 'CLICK TO LOOK', w / 2, h - 12, PAL.amber, 1, sh);
      } else if (ui.locked && state.time < 8) {
        drawTextCentered(g, 'ESC RELEASES MOUSE', w / 2, h - 12, PAL.textDim, 1, sh);
      }
    }
  }

  private drawOverlay(title: string, sub: string): void {
    const g = this.bctx;
    const { w, h } = this;
    g.fillStyle = 'rgba(10,6,5,0.74)';
    g.fillRect(0, 0, w, h);
    const scale = w >= 300 ? 2 : 1;
    const ty = Math.floor(h * 0.4);
    drawTextCentered(g, title, w / 2, ty, PAL.lantern, scale, PAL.textShadow);
    drawTextCentered(g, sub, w / 2, ty + GLYPH_H * scale + 14, PAL.text, 1, PAL.textShadow);
  }
}

