import { KEYS, codeLabel, type Action } from '../input/bindings';
import { mulberry32 } from '../game/rng';
import { DISPLAY_H, drawDisplay } from './display';
import { CHAR_W, drawText, drawTyped, textWidth, wrapText } from './font';
import { PAL } from './palette';

type G = CanvasRenderingContext2D;

const INK = '#2b241c';
const PENCIL = '#4a4036';
const RED = '#8a2a1c';
const PAPER = [196, 178, 138] as const;

interface Row {
  caps: string[];
  text: string;
}

/** The label of one real binding: code number `i` of an action. */
const L = (a: Action, i = 0): string => codeLabel(KEYS[a][i]!);
/** Every distinct label an action answers to. */
const ALL = (a: Action): string[] => [...new Set(KEYS[a].map(codeLabel))];

/** Rows for a keyboard and mouse. Every cap comes from the table the input code itself reads. */
function deskRows(): Row[] {
  return [
    { caps: [L('forward'), L('left'), L('back'), L('right')], text: 'CRAWL' },
    { caps: ['MOUSE'], text: 'LOOK' },
    { caps: [L('turnLeft'), L('turnRight')], text: 'TURN' },
    { caps: ALL('creep'), text: 'CREEP' },
    { caps: ALL('crouch'), text: 'CROUCH' },
    { caps: ALL('stand'), text: 'STAND UP' },
    { caps: ALL('jump'), text: 'JUMP' },
    { caps: ALL('interact'), text: 'USE' },
    { caps: ALL('interact'), text: 'HOLD: DIG OR BRUSH' },
    { caps: ALL('light'), text: 'LIGHT' },
    { caps: ALL('fire'), text: 'FIRE' },
    { caps: ALL('melee'), text: 'STRIKE' },
    { caps: ALL('shove'), text: 'SHOVE' },
    { caps: ALL('pack'), text: 'PACK' },
    { caps: ALL('packTab'), text: 'PACK: CRAFT TAB' },
    { caps: ALL('pour'), text: 'POUR WATER' },
    { caps: ALL('map'), text: 'HOLD MAP' },
    { caps: ALL('book'), text: 'FIELD MANUAL' },
    { caps: ALL('mute'), text: 'MUTE' },
    { caps: [L('volumeDown'), L('volumeUp')], text: 'VOLUME' },
    { caps: ALL('pause'), text: 'PAUSE' },
    { caps: ALL('controls'), text: 'CONTROLS' },
  ];
}

function touchRows(): Row[] {
  return [
    { caps: ['STICK'], text: 'CRAWL' },
    { caps: ['DRAG'], text: 'LOOK' },
    { caps: ['LIGHT'], text: 'LIGHT' },
    { caps: ['USE'], text: 'USE' },
    { caps: ['HOLD USE'], text: 'DIG OR BRUSH' },
    { caps: ['HIT'], text: 'STRIKE' },
    { caps: ['PACK'], text: 'ITEMS' },
    { caps: ['UP', 'DOWN'], text: 'STANCE' },
    { caps: ['JUMP'], text: 'JUMP' },
    { caps: ['FIRE'], text: 'FIRE' },
    { caps: ['?'], text: 'CONTROLS' },
    { caps: ['SOUND'], text: 'VOLUME' },
  ];
}

export function controlRows(touch: boolean): Row[] {
  return touch ? touchRows() : deskRows();
}

function notes(touch: boolean): string[] {
  const e = L('interact');
  return touch
    ? ['USE: HATCHES, WIRES, SEARCH.', 'HOLD USE AT A SIGN WITH A BRUSH, OR AT LOOSE CLAY WITH A SHOVEL.', 'TOOL OUT, USE: PROBE FOR A PIT UNDER LEAVES.', 'SEARCHING, DIGGING AND FIRING MAKE NOISE.']
    : [
        `${e}: USE (HATCHES, WIRES, SEARCH)`,
        `HOLD ${e} AT A SIGN WITH A BRUSH. 3 SIGNS, THEN IT BREAKS.`,
        `HOLD ${e} AT LOOSE CLAY, CAVE-INS AND MOUNDS WITH A SHOVEL.`,
        `KNIFE OR SHOVEL OUT, ${e}: PROBE FOR A PIT UNDER LEAVES.`,
        'HOLD E AT A DOWNED TEAMMATE TO REVIVE.',
        'SEARCHING, DIGGING AND FIRING MAKE NOISE.',
        'IN PACK: WASD MOVE, E USE.',
        `LOOK UP, HOLD ${e}: DIG TO THE SURFACE. TAP WALLS WITH ${e}: HOLLOW MEANS SOMETHING BEHIND.`,
        'WET HARD CLAY WITH A FILLED CANTEEN OR BUCKET, THEN DIG.',
        'MAP OPEN: A D MARK TYPE, E MARK, G ERASE, W S LEVEL.',
      ];
}

