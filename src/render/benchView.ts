import { CLOSE_BTN, DRAWER_DEPTH, READ_PAGE, STRIP, byId, closeRect, isCovered, stationAt } from '../game/bench';
import { count, ITEM_ORDER } from '../game/items';
import type { BObj, Bench, SimState } from '../game/types';
import { drawDisplay } from './display';
import { drawText, textWidth, wrapText } from './font';
import { ITEM_ART } from './itemSprites';
import { cached, sketchMap } from './reading';
import { bitmapFromRows, type Bitmap } from './sprites';

type G = CanvasRenderingContext2D;

const INK = '#2b241c';
const PENCIL = '#5a4e3c';
const RED = '#8a2a1c';

const hash = (x: number, y: number, s = 0): number => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const tableH = (b: Bench): number => b.h - STRIP;

/** Where the bench sits on the screen buffer. */
export function benchOrigin(w: number, h: number, b: Bench): { x: number; y: number } {
  return { x: Math.floor((w - b.w) / 2), y: Math.max(0, Math.floor((h - b.h) / 2)) };
}

function rect(g: G, x: number, y: number, w: number, h: number, c: string): void {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function frame(g: G, x: number, y: number, w: number, h: number, c: string): void {
  rect(g, x, y, w, 1, c);
  rect(g, x, y + h - 1, w, 1, c);
  rect(g, x, y, 1, h, c);
  rect(g, x + w - 1, y, 1, h, c);
}

function disc(g: G, cx: number, cy: number, r: number, c: string): void {
  g.fillStyle = c;
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y) + 0.3);
    g.fillRect(Math.round(cx - half), Math.round(cy + y), half * 2 + 1, 1);
  }
}

function ring(g: G, cx: number, cy: number, r: number, c: string): void {
  g.fillStyle = c;
  const steps = Math.max(16, Math.floor(r * 7));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
  }
}

function planks(g: G, x: number, y: number, w: number, h: number, base: string, dark: string, light: string, seed: number, vertical = false): void {
  rect(g, x, y, w, h, base);
  const pitch = 8;
  const n = Math.ceil((vertical ? w : h) / pitch);
  for (let i = 0; i < n; i++) {
    const o = i * pitch;
    if (vertical) {
      if (i) rect(g, x + o, y, 1, h, dark);
      rect(g, x + o + 1, y, 1, h, light);
    } else {
      if (i) rect(g, x, y + o, w, 1, dark);
      rect(g, x, y + o + 1, w, 1, light);
    }
  }
  g.fillStyle = dark;
  for (let i = 0; i < Math.floor((w * h) / 26); i++) {
    const gx = hash(i, seed, 1) * w;
    const gy = hash(i, seed, 2) * h;
    if (vertical) g.fillRect(Math.round(x + gx), Math.round(y + gy), 1, 2 + Math.floor(hash(i, seed, 3) * 3));
    else g.fillRect(Math.round(x + gx), Math.round(y + gy), 2 + Math.floor(hash(i, seed, 3) * 4), 1);
  }
  g.fillStyle = light;
  for (let i = 0; i < Math.floor((w * h) / 70); i++) g.fillRect(Math.round(x + hash(i, seed, 4) * w), Math.round(y + hash(i, seed, 5) * h), 1, 1);
}

function shadow(g: G, x: number, y: number, w: number, h: number, a = 0.4): void {
  g.fillStyle = `rgba(0,0,0,${a})`;
  g.fillRect(Math.round(x + 2), Math.round(y + 2), Math.round(w), Math.round(h));
}

function icon(g: G, bm: Bitmap, x: number, y: number): void {
  for (let j = 0; j < bm.h; j++) {
    for (let i = 0; i < bm.w; i++) {
      const c = bm.px[j * bm.w + i];
      if (!c) continue;
      g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      g.fillRect(x + i, y + j, 1, 1);
    }
  }
}

// ---------------------------------------------------------------- hands

const HAND_OPEN = bitmapFromRows([
  '....oo......',
  '...okko.oo..',
  '...okko.kko.',
  '.oo.okkokkko',
  'okko.okkkkko',
  'okkkokkkkkko',
  '.okkkkkkkkko',
  '..okkkkkkkko',
  '...okkkkkkko',
  '....okkkkko.',
  '.....oooooo.',
]);

const HAND_GRAB = bitmapFromRows([
  '............',
  '..oooooooo..',
  '.okokokokko.',
  '.okkkkkkkko.',
  'okkkkkkkkkko',
  'okkkkkkkkkko',
  '.okkkkkkkko.',
  '..okkkkkkko.',
  '...okkkkko..',
  '....oooooo..',
  '............',
]);

const HAND_SNIP = bitmapFromRows([
  'o.........o.',
  '.om......mo.',
  '..om....mo..',
  '...om..mo...',
  '....omm.....',
  '...oMMo.....',
  '..oN..No....',
  '.oN....No...',
  '.oN....No...',
  '..o....o....',
  '............',
]);

// ---------------------------------------------------------------- scene pieces

