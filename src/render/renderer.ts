import {
  DARK_RANGE,
  FLASHLIGHT_RANGE,
  FOV,
  VIEW_H,
  VIEW_W,
} from '../game/constants';
import { castRay } from '../game/sim';
import type { SimState } from '../game/types';
import { drawText, textWidth } from './font';
import { PAL, shade } from './palette';
import { makeFloorTexture, makeWallTexture, TEX_W } from './textures';

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  private readonly buf: HTMLCanvasElement;
  private readonly bctx: CanvasRenderingContext2D;
  private wallData: Uint8ClampedArray;
  private frame: ImageData;
  private bob = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2d context unavailable');
    this.ctx = ctx;
    this.buf = document.createElement('canvas');
    this.buf.width = VIEW_W;
    this.buf.height = VIEW_H;
    const bctx = this.buf.getContext('2d', { alpha: false });
    if (!bctx) throw new Error('buffer 2d unavailable');
    this.bctx = bctx;
    this.bctx.imageSmoothingEnabled = false;
    this.ctx.imageSmoothingEnabled = false;

    this.wallData = makeWallTexture(1).data;
    void makeFloorTexture(2);
    this.frame = this.bctx.createImageData(VIEW_W, VIEW_H);
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.floor(window.innerWidth * dpr);
    const h = Math.floor(window.innerHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.ctx.imageSmoothingEnabled = false;
  }

  render(state: SimState, now: number): void {
    this.resize();
    if (state.mode === 'title') {
      this.drawTitle(state, now);
    } else {
      this.drawWorld(state, now);
      this.drawHud(state);
      if (state.mode === 'dead') this.drawOverlay('YOU DID NOT MAKE IT', 'CLICK / TAP TO RETURN');
      if (state.mode === 'escaped') this.drawOverlay('EXIT REACHED', 'CLICK / TAP TO RETURN');
    }
    this.blit();
  }

  private blit(): void {
    const { ctx, canvas, buf } = this;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = PAL.void;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Integer scale, letterboxed.
    const scale = Math.max(1, Math.floor(Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H)));
    const dw = VIEW_W * scale;
    const dh = VIEW_H * scale;
    const ox = ((canvas.width - dw) / 2) | 0;
    const oy = ((canvas.height - dh) / 2) | 0;
    ctx.drawImage(buf, 0, 0, VIEW_W, VIEW_H, ox, oy, dw, dh);
  }

  private drawTitle(state: SimState, now: number): void {
    const g = this.bctx;
    g.fillStyle = PAL.clay0;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    // Dirt bank / jungle-floor bands
    for (let y = 0; y < VIEW_H; y++) {
      const t = y / VIEW_H;
      g.fillStyle = shade(PAL.clay1, 0.4 + t * 0.45);
      if ((y & 1) === 0) g.fillRect(0, y, VIEW_W, 1);
    }
    // Olive scrub behind the mouth (kept below the control strip)
    g.fillStyle = PAL.oliveDark;
    for (let x = 0; x < VIEW_W; x += 3) {
      if ((x * 7) % 5 !== 0) g.fillRect(x, 128 + ((x * 3) % 5), 2, 3);
    }

    // Irregular dirt mound + dug shaft — bottom half only so hints never overlap
    const cx = 160;
    const mouthTop = 136;
    // Mound body
    for (let y = 132; y < VIEW_H; y++) {
      for (let x = 70; x < 250; x++) {
        const dx = (x - cx) / 78;
        const dy = (y - 152) / 46;
        const mound = dx * dx + dy * dy;
        if (mound < 1.0 && y > 130) {
          const edge = mound > 0.82;
          const n = ((x * 13) ^ (y * 7)) & 3;
          if (edge) g.fillStyle = n ? PAL.clay3 : PAL.oliveDark;
          else if (n === 0) g.fillStyle = PAL.damp;
          else if (n === 1) g.fillStyle = PAL.clay2;
          else g.fillStyle = PAL.clay3;
          g.fillRect(x, y, 1, 1);
        }
      }
    }

    // Dug elliptical mouth with stepped rim
    for (let y = mouthTop; y < VIEW_H; y++) {
      for (let x = cx - 48; x <= cx + 48; x++) {
        const dx = (x - cx) / 42;
        const dy = (y - (mouthTop + 36)) / 58;
        const e = dx * dx + dy * dy;
        if (e < 1) {
          if (e > 0.78) g.fillStyle = PAL.clay1;
          else if (e > 0.55) g.fillStyle = '#12100c';
          else if (e > 0.28) g.fillStyle = '#080706';
          else g.fillStyle = '#030201';
          g.fillRect(x, y, 1, 1);
        }
      }
    }

    // Timber props + ladder into the dark
    g.fillStyle = PAL.rust;
    g.fillRect(cx - 44, mouthTop + 20, 4, 50);
    g.fillRect(cx + 40, mouthTop + 20, 4, 50);
    g.fillStyle = PAL.clay0;
    g.fillRect(cx - 40, mouthTop + 18, 80, 3);
    g.fillStyle = PAL.amberDim;
    for (let r = 0; r < 5; r++) {
      g.fillRect(cx - 7, mouthTop + 40 + r * 9, 14, 2);
    }
    g.fillStyle = shade(PAL.lantern, 0.25);
    g.fillRect(cx - 3, mouthTop + 48, 6, 22);

    // Dither speckles
    g.fillStyle = PAL.clay2;
    for (let i = 0; i < 120; i++) {
      const x = (i * 47 + (state.reducedMotion ? 0 : (now * 0.01) | 0)) % VIEW_W;
      const y = (i * 97) % VIEW_H;
      if ((x + y) % 3 === 0) g.fillRect(x, y, 1, 1);
    }

    const title = 'TUNNEL RATS';
    const tw = textWidth(title, 2);
    drawText(g, title, ((VIEW_W - tw) / 2) | 0, 14, PAL.lantern, 2);
    drawText(g, 'A CRAWL BENEATH THE JUNGLE', ((VIEW_W - textWidth('A CRAWL BENEATH THE JUNGLE', 1)) / 2) | 0, 40, PAL.textDim, 1);
    drawText(g, 'SLOW. TENSE. LISTEN.', ((VIEW_W - textWidth('SLOW. TENSE. LISTEN.', 1)) / 2) | 0, 52, PAL.amberDim, 1);

    const pulse = state.reducedMotion ? 1 : 0.65 + Math.sin(now * 0.003) * 0.35;
    g.globalAlpha = pulse;
    drawText(
      g,
      'CLICK OR PRESS ENTER',
      ((VIEW_W - textWidth('CLICK OR PRESS ENTER', 1)) / 2) | 0,
      68,
      PAL.text,
      1,
    );
    g.globalAlpha = 1;

    // Control hints: clear band well above the mound (mouth starts ~y136)
    drawText(g, 'WASD MOVE  MOUSE LOOK  F LIGHT  E CLIP', ((VIEW_W - textWidth('WASD MOVE  MOUSE LOOK  F LIGHT  E CLIP', 1)) / 2) | 0, 86, PAL.textDim, 1);
    drawText(g, 'R FIRE  M MUTE  ENTER START', ((VIEW_W - textWidth('R FIRE  M MUTE  ENTER START', 1)) / 2) | 0, 98, PAL.textDim, 1);
    drawText(g, 'V0.1 FIRST PLAYABLE', 8, 4, PAL.olive, 1);
  }

  private drawWorld(state: SimState, now: number): void {
    const g = this.bctx;
    const { player } = state;
    const range = player.flashlightOn ? FLASHLIGHT_RANGE : DARK_RANGE;
    const pix = this.frame.data;
    const wall = this.wallData;

    if (!state.reducedMotion && player.crawling) {
      this.bob = Math.sin(now * 0.008) * 1.5;
    } else {
      this.bob *= 0.85;
    }
    const bobY = this.bob | 0;
    const mid = ((VIEW_H / 2) | 0) + bobY;

    // Ceiling / floor: faint ambient + brighter beam pool so tunnel shape reads
    const lightOn = player.flashlightOn;
    for (let y = 0; y < VIEW_H; y++) {
      for (let x = 0; x < VIEW_W; x++) {
        const i = (y * VIEW_W + x) * 4;
        const nx = (x / VIEW_W) * 2 - 1;
        const beam = Math.max(0, 1 - Math.abs(nx) * (lightOn ? 0.75 : 2.4));
        const beam2 = beam * beam;
        // Never pure black with light on — muddy ambient clay
        const ambient = lightOn ? 0.22 : 0.04;
        if (y < mid) {
          const depth = (mid - y) / (VIEW_H / 2);
          const lit = ambient + beam2 * 0.7 * (1 - depth * 0.45);
          pix[i] = Math.min(255, (62 * lit) | 0);
          pix[i + 1] = Math.min(255, (48 * lit) | 0);
          pix[i + 2] = Math.min(255, (32 * lit) | 0);
        } else {
          const depth = (y - mid) / (VIEW_H / 2);
          const lit = ambient + 0.12 + beam2 * 1.05 * (1 - depth * 0.65);
          const dither = ((x * 3 + y * 7) & 3) === 0 ? 10 : ((x ^ y) & 1) ? 5 : 0;
          pix[i] = Math.min(255, ((92 * lit) | 0) + dither);
          pix[i + 1] = Math.min(255, ((72 * lit) | 0) + dither);
          pix[i + 2] = Math.min(255, (44 * lit) | 0);
        }
        pix[i + 3] = 255;
      }
    }

    const halfFov = FOV / 2;
    for (let col = 0; col < VIEW_W; col++) {
      const camX = (2 * col) / VIEW_W - 1;
      const rayAngle = player.angle + Math.atan(camX * Math.tan(halfFov));
      const hit = castRay(state, rayAngle, range + 2);
      let dist = hit.dist * Math.cos(rayAngle - player.angle);
      if (dist < 0.05) dist = 0.05;

      const lineH = Math.min(VIEW_H * 2.5, VIEW_H / dist);
      const drawStart = mid - lineH / 2;
      const drawEnd = mid + lineH / 2;

      // Soft cone: near walls stay clearly lit; edges fall off into dark
      const beam = Math.max(0.55, 1 - Math.abs(camX) * 0.28);
      let light = (1 - dist / (range * 1.1)) * beam;
      if (light < 0) light = 0;
      light = Math.pow(light, 0.55);
      if (!lightOn) light *= 0.2;
      else light = Math.max(0.34, light);
      if (hit.side === 1) light *= 0.88;
      // Distance boost: within ~5 tiles, clay must read
      if (lightOn && dist < 5) light = Math.max(light, 0.72 - dist * 0.06);
      const shadeFactor = lightOn ? 0.5 + light * 0.85 : 0.1 + light * 0.65;
      if (dist > range * 0.99) continue;

      const texX = ((hit.wallX * TEX_W) | 0) & (TEX_W - 1);
      const yStart = Math.max(0, drawStart | 0);
      const yEnd = Math.min(VIEW_H, (drawEnd | 0) + 1);
      for (let y = yStart; y < yEnd; y++) {
        const texY = ((((y - drawStart) / lineH) * TEX_W) | 0) & (TEX_W - 1);
        const ti = (texY * TEX_W + texX) * 4;
        const oi = (y * VIEW_W + col) * 4;
        const lift = lightOn ? 36 : 0;
        pix[oi] = Math.min(255, ((wall[ti]! + lift) * shadeFactor) | 0);
        pix[oi + 1] = Math.min(255, ((wall[ti + 1]! + lift) * shadeFactor) | 0);
        pix[oi + 2] = Math.min(255, ((wall[ti + 2]! + lift) * shadeFactor) | 0);
        pix[oi + 3] = 255;
      }
    }

    g.putImageData(this.frame, 0, 0);
    this.drawTrapOverlay(state, bobY, range);
    this.drawWeapon(state, now);

    // Soft edge vignette — keep beam center clear
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(0, 0, 10, VIEW_H);
    g.fillRect(VIEW_W - 10, 0, 10, VIEW_H);
    if (!lightOn) {
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  private drawTrapOverlay(state: SimState, bobY: number, range: number): void {
    const g = this.bctx;
    const { player, map } = state;
    if (!player.flashlightOn) return;
    for (const trap of map.traps) {
      if (!trap.armed) continue;
      const dx = trap.x - player.x;
      const dy = trap.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > Math.min(range, 4.5) || dist < 0.15) continue;
      let ang = Math.atan2(dy, dx) - player.angle;
      while (ang > Math.PI) ang -= Math.PI * 2;
      while (ang < -Math.PI) ang += Math.PI * 2;
      if (Math.abs(ang) > FOV * 0.6) continue;

      const screenX = ((0.5 + ang / FOV) * VIEW_W) | 0;
      const lineH = (VIEW_H / dist) | 0;
      const mid = (VIEW_H / 2 + bobY) | 0;
      // Readable tripwire within a few tiles
      if (dist < 3.2 || trap.noticed) {
        const y = mid + ((lineH * 0.12) | 0);
        const half = Math.max(14, (55 / dist) | 0);
        g.fillStyle = trap.noticed ? PAL.wire : shade(PAL.wire, 0.7);
        g.fillRect(screenX - half, y, half * 2, 1);
        g.fillStyle = shade(PAL.lantern, trap.noticed ? 0.55 : 0.3);
        g.fillRect(screenX - half, y - 1, half * 2, 1);
        // Stake posts
        g.fillStyle = PAL.amber;
        g.fillRect(screenX - half, y - 2, 2, 5);
        g.fillRect(screenX + half - 1, y - 2, 2, 5);
      }
    }
  }

  private drawWeapon(state: SimState, now: number): void {
    const g = this.bctx;
    const { player } = state;
    // Chunky pixel pistol silhouette — last resort, not a centerpiece
    const kick = player.pistolCd > 0.6 ? 4 : 0;
    const x = VIEW_W - 78;
    const y = VIEW_H - 46 + kick + (player.crawling && !state.reducedMotion ? ((Math.sin(now * 0.01) * 2) | 0) : 0);
    g.fillStyle = PAL.clay0;
    g.fillRect(x + 20, y + 10, 36, 14);
    g.fillStyle = PAL.clay2;
    g.fillRect(x + 10, y + 16, 28, 10);
    g.fillStyle = PAL.olive;
    g.fillRect(x + 48, y + 12, 18, 6);
    g.fillStyle = PAL.rust;
    g.fillRect(x + 22, y + 24, 8, 12);
    if (player.ammo === 0) {
      g.fillStyle = PAL.blood;
      g.fillRect(x + 30, y + 8, 4, 4);
    }
  }

  private drawHud(state: SimState): void {
    const g = this.bctx;
    const { player } = state;
    // Health bar
    g.fillStyle = PAL.clay0;
    g.fillRect(6, 6, 52, 6);
    g.fillStyle = player.health > 0.35 ? PAL.olive : PAL.blood;
    g.fillRect(7, 7, (50 * player.health) | 0, 4);

    drawText(g, `AMMO ${player.ammo}`, 6, 16, PAL.textDim, 1);
    drawText(g, player.flashlightOn ? 'LIGHT ON' : 'LIGHT OFF', 6, 24, player.flashlightOn ? PAL.amberDim : PAL.textDim, 1);

    if (state.message && state.messageT > 0) {
      const lines = wrapMessage(state.message, 36);
      let y = VIEW_H - 18 - lines.length * 8;
      for (const line of lines) {
        const w = textWidth(line, 1);
        drawText(g, line, ((VIEW_W - w) / 2) | 0, y, PAL.text, 1);
        y += 8;
      }
    }
  }

  private drawOverlay(title: string, sub: string): void {
    const g = this.bctx;
    g.fillStyle = 'rgba(10,8,6,0.72)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    drawText(g, title, ((VIEW_W - textWidth(title, 2)) / 2) | 0, 80, PAL.lantern, 2);
    drawText(g, sub, ((VIEW_W - textWidth(sub, 1)) / 2) | 0, 110, PAL.text, 1);
  }
}

function wrapMessage(msg: string, widthChars: number): string[] {
  const words = msg.toUpperCase().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > widthChars) {
      if (cur) lines.push(cur);
      cur = w;
    } else {
      cur = cur ? cur + ' ' + w : w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