function noteLines(w: number, touch: boolean): string[] {
  return notes(touch).flatMap((n) => wrapText(n, Math.floor((w - 44) / CHAR_W)));
}

/** Card size for a buffer width. */
function cardSize(w: number, touch: boolean): { cw: number; ch: number } {
  const twoCol = w >= 280;
  const rows = controlRows(touch);
  const perCol = twoCol ? Math.ceil(rows.length / 2) : rows.length;
  const cw = Math.min(w - 8, twoCol ? 308 : w - 8);
  return { cw, ch: 36 + perCol * 11 + 8 + noteLines(cw, touch).length * 10 + 18 };
}

function capWidth(label: string): number {
  return textWidth(label, 1) + 5;
}

function drawCap(g: G, label: string, x: number, y: number): number {
  const cw = capWidth(label);
  g.fillStyle = INK;
  g.fillRect(x, y, cw, 1);
  g.fillRect(x, y, 1, 10);
  g.fillRect(x + cw - 1, y, 1, 10);
  g.fillRect(x, y + 9, cw, 1);
  g.fillStyle = '#7d6e55';
  g.fillRect(x + 1, y + 10, cw, 1);
  g.fillRect(x + cw, y + 1, 1, 10);
  drawText(g, label, x + 3, y + 1, INK, 1);
  return cw;
}