function drawDeco(g: G, o: BObj, b: Bench): void {
  const { x, y, w, h } = o;
  const th = tableH(b);
  switch (o.label) {
    case 'desk': {
      planks(g, x, y, w, h, '#4c3220', '#2e1d12', '#6a4a2c', 11, true);
      frame(g, x, y, w, h, '#241509');
      rect(g, x + 1, y + 1, w - 2, 1, '#7d5a36');
      const bandTop = th - 24;
      rect(g, x, bandTop - 2, w, h - (bandTop - 2 - y), '#2f1e12');
      rect(g, x, bandTop - 2, w, 1, '#6a4a2c');
      rect(g, x, bandTop - 1, w, 1, '#150c06');
      break;
    }
    case 'lamp': {
      shadow(g, x, y, 14, 14, 0.5);
      disc(g, x + 7, y + 7, 7, '#1f2418');
      disc(g, x + 7, y + 7, 5, '#a8a88a');
      disc(g, x + 7, y + 7, 3, '#d8c070');
      rect(g, x + 7, y + 7, 1, 1, '#fff2b0');
      break;
    }
    case 'shelf': {
      planks(g, x, y, w, h, '#4a3220', '#2b1b10', '#6c4a2a', 21, false);
      frame(g, x, y, w, h, '#1e1208');
      rect(g, x, y + h - 3, w, 3, '#1e1208');
      rect(g, x, th - 56, w, 2, '#2b1b10');
      break;
    }
    case 'table': {
      planks(g, x, y, w, h, '#5a3e26', '#35241a', '#7c5a36', 31, true);
      frame(g, x, y, w, h, '#241509');
      for (let i = 0; i < 6; i++) rect(g, x + 8 + i * 37, y + 3 + ((i * 7) % 5), 2, 2, '#241509');
      break;
    }
    case 'ktable': {
      planks(g, x, y, w, h, '#6a5238', '#42301f', '#8c7048', 41, false);
      frame(g, x, y, w, h, '#2a1b0e');
      disc(g, x + 30, y + h - 26, 6, '#58442c');
      ring(g, x + 30, y + h - 26, 7, '#3a2a18');
      break;
    }
    case 'floor': {
      rect(g, x, y, w, h, '#2e1c12');
      for (let i = 0; i < 160; i++) rect(g, x + hash(i, 1, 9) * w, y + hash(i, 2, 9) * h, 1 + (i % 3 === 0 ? 1 : 0), 1, i % 2 ? '#3d2619' : '#1b0f09');
      break;
    }
    case 'ground': {
      rect(g, x, y, w, h, '#3a2416');
      for (let i = 0; i < 220; i++) rect(g, x + hash(i, 3, 9) * w, y + hash(i, 4, 9) * h, 2, 1, i % 3 ? '#4c3020' : '#26160d');
      for (let i = 0; i < 9; i++) disc(g, x + hash(i, 5, 7) * w, y + hash(i, 6, 7) * h, 2, '#4f3a2a');
      break;
    }
    case 'wall': {
      rect(g, x, y, w, h, '#4a2a1a');
      for (let i = 0; i < 190; i++) rect(g, x + hash(i, 7, 9) * w, y + hash(i, 8, 9) * h, 2, 1, i % 2 ? '#5c351f' : '#32190f');
      break;
    }
    case 'bunk': {
      planks(g, x, y, w, h, '#3b2a1c', '#241810', '#523a26', 51, true);
      frame(g, x, y, w, h, '#1b110a');
      rect(g, x + 2, y + 2, w - 4, 3, '#2a1c12');
      break;
    }
    case 'stove': {
      rect(g, x, y, w, h, '#3a3a34');
      for (let i = 0; i < 70; i++) rect(g, x + hash(i, 1, 4) * w, y + hash(i, 2, 4) * h, 2, 1, i % 2 ? '#4c4c44' : '#26261f');
      frame(g, x, y, w, h, '#161612');
      rect(g, x + 1, y + 1, w - 2, 1, '#585850');
      break;
    }
    case 'radio': {
      planks(g, x, y, w, h, '#33402a', '#222c1c', '#4a5a3c', 61, false);
      frame(g, x, y, w, h, '#131a0e');
      for (let i = 0; i < 4; i++) {
        disc(g, x + 10, y + 12 + i * 8, 1, '#a8a88a');
        disc(g, x + w - 11, y + 12 + i * 8, 1, '#a8a88a');
      }
      break;
    }
    default:
      rect(g, x, y, w, h, '#3a2416');
  }
}

function drawCavity(g: G, o: BObj, b: Bench): void {
  const { x, y, w, h } = o;
  switch (o.style) {
    case 0:
      rect(g, x, y, w, h, '#1c1109');
      for (let i = 0; i < 40; i++) rect(g, x + 2 + hash(i, 1, 2) * (w - 6), y + 2 + hash(i, 2, 2) * (h - 6), 3, 1, '#2a1b0c');
      frame(g, x, y, w, h, '#0c0704');
      break;
    case 1:
      rect(g, x, y, w, h, '#1e2318');
      for (let i = 0; i < 30; i++) rect(g, x + 2 + hash(i, 3, 2) * (w - 6), y + 2 + hash(i, 4, 2) * (h - 6), 2, 1, '#2b3322');
      frame(g, x, y, w, h, '#0b0e08');
      break;
    case 2: {
      const cx = x + w / 2;
      const cy = y + h / 2;
      shadow(g, x, y, w, h, 0.5);
      disc(g, cx, cy, 36, '#17120f');
      disc(g, cx, cy, 33, '#2d2823');
      disc(g, cx, cy, 29, '#0f0b08');
      ring(g, cx, cy, 36, '#4a443c');
      ring(g, cx, cy, 35, '#3b362f');
      break;
    }
    case 3:
      rect(g, x, y, w, h, '#120d0a');
      for (let i = 0; i < 30; i++) rect(g, x + 2 + hash(i, 5, 2) * (w - 6), y + 2 + hash(i, 6, 2) * (h - 6), 2, 1, i % 4 ? '#241810' : '#7a2a10');
      frame(g, x, y, w, h, '#090605');
      break;
    case 4:
      rect(g, x, y, w, h, '#20231f');
      for (let i = 0; i < 24; i++) rect(g, x + hash(i, 7, 2) * (w - 4), y + hash(i, 8, 2) * (h - 4), 3, 1, '#2d312b');
      frame(g, x, y, w, h, '#0a0b09');
      break;
    case 5:
      rect(g, x, y, w, h, '#090605');
      for (let i = 0; i < 24; i++) rect(g, x + hash(i, 9, 2) * (w - 4), y + hash(i, 1, 3) * (h - 4), 3, 1, '#17100c');
      frame(g, x, y, w, h, '#000000');
      break;
    default: {
      const cx = x + w / 2;
      const cy = y + h / 2;
      disc(g, cx, cy, 40, '#2c2a24');
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * Math.PI * 2;
        const rr = 36;
        rect(g, cx + Math.cos(a) * rr - 4, cy + Math.sin(a) * rr - 3, 8, 6, i % 2 ? '#5a554a' : '#46423a');
      }
      disc(g, cx, cy, 32, '#34322b');
      disc(g, cx, cy, 30, '#07090b');
      const d = b.depth ?? 0;
      if (d > 0.94) {
        disc(g, cx, cy, 24, '#0c1a22');
        ring(g, cx, cy, 6 + ((b.t * 5) % 6), '#3a5a68');
      }
    }
  }
}

function drawDrawer(g: G, o: BObj, b: Bench): void {
  const x = o.x;
  const y = o.y;
  const emerged = o.t > 0.02;
  if (emerged) {
    g.save();
    g.beginPath();
    g.rect(x - 2, o.hy, o.w + 4, 300);
    g.clip();
    shadow(g, x, y - DRAWER_DEPTH, o.w, DRAWER_DEPTH + o.h, 0.5);
    rect(g, x, y - DRAWER_DEPTH, o.w, DRAWER_DEPTH + 2, '#241509');
    rect(g, x + 2, y - DRAWER_DEPTH + 2, o.w - 4, DRAWER_DEPTH - 1, o.style === 1 && b.kind === 'stove' ? '#2a2420' : '#3c2818');
    for (let i = 0; i < 18; i++) rect(g, x + 3 + hash(i, o.id, 3) * (o.w - 8), y - DRAWER_DEPTH + 3 + hash(i, o.id, 4) * (DRAWER_DEPTH - 6), 3, 1, '#2a1a0e');
    rect(g, x + 1, y - DRAWER_DEPTH + 1, 1, DRAWER_DEPTH, '#6a4a2c');
    rect(g, x + o.w - 2, y - DRAWER_DEPTH + 1, 1, DRAWER_DEPTH, '#150c06');
    g.restore();
  }
  const rx = o.rattle ? Math.round(Math.sin(o.rattle * 60) * 1.2) : 0;
  const fx = x + rx;
  if (b.kind === 'stove') {
    rect(g, fx, y, o.w, o.h, '#4a4a42');
    frame(g, fx, y, o.w, o.h, '#171712');
    rect(g, fx + 1, y + 1, o.w - 2, 1, '#6a6a60');
    rect(g, fx + o.w / 2 - 6, y + 5, 12, 3, '#17170f');
  } else {
    rect(g, fx, y, o.w, o.h, '#6a4a2a');
    for (let j = 0; j < o.h; j += 5) rect(g, fx + 1, y + j + 2, o.w - 2, 1, '#583c20');
    rect(g, fx, y, o.w, 1, '#94693c');
    rect(g, fx, y + o.h - 1, o.w, 1, '#2a180a');
    frame(g, fx, y, o.w, o.h, '#2a180a');
    rect(g, fx + 1, y + 1, o.w - 2, 1, '#94693c');
    const hx = fx + Math.floor(o.w / 2);
    if (!o.heldBy) {
      disc(g, hx, y + 8, 2, '#c8a050');
      rect(g, hx - 1, y + 7, 1, 1, '#f2dc98');
    }
  }
}

function drawLid(g: G, o: BObj, b: Bench): void {
  const { x, y, w, h } = o;
  const rx = o.rattle ? Math.round(Math.sin(o.rattle * 60) * 1.2) : 0;
  const lx = x + rx;
  shadow(g, lx, y, w, h, 0.5);
  if (o.style === 2) {
    rect(g, lx, y, w, h, '#4a4e48');
    for (let i = 0; i < 60; i++) rect(g, lx + 2 + hash(i, 1, 5) * (w - 6), y + 2 + hash(i, 2, 5) * (h - 6), 3, 1, i % 2 ? '#5a5e56' : '#363a34');
    frame(g, lx, y, w, h, '#161816');
    frame(g, lx + 3, y + 3, w - 6, h - 6, '#34382f');
    for (const [ax, ay] of [[5, 5], [w - 7, 5], [5, h - 7], [w - 7, h - 7]] as const) disc(g, lx + ax, y + ay, 1, '#8c9082');
    rect(g, lx + w / 2 - 12, y + 6, 24, 4, '#232620');
    rect(g, lx + w / 2 - 12, y + 6, 24, 1, '#6c7066');
    rect(g, lx + 1, y + 1, w - 2, 1, '#7a7e74');
  } else if (o.style === 1) {
    rect(g, lx, y, w, h, '#3c4630');
    for (let i = 0; i < 50; i++) rect(g, lx + hash(i, 3, 5) * w, y + hash(i, 4, 5) * h, 2, 1, i % 2 ? '#4a5640' : '#2c3524');
    rect(g, lx + w / 3, y, 3, h, '#6c4a28');
    rect(g, lx + (w * 2) / 3 - 3, y, 3, h, '#6c4a28');
    frame(g, lx, y, w, h, '#12170e');
    for (const [ax, ay] of [[3, 3], [w - 5, 3], [3, h - 5], [w - 5, h - 5]] as const) rect(g, lx + ax, y + ay, 3, 3, '#a8a88a');
  } else {
    planks(g, lx, y, w, h, '#7a5a34', '#4a3018', '#9c7646', 71 + b.prop, true);
    frame(g, lx, y, w, h, '#2a180a');
    rect(g, lx + 3, y + 2, 2, h - 4, '#3a2410');
    rect(g, lx + w - 5, y + 2, 2, h - 4, '#3a2410');
    for (let i = 0; i < 4; i++) {
      disc(g, lx + 4, y + 8 + i * Math.floor((h - 16) / 3), 1, '#c8c0a0');
      disc(g, lx + w - 5, y + 8 + i * Math.floor((h - 16) / 3), 1, '#c8c0a0');
    }
    rect(g, lx + w / 2 - 10, y + 5, 20, 3, '#c8a050');
  }
}