function paperTexture(g: G, w: number, h: number, rng: () => number): void {
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const edge = Math.min(x, y, w - 1 - x, h - 1 - y);
      const burn = edge < 6 ? (6 - edge) * 5 : 0;
      const grain = (rng() - 0.5) * 12 + (((x * 7 + y * 13) % 11) - 5) * 0.7;
      const i = (y * w + x) * 4;
      img.data[i] = PAPER[0] + grain - burn * 1.1;
      img.data[i + 1] = PAPER[1] + grain - burn * 1.3;
      img.data[i + 2] = PAPER[2] + grain - burn * 1.7;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

function ring(g: G, cx: number, cy: number, r: number, color: string, arc: number): void {
  g.fillStyle = color;
  for (let a = 0; a < Math.PI * 2 * arc; a += 0.04) {
    const wob = r + Math.sin(a * 5) * 0.6;
    g.fillRect(Math.round(cx + Math.cos(a) * wob), Math.round(cy + Math.sin(a) * wob), 1, 1);
  }
}

function drawPaper(w: number, h: number, touch: boolean): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d')!;
  const rng = mulberry32(0x7ac7 + w * 31 + h);
  paperTexture(g, w, h, rng);

  // torn top edge: a ragged strip knocked back to the dark
  g.clearRect(0, 0, w, 3);
  for (let x = 0; x < w; x++) {
    const depth = 1 + Math.floor(rng() * 3) + (x % 17 < 4 ? 1 : 0);
    g.clearRect(x, 0, 1, depth);
    g.fillStyle = '#a99a74';
    g.fillRect(x, depth, 1, 1);
  }

  // ruled lines, a red margin
  const pitch = 11;
  g.fillStyle = 'rgba(80,96,100,0.32)';
  for (let y = 44; y < h - 8; y += pitch) g.fillRect(8, y, w - 16, 1);
  g.fillStyle = 'rgba(138,42,28,0.55)';
  g.fillRect(14, 5, 1, h - 10);
  g.fillRect(16, 5, 1, h - 10);

  // punched holes
  for (const hy of [h * 0.2, h * 0.5, h * 0.8]) {
    const cy = Math.round(hy);
    g.fillStyle = '#120d09';
    g.fillRect(3, cy - 2, 5, 5);
    g.fillRect(2, cy - 1, 7, 3);
    g.fillStyle = '#8f7f5c';
    g.fillRect(2, cy + 3, 7, 1);
  }

  // fold crease and a thumbprint of grease
  g.fillStyle = 'rgba(70,52,30,0.28)';
  g.fillRect(0, Math.round(h * 0.52), w, 1);
  g.fillStyle = 'rgba(240,226,184,0.35)';
  g.fillRect(0, Math.round(h * 0.52) + 1, w, 1);
  g.fillStyle = 'rgba(70,52,30,0.18)';
  g.fillRect(Math.round(w * 0.62), 3, 1, h - 6);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(60,44,24,${0.05 + rng() * 0.07})`;
    const a = rng() * Math.PI * 2;
    g.fillRect(Math.round(w * 0.82 + Math.cos(a) * (6 + rng() * 9)), Math.round(h * 0.2 + Math.sin(a) * (4 + rng() * 6)), 2, 1);
  }

  // coffee ring and a couple of drips
  ring(g, w - 34, h - 26, 13, 'rgba(92,58,28,0.5)', 0.82);
  ring(g, w - 34, h - 26, 11, 'rgba(120,80,40,0.22)', 0.7);
  g.fillStyle = 'rgba(92,58,28,0.35)';
  g.fillRect(w - 24, h - 14, 1, 3);
  g.fillRect(w - 22, h - 13, 1, 2);

  // dog-ear
  g.clearRect(w - 14, h - 14, 14, 14);
  g.fillStyle = '#a89868';
  for (let i = 0; i < 13; i++) g.fillRect(w - 13 + i, h - 13 + (12 - i), 1, i + 1);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i < 14; i++) g.fillRect(w - 14 + i, h - 14 + (13 - i), 1, 1);

  // a strip of tape over the top
  g.fillStyle = 'rgba(214,196,130,0.78)';
  g.fillRect(Math.round(w * 0.42), 0, 30, 9);
  g.fillStyle = 'rgba(150,132,80,0.5)';
  g.fillRect(Math.round(w * 0.42), 8, 30, 1);
  for (let y = 1; y < 8; y += 2) g.fillRect(Math.round(w * 0.42) + 3, y, 1, 1);

  // heading in red pencil, then the rows in graphite
  drawTyped(g, touch ? 'CONTROLS (TOUCH)' : 'CONTROLS', 24, 11, RED, 17, 1);
  g.fillStyle = RED;
  for (let x = 24; x < 24 + 96; x++) g.fillRect(x, 10 + DISPLAY_H + 3 + (x % 9 < 4 ? 0 : 1), 1, 1);

  const rows = controlRows(touch);
  const twoCol = w >= 280;
  const perCol = twoCol ? Math.ceil(rows.length / 2) : rows.length;
  const colW = twoCol ? Math.floor((w - 28) / 2) : w - 24;
  const capW = 80;
  rows.forEach((row, i) => {
    const col = twoCol ? Math.floor(i / perCol) : 0;
    const r = twoCol ? i % perCol : i;
    const x = 22 + col * colW;
    const y = 34 + r * pitch;
    let cx = x;
    for (const cap of row.caps) {
      cx += drawCap(g, cap, cx, y) + 2;
    }
    const tx = x + capW;
    drawText(g, row.text, tx, y + 1, INK, 1);
  });
  const nl = noteLines(w, touch);
  nl.forEach((t, i) => drawText(g, t, 22, 34 + perCol * pitch + 8 + i * 10, RED, 1));
  return cv;
}

let cached: { key: string; cv: HTMLCanvasElement } | null = null;

/** Notebook page of bindings, dimming the game behind it. Pauses nothing itself: the sim does that. */
export function drawControlsCard(g: G, w: number, h: number, touch: boolean): void {
  g.fillStyle = 'rgba(6,3,2,0.78)';
  g.fillRect(0, 0, w, h);
  const { cw, ch } = cardSize(w, touch);
  const key = `${cw}x${ch}x${touch}`;
  if (!cached || cached.key !== key) cached = { key, cv: drawPaper(cw, ch, touch) };
  const x = Math.floor((w - cw) / 2);
  const y = Math.max(2, Math.floor((h - ch) / 2));
  g.fillStyle = 'rgba(0,0,0,0.5)';
  g.fillRect(x + 3, y + 3, cw, ch);
  g.drawImage(cached.cv, x, y);
  const msg = touch ? 'TAP: CLOSE' : 'H OR CLICK: CLOSE';
  drawText(g, msg, x + cw - textWidth(msg, 1) - 18, y + ch - 12, PENCIL, 1);
}

/** The pause plate. */
export function drawPause(g: G, w: number, h: number, touch: boolean): void {
  g.fillStyle = 'rgba(6,3,2,0.7)';
  g.fillRect(0, 0, w, h);
  const cy = Math.round(h * 0.38);
  drawDisplay(g, 'PAUSED', w / 2, cy, { scale: 2, color: PAL.lantern, shadow: PAL.textShadow, align: 'center' });
  const lines = touch
    ? ['TAP: RESUME', '?: CONTROLS']
    : [`CLICK OR ${L('pause')}: RESUME`, `${L('controls')}: CONTROLS`];
  lines.forEach((t, i) => {
    const tw = textWidth(t, 1);
    drawText(g, t, Math.round((w - tw) / 2), cy + 36 + i * 11, i === 1 ? PAL.amber : PAL.textDim, 1, PAL.textShadow);
  });
}

/** A small hint in the corner, for the first minute of a run. */
export function drawControlsHint(g: G, w: number, y: number, touch: boolean, alpha: number): void {
  const text = touch ? '? CONTROLS' : `${L('controls')}: CONTROLS`;
  g.globalAlpha = alpha;
  drawText(g, text, w - textWidth(text, 1) - 5, y, PAL.textDim, 1, PAL.textShadow);
  g.globalAlpha = 1;
}