function drawCloth(g: G, o: BObj): void {
  const { x, y, w, h } = o;
  shadow(g, x, y, w, h, 0.4);
  const base = ['#b89a48', '#6a5a3a', '#4a5434', '#8a6e48', '#5a5a4c', '#6a6a60'][o.style ?? 0]!;
  const dark = ['#8a7030', '#463a22', '#2f3822', '#5c4630', '#3c3c34', '#4a4a42'][o.style ?? 0]!;
  const light = ['#dcc070', '#7a6a48', '#5c6a42', '#a8885c', '#6c6c5c', '#82827a'][o.style ?? 0]!;
  rect(g, x + 1, y, w - 2, h, base);
  rect(g, x, y + 1, w, h - 2, base);
  if (o.style === 0) {
    for (let i = 0; i < Math.floor((w * h) / 5); i++) {
      const sx = x + 1 + hash(i, o.id, 1) * (w - 4);
      const sy = y + 1 + hash(i, o.id, 2) * (h - 4);
      rect(g, sx, sy, 3, 1, i % 3 ? light : dark);
    }
  } else if (o.style === 4) {
    for (let j = 3; j < h - 2; j += 5) rect(g, x + 1, y + j, w - 2, 1, j % 10 === 3 ? dark : light);
    rect(g, x + 1, y + 1, w - 2, 2, light);
    rect(g, x + 3, y + h - 4, w - 6, 1, dark);
  } else {
    for (let i = 0; i < Math.floor((w * h) / 9); i++) rect(g, x + 1 + hash(i, o.id, 3) * (w - 3), y + 1 + hash(i, o.id, 4) * (h - 3), 2, 1, i % 2 ? light : dark);
    rect(g, x + 3, y + Math.floor(h / 2), w - 6, 1, dark);
    rect(g, x + 3, y + Math.floor(h / 2) + 1, w - 6, 1, light);
  }
  g.fillStyle = dark;
  g.fillRect(x + 1, y, 1, 1);
  g.fillRect(x + w - 2, y + h - 1, 1, 1);
  frame(g, x, y, w, h, dark);
  if (o.style === 3) {
    disc(g, x + w / 2, y + h / 2, 2, '#4a3220');
    rect(g, x + w / 2 - 6, y + h / 2 + 1, 4, 5, '#4a3220');
    rect(g, x + w / 2 + 2, y + h / 2 + 1, 4, 5, '#4a3220');
  }
}

function drawPapers(g: G, o: BObj): void {
  const { x, y, w, h } = o;
  shadow(g, x, y, w, h, 0.4);
  for (let i = 0; i < 4; i++) {
    const ox = x + ((i * 5) % 7) - 1;
    const oy = y + ((i * 3) % 5) - 1;
    const pw = w - 6 + ((i * 3) % 5);
    const ph = h - 4 - ((i * 2) % 4);
    rect(g, ox, oy, pw, ph, i % 2 ? '#c8b88a' : '#d4c498');
    frame(g, ox, oy, pw, ph, '#8a7a54');
    for (let j = 4; j < ph - 3; j += 4) rect(g, ox + 4, oy + j, Math.floor(pw * (0.45 + hash(j, i, o.id) * 0.4)), 1, '#7a6a48');
  }
  rect(g, x + w / 2 - 3, y + h / 2 - 2, 6, 4, '#5a4a32');
  rect(g, x + w / 2 - 3, y + h / 2 - 2, 6, 1, '#82704a');
}

function drawJar(g: G, o: BObj): void {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  shadow(g, o.x, o.y, o.w, o.h, 0.5);
  const lid = ['#7a3a22', '#586a34', '#8a8470'][o.style ?? 0]!;
  const lidDark = ['#4a2214', '#34421e', '#58544a'][o.style ?? 0]!;
  disc(g, cx, cy, 11, '#0c0a08');
  disc(g, cx, cy, 10, lidDark);
  disc(g, cx, cy, 8, lid);
  ring(g, cx, cy, 6, lidDark);
  rect(g, cx - 2, cy - 5, 4, 1, '#d8c8a0');
  for (let i = -4; i <= 4; i += 2) rect(g, cx + i, cy + 3, 1, 1, lidDark);
}

function drawWeight(g: G, o: BObj): void {
  const { x, y, w, h } = o;
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (o.style === 1) {
    shadow(g, x, y, w, h, 0.5);
    disc(g, cx, cy, w / 2, '#0c0a08');
    disc(g, cx, cy, w / 2 - 1, '#454038');
    disc(g, cx, cy, w / 2 - 4, '#575248');
    ring(g, cx, cy, w / 2 - 6, '#2c2822');
    disc(g, cx, cy, 4, '#2c2822');
    disc(g, cx, cy, 2, '#787266');
    rect(g, cx - w / 2 + 5, cy - 8, 6, 1, '#7a7468');
    return;
  }
  if (o.style === 2) {
    shadow(g, x, y, w, h, 0.4);
    rect(g, x + 2, y, w - 4, h, '#a89878');
    rect(g, x, y + 2, w, h - 4, '#a89878');
    for (let i = 0; i < 24; i++) rect(g, x + 2 + hash(i, 1, 6) * (w - 5), y + 2 + hash(i, 2, 6) * (h - 5), 2, 1, i % 2 ? '#c0b090' : '#8a7a5a');
    frame(g, x + 1, y + 1, w - 2, h - 2, '#6c5e44');
    rect(g, x + 4, y + h / 2, w - 8, 1, '#8a7a5a');
    return;
  }
  shadow(g, x, y, w, h, 0.5);
  disc(g, cx, cy, w / 2, '#2a1a08');
  disc(g, cx, cy, w / 2 - 1, '#a88838');
  disc(g, cx, cy, w / 2 - 4, '#c8a850');
  rect(g, cx - 1, cy - w / 2 + 4, 2, 5, '#6a4e1a');
  rect(g, cx - 3, cy - 1, 6, 2, '#3a2a0c');
  rect(g, cx - w / 2 + 3, cy - 4, 2, 2, '#f2e0a0');
}

function drawBowl(g: G, o: BObj): void {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const r = Math.floor(o.w / 2);
  shadow(g, o.x, o.y, o.w, o.h, 0.5);
  const st = o.style ?? 0;
  if (st === 3) {
    disc(g, cx, cy, r, '#cdbf9a');
    for (let i = 0; i < 70; i++) {
      const a = hash(i, 1, 8) * Math.PI * 2;
      const rr = Math.sqrt(hash(i, 2, 8)) * (r - 3);
      rect(g, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1, 1, i % 3 ? '#f0e8d0' : '#9a8c68');
    }
    return;
  }
  disc(g, cx, cy, r, '#14100c');
  disc(g, cx, cy, r - 1, st === 2 ? '#6a6a60' : st === 4 ? '#7a6a48' : '#8a5e38');
  disc(g, cx, cy, r - 3, '#2a1c10');
  const food = (o.food ?? 0) > 0;
  if (st === 4) disc(g, cx, cy, r - 4, '#26404a');
  else if (food || st === 1) disc(g, cx, cy, r - 4, st === 0 ? '#d8c88c' : st === 2 ? '#7a5030' : '#cdbf9a');
  else disc(g, cx, cy, r - 4, '#3a2a1a');
  if (food && st !== 4) for (let i = 0; i < 10; i++) rect(g, cx - r + 5 + hash(i, 3, 8) * (r * 2 - 10), cy - r + 5 + hash(i, 4, 8) * (r * 2 - 10), 1, 1, '#f4ecd0');
  rect(g, cx - r + 3, cy - 2, 2, 1, '#c89a64');
}

function drawDoc(g: G, o: BObj, hot: boolean): void {
  const { x, y, w, h } = o;
  shadow(g, x, y, w, h, 0.4);
  const st = o.style ?? 0;
  rect(g, x, y, w, h, st === 2 ? '#bcae84' : st === 1 ? '#c2b080' : '#d6c898');
  frame(g, x, y, w, h, st === 2 ? '#6a5e40' : '#8a7a54');
  rect(g, x + 1, y + 1, w - 2, 1, '#eadcae');
  if (o.doc?.map) {
    sketch(g, x + 4, y + 4, w - 8, h - 8, o.id);
    rect(g, x + w - 12, y + h - 8, 8, 3, '#8a2a1c');
  } else {
    for (let j = 6; j < h - 4; j += 4) rect(g, x + 4, y + j, Math.floor((w - 10) * (0.4 + hash(j, o.id, 2) * 0.55)), 1, j < 8 ? RED : '#5a4e3c');
    if (o.doc?.gives === 'intel') disc(g, x + w - 8, y + h - 7, 3, '#8a2a1c');
  }
  if (hot) frame(g, x - 1, y - 1, w + 2, h + 2, '#d8a850');
}

function sketch(g: G, x: number, y: number, w: number, h: number, seed: number): void {
  g.fillStyle = '#6a5e48';
  let cx = x + 3;
  let cy = y + Math.floor(h / 2);
  for (let i = 0; i < 40 && cx < x + w - 3; i++) {
    const r = hash(i, seed, 3);
    if (r < 0.5) cx += 2;
    else if (r < 0.75 && cy > y + 3) cy -= 2;
    else if (cy < y + h - 4) cy += 2;
    g.fillRect(cx, cy, 2, 2);
  }
}

function drawItem(g: G, o: BObj, lifted: boolean): void {
  const bm = ITEM_ART[o.item!];
  const ox = o.x + Math.floor((o.w - bm.w) / 2);
  const oy = o.y + Math.floor((o.h - bm.h) / 2);
  if (lifted) {
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(ox + 3, oy + 4, bm.w, bm.h);
    icon(g, bm, ox, oy - 1);
  } else {
    g.fillStyle = 'rgba(0,0,0,0.38)';
    g.fillRect(ox + 1, oy + 2, bm.w - 1, bm.h - 2);
    icon(g, bm, ox, oy);
  }
}

function drawLock(g: G, o: BObj, b: Bench): void {
  const host = o.heldBy !== undefined ? byId(b, o.heldBy) : undefined;
  const rx = o.rattle ? Math.round(Math.sin(o.rattle * 60) * 1.5) : 0;
  const x = o.x + rx;
  const { y, w, h } = o;
  const open = !o.locked;
  if (o.style === 1) {
    shadow(g, x, y, w, h, 0.5);
    rect(g, x + 2, y + (open ? 0 : 3), 1, 5, '#8c9082');
    rect(g, x + w - 3, y + (open ? 0 : 3), 1, 5, '#8c9082');
    rect(g, x + 2, y + (open ? -1 : 2), w - 4, 1, '#8c9082');
    rect(g, x, y + 7, w, h - 7, '#a88838');
    frame(g, x, y + 7, w, h - 7, '#2a1c08');
    rect(g, x + 1, y + 8, w - 2, 1, '#e0c070');
    rect(g, x + w / 2 - 1, y + 10, 2, 3, '#1a1006');
    rect(g, x + w / 2, y + 13, 1, 2, '#1a1006');
    return;
  }
  const hx = host ? host.x : x;
  void hx;
  shadow(g, x, y, w, h, 0.4);
  rect(g, x, y, w, h, open ? '#5a4a22' : '#a88838');
  frame(g, x, y, w, h, '#1f1608');
  rect(g, x + 1, y + 1, w - 2, 1, open ? '#7a6a3a' : '#e0c070');
  disc(g, x + w / 2, y + 4, 1, '#0a0602');
  rect(g, x + w / 2, y + 5, 1, 4, '#0a0602');
}

function drawWheel(g: G, o: BObj): void {
  const { x, y, w, h } = o;
  rect(g, x, y, w, h, '#14160f');
  rect(g, x + 1, y + 1, w - 2, h - 2, '#6a6e62');
  g.save();
  g.beginPath();
  g.rect(x + 2, y + 2, w - 4, h - 4);
  g.clip();
  rect(g, x + 2, y + 2, w - 4, h - 4, '#c8c0a0');
  const v = o.v ?? 0;
  const off = Math.round((o.t ?? 0) * 9);
  for (const d of [-1, 0, 1]) {
    const dv = (v + d + 10) % 10;
    const ty = y + Math.floor(h / 2) - 3 + d * 9 + off;
    const tx = x + Math.floor(w / 2) - 2;
    drawText(g, String(dv), tx, ty, d === 0 ? INK : '#8a7a58', 1);
  }
  g.restore();
  rect(g, x + 2, y + 2, w - 4, 4, 'rgba(0,0,0,0.3)');
  rect(g, x + 2, y + h - 6, w - 4, 4, 'rgba(0,0,0,0.3)');
  rect(g, x - 1, y + Math.floor(h / 2) - 1, 2, 2, RED);
  rect(g, x + w - 1, y + Math.floor(h / 2) - 1, 2, 2, RED);
}

function drawDial(g: G, o: BObj, b: Bench): void {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  shadow(g, o.x, o.y, o.w, o.h, 0.4);
  disc(g, cx, cy, 26, '#0a0c08');
  disc(g, cx, cy, 25, '#586048');
  ring(g, cx, cy, 24, '#7a8468');
  const v = o.v ?? 0.5;
  for (let i = 0; i <= 20; i++) {
    const a = -Math.PI / 2 + (i / 20 - 0.5) * 4.7;
    const r0 = i % 5 === 0 ? 17 : 20;
    for (let r = r0; r <= 23; r++) rect(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1, 1, '#1a1e14');
  }
  [0.16, 0.5, 0.84].forEach((s, i) => {
    const a = -Math.PI / 2 + (s - 0.5) * 4.7;
    const lit = stationAt(v) === i;
    disc(g, cx + Math.cos(a) * 21, cy + Math.sin(a) * 21, 1, lit ? '#f2d68a' : '#3a4030');
    if (lit) ring(g, cx + Math.cos(a) * 21, cy + Math.sin(a) * 21, 3, 'rgba(242,214,138,0.55)');
  });
  disc(g, cx, cy, 11, '#14160f');
  disc(g, cx, cy, 10, '#2a2e22');
  const a = -Math.PI / 2 + (v - 0.5) * 4.7;
  for (let r = 2; r <= 10; r++) rect(g, cx + Math.cos(a) * r - (r > 6 ? 0 : 0), cy + Math.sin(a) * r, 2, 2, '#e8e0c8');
  disc(g, cx, cy, 2, '#8c9082');
  if (b.heard) {
    const tw = textWidth(b.heard, 1) + 6;
    rect(g, cx - tw / 2, o.y + o.h + 6, tw, 11, '#0a1208');
    frame(g, cx - tw / 2, o.y + o.h + 6, tw, 11, '#3a4a2c');
    drawText(g, b.heard, cx - tw / 2 + 3, o.y + o.h + 8, '#9ad870', 1);
  }
}

function drawCrank(g: G, o: BObj): void {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const a = o.v ?? 0;
  shadow(g, o.x, o.y, o.w, o.h, 0.5);
  disc(g, cx, cy, 16, '#0e0c08');
  disc(g, cx, cy, 15, '#4a3a22');
  disc(g, cx, cy, 11, '#6a5232');
  ring(g, cx, cy, 11, '#2a1c0c');
  for (let i = 0; i < 2; i++) {
    const aa = a + i * Math.PI;
    for (let r = 2; r <= 15; r++) rect(g, cx + Math.cos(aa) * r, cy + Math.sin(aa) * r, 2, 2, '#2a1c0c');
  }
  const hx = cx + Math.cos(a) * 14;
  const hy = cy + Math.sin(a) * 14;
  disc(g, hx, hy, 3, '#0e0c08');
  disc(g, hx, hy, 2, '#c8a050');
  disc(g, cx, cy, 3, '#1a1208');
  disc(g, cx, cy, 1, '#a88838');
}

function drawBucket(g: G, o: BObj, b: Bench): void {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const d = b.depth ?? 0;
  const r = Math.round(10 - d * 3.5);
  disc(g, cx + 1, cy + 2, r, 'rgba(0,0,0,0.55)');
  const dim = 1 - d * 0.6;
  const c = (n: number, m: number, k: number): string => `rgb(${Math.floor(n * dim)},${Math.floor(m * dim)},${Math.floor(k * dim)})`;
  disc(g, cx, cy, r, c(26, 16, 8));
  disc(g, cx, cy, r - 1, c(106, 74, 40));
  disc(g, cx, cy, r - 3, d > 0.94 ? '#1c2c34' : c(18, 12, 8));
  if (b.hasKey && d > 0.5 && d < 0.98) rect(g, cx - 2, cy - 1, 4, 2, '#c8a850');
  rect(g, cx - r + 1, cy - 1, 2, 2, c(200, 160, 80));
  const crank = b.objs.find((q) => q.type === 'crank');
  if (crank) {
    const rx = crank.x + crank.w / 2;
    const ry = crank.y + crank.h / 2;
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sag = Math.sin(t * Math.PI) * 3 * (1 - d);
      rect(g, rx + (cx - rx) * t, ry + (cy - ry) * t + sag, 1, 1, i % 4 < 2 ? '#a89060' : '#6a5a38');
    }
  }
}

function drawPlate(g: G, o: BObj, b: Bench): void {
  const { x, y, w, h } = o;
  shadow(g, x, y, w, h, 0.5);
  const st = o.style ?? 0;
  if (st === 3) {
    const n = Math.max(3, Math.floor(w / 11));
    const bw = w / n;
    for (let i = 0; i < n; i++) {
      const bx = x + i * bw;
      rect(g, bx, y, bw, h, i % 2 ? '#5c3e26' : '#6a4830');
      for (let k = 0; k < 14; k++) rect(g, bx + 1 + hash(k, i, 3) * (bw - 3), y + hash(k, i, 4) * h, 1, 3, '#3a2414');
      rect(g, bx, y, 1, h, '#2a180c');
      rect(g, bx + 1, y, 1, h, '#7c5a3a');
      disc(g, bx + bw / 2, y + 4, 1, '#14100a');
      disc(g, bx + bw / 2, y + h - 5, 1, '#14100a');
    }
    frame(g, x, y, w, h, '#1c1008');
    return;
  }
  if (st === 2) {
    rect(g, x, y, w, h, '#4a5240');
    for (let i = 0; i < 20; i++) rect(g, x + hash(i, 1, 6) * w, y + hash(i, 2, 6) * h, 3, 1, '#5c6650');
    frame(g, x, y, w, h, '#12160e');
    for (const [ax, ay] of [[4, 4], [w - 6, 4], [4, h - 6], [w - 6, h - 6]] as const) {
      disc(g, x + ax + 1, y + ay + 1, 2, '#8c9082');
      rect(g, x + ax, y + ay + 1, 3, 1, '#1a1c16');
    }
    rect(g, x + w - 12, y + h / 2 - 4, 4, 8, '#1a1c16');
    return;
  }
  rect(g, x, y, w, h, '#3c3c36');
  for (let i = 0; i < 50; i++) rect(g, x + hash(i, 1, 7) * w, y + hash(i, 2, 7) * h, 3, 1, i % 2 ? '#4c4c44' : '#26261f');
  frame(g, x, y, w, h, '#101010');
  for (let i = 0; i < 3; i++) {
    const rr = 12 - i * 3;
    ring(g, x + w / 2, y + h / 2, rr, i % 2 ? '#26261f' : '#58584e');
  }
  disc(g, x + w / 2, y + h / 2, 3, '#26261f');
  if (b.t >= 0) rect(g, x + w - 12, y + 4, 4, 2, '#7a3a1c');
}

function drawWire(g: G, o: BObj, b: Bench): void {
  if (o.clipped) {
    rect(g, o.x, o.y, 3, 2, '#8a8470');
    rect(g, o.x + o.w - 3, o.y + 1, 3, 2, '#8a8470');
    return;
  }
  const pulse = (Math.sin(b.t * 5) + 1) / 2;
  for (let i = 0; i < o.w; i++) {
    const sag = Math.round(Math.sin((i / o.w) * Math.PI) * 1);
    rect(g, o.x + i, o.y + 1 + sag, 1, 1, i % 6 === 0 ? '#fff6d8' : '#e8e0c8');
    rect(g, o.x + i, o.y + 2 + sag, 1, 1, 'rgba(0,0,0,0.6)');
  }
  rect(g, o.x + o.w / 2, o.y - 1, 1, 1, pulse > 0.5 ? '#fff6d8' : '#c8c0a8');
}

// ---------------------------------------------------------------- pack strip

function drawStrip(g: G, state: SimState, b: Bench): void {
  const y0 = tableH(b);
  rect(g, 0, y0, b.w, STRIP, '#150e09');
  rect(g, 0, y0, b.w, 1, '#4b2616');
  for (let i = 0; i < b.w; i += 4) rect(g, i, y0 + 1, 2, 1, '#241810');
  const carrying = b.drag && byId(b, b.drag.id).item !== undefined;
  const over = !!b.drag && b.cursor.y >= y0;
  if (carrying || (b.drag && ['bowl', 'doc'].includes(byId(b, b.drag.id).type))) {
    const pulse = 0.5 + 0.5 * Math.sin(b.t * 7);
    frame(g, 0, y0, b.w, STRIP, over ? '#d8a850' : pulse > 0.5 ? '#6a4a22' : '#4b2616');
  }
  drawText(g, 'PACK', 4, y0 + 7, '#a39578', 1);
  let x = 36;
  for (const kind of ITEM_ORDER) {
    const n = count(state.player, kind);
    if (n <= 0) continue;
    if (x + 24 > b.w - 4) break;
    icon(g, ITEM_ART[kind], x, y0 + 2);
    if (n > 1) drawText(g, String(n), x + 15, y0 + 11, '#e6d8b8', 1, '#120a07');
    x += 24;
  }
}

// ---------------------------------------------------------------- main

function drawObj(g: G, o: BObj, b: Bench, state: SimState): void {
  const held = b.drag?.id === o.id;
  switch (o.type) {
    case 'deco': drawDeco(g, o, b); break;
    case 'cavity': drawCavity(g, o, b); break;
    case 'drawer': drawDrawer(g, o, b); break;
    case 'lid': drawLid(g, o, b); break;
    case 'cloth': drawCloth(g, o); break;
    case 'papers': drawPapers(g, o); break;
    case 'jar': drawJar(g, o); break;
    case 'weight': drawWeight(g, o); break;
    case 'bowl': drawBowl(g, o); break;
    case 'doc': drawDoc(g, o, false); break;
    case 'item': drawItem(g, o, held); break;
    case 'lock': drawLock(g, o, b); break;
    case 'wheel': drawWheel(g, o); break;
    case 'dial': drawDial(g, o, b); break;
    case 'crank': drawCrank(g, o); break;
    case 'bucket': drawBucket(g, o, b); break;
    case 'plate': drawPlate(g, o, b); break;
    case 'wire': drawWire(g, o, b); break;
  }
  void state;
}

let dark: HTMLCanvasElement | null = null;

function darkness(w: number, h: number, cx: number, cy: number, lit: boolean, flicker: number): HTMLCanvasElement {
  if (!dark || dark.width !== w || dark.height !== h) {
    dark = document.createElement('canvas');
    dark.width = w;
    dark.height = h;
  }
  const d = dark.getContext('2d')!;
  d.globalCompositeOperation = 'source-over';
  d.clearRect(0, 0, w, h);
  d.fillStyle = lit ? 'rgba(4,2,1,0.66)' : 'rgba(4,2,1,0.9)';
  d.fillRect(0, 0, w, h);
  d.globalCompositeOperation = 'destination-out';
  const R = (lit ? 112 : 34) + flicker;
  const rings = 8;
  for (let i = 0; i < rings; i++) {
    d.fillStyle = `rgba(0,0,0,${lit ? 0.17 : 0.3})`;
    d.beginPath();
    d.arc(cx, cy, R * (1 - i / rings), 0, Math.PI * 2);
    d.fill();
  }
  d.globalCompositeOperation = 'source-over';
  return dark;
}

function nearestThreat(state: SimState): number {
  let best = Infinity;
  for (const e of state.map.enemies) {
    if (e.state === 'dead') continue;
    const d = Math.hypot(e.x - state.player.x, e.y - state.player.y);
    if (d < best) best = d;
  }
  return best;
}

function drawRead(g: G, state: SimState, b: Bench, ox: number, oy: number, touch: boolean): void {
  const r = b.read;
  if (!r) return;
  const o = byId(b, r.id);
  const doc = o.doc;
  if (!doc) return;
  g.fillStyle = 'rgba(4,2,1,0.72)';
  g.fillRect(ox, oy, b.w, b.h);
  const pw = READ_PAGE.w;
  const ph = READ_PAGE.h;
  const px = ox + Math.floor((b.w - pw) / 2);
  const py = oy + Math.floor((b.h - ph) / 2) - 4;
  g.fillStyle = 'rgba(0,0,0,0.5)';
  g.fillRect(px + 3, py + 3, pw, ph);
  g.drawImage(cached(pw, ph, 0x51 + (r.back ? 7 : 0) + doc.title.length), px, py);
  const maxChars = Math.floor((pw - 20) / 6);
  if (!r.back) {
    drawDisplay(g, doc.title, px + 10, py + 8, { scale: 1, color: RED, shadow: null, align: 'left' });
    g.fillStyle = 'rgba(138,42,28,0.55)';
    g.fillRect(px + 10, py + 22, Math.min(pw - 20, 6 * doc.title.length + 20), 1);
  }
  let y = py + (r.back ? 12 : 28);
  if (doc.map && !r.back) {
    const mk = doc.mark;
    const lvl = state.levels[mk?.level ?? state.map.level]!;
    sketchMap(g, lvl, px + 10, y, pw - 20, 36, mk ? { x: mk.x, y: mk.y } : undefined);
    y += 40;
    const lv = mk ? `THIS LEVEL: ${mk.level === 0 ? 'UPPER' : 'LOWER'} TUNNELS` : '';
    if (lv) drawText(g, lv, px + 10, y, INK, 1);
    y += 10;
  }
  const lines = r.back ? doc.back : doc.front;
  for (const raw of lines) {
    for (const line of raw === '' ? [''] : wrapText(raw, maxChars)) {
      if (y > py + ph - 22) break;
      const big = r.back && /^[0-9 ]{3,}$/.test(line);
      if (big) drawText(g, line.split('').join(' '), px + 10, y, RED, 2);
      else drawText(g, line, px + 10, y, INK, 1);
      y += big ? 16 : 10;
    }
  }
  const hint = touch ? 'TAP: TURN OVER' : 'CLICK: TURN OVER   E: BACK';
  drawText(g, hint, px + pw - textWidth(hint, 1) - 8, py + ph - 12, PENCIL, 1);
}

export function drawBench(g: G, w: number, h: number, state: SimState, now: number, touch: boolean): void {
  const b = state.bench;
  if (!b) return;
  const { x: ox, y: oy } = benchOrigin(w, h, b);
  g.fillStyle = '#080403';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < Math.floor((w * h) / 60); i++) rect(g, hash(i, 1, 70) * w, hash(i, 2, 70) * h, 1, 1, '#120b07');
  g.save();
  g.translate(ox, oy);
  g.beginPath();
  g.rect(0, 0, b.w, b.h);
  g.clip();
  const th = tableH(b);
  rect(g, 0, 0, b.w, b.h, '#1a0f09');
  drawStrip(g, state, b);
  g.save();
  g.beginPath();
  g.rect(0, 0, b.w, b.h);
  g.clip();
  const order = [...b.objs].sort((p, q) => p.z - q.z || p.id - q.id);
  for (const o of order) {
    if (o.hidden || o.taken) continue;
    if (o.type === 'item' || o.type === 'doc' || o.type === 'bowl') {
      const covered = o.inside === undefined && isCovered(b, o) && !(b.drag?.id === o.id);
      if (covered && o.type !== 'bowl') continue;
      if (covered && o.type === 'bowl') continue;
    }
    if (o.inside !== undefined) {
      const dr = byId(b, o.inside);
      g.save();
      g.beginPath();
      g.rect(dr.x - 1, dr.hy, dr.w + 2, 300);
      g.clip();
      drawObj(g, o, b, state);
      g.restore();
      continue;
    }
    drawObj(g, o, b, state);
  }
  g.restore();
  void th;
  const cr = closeRect(b);
  rect(g, cr.x, cr.y, cr.w, cr.h, '#1a0f09');
  frame(g, cr.x, cr.y, cr.w, cr.h, '#6a4a2c');
  drawText(g, 'X', cr.x + Math.floor((CLOSE_BTN.w - 5) / 2) + 1, cr.y + 3, '#d3c3a2', 1);
  g.restore();

  const flick = Math.sin(now * 0.011) * 1.4 + Math.sin(now * 0.0047) * 1.2;
  const cx = ox + b.cursor.x;
  const cy = oy + b.cursor.y;
  g.drawImage(darkness(w, h, cx, cy, state.player.flashlightOn, state.reducedMotion ? 0 : flick), 0, 0);

  drawRead(g, state, b, ox, oy, touch);

  const threat = nearestThreat(state);
  if (threat < 9) {
    const k = Math.min(1, (9 - threat) / 7);
    const pulse = state.reducedMotion ? 1 : 0.75 + 0.25 * Math.sin(now * 0.008 * (1 + k * 1.5));
    const edge = Math.floor(6 + k * 14);
    for (let i = 0; i < edge; i += 2) {
      g.fillStyle = `rgba(110,18,10,${(0.34 * k * pulse * (1 - i / edge)).toFixed(3)})`;
      g.fillRect(i, i, w - i * 2, 2);
      g.fillRect(i, h - i - 2, w - i * 2, 2);
      g.fillRect(i, i, 2, h - i * 2);
      g.fillRect(w - i - 2, i, 2, h - i * 2);
    }
  }

  if (!touch) {
    const snip = b.cut !== null;
    const bm = b.drag ? HAND_GRAB : snip ? HAND_SNIP : HAND_OPEN;
    const hx = Math.round(cx - 3);
    const hy = Math.round(cy - 2);
    g.fillStyle = 'rgba(0,0,0,0.4)';
    for (let j = 0; j < bm.h; j++) for (let i = 0; i < bm.w; i++) if (bm.px[j * bm.w + i]) g.fillRect(hx + i + 1, hy + j + 2, 1, 1);
    icon(g, bm, hx, hy);
  }
}
