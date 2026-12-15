import { BRIEF_SHOTS, type BriefFrame } from '../game/cutscene';
import { CHAR_W, drawText, drawTextOutlined, GLYPH_H, textWidth, wrapText } from './font';
import { PAL } from './palette';

type G = CanvasRenderingContext2D;

export interface SubtitleLayout {
  w: number;
  portrait: boolean;
  /** Picture rect inside the buffer, and the letterbox bar height. */
  dy: number;
  dh: number;
  bar: number;
  /** Text scale (1 or 2). */
  sc: number;
}

/**
 * Briefing subtitle: a flat dark band, a speaker tag, shadowed text and a block cursor that follows the typing.
 */
export function drawSubtitle(g: G, frame: BriefFrame, L: SubtitleLayout, speaker = 'GENERAL'): void {
  if (frame.full.length === 0 || frame.t <= 0.5) return;
  const { w, portrait, dy, dh, bar, sc } = L;
  const padX = 8 * sc;
  const maxChars = Math.max(16, Math.floor((w - padX * 2) / (CHAR_W * sc)));
  const lines = wrapText(frame.full, maxChars);
  const lh = (GLYPH_H + 5) * sc;
  const tagH = 9 * sc;
  const boxH = lines.length * lh + tagH + 8 * sc;
  const boxY = portrait ? dy + dh + 8 * sc : dy + dh - bar - boxH - 2;

  g.fillStyle = 'rgba(6,4,3,0.78)';
  g.fillRect(0, boxY, w, boxH);
  g.fillStyle = 'rgba(138,70,39,0.9)';
  g.fillRect(0, boxY, w, 1);

  // speaker tag, with a small marker that pulses while the line is being spoken
  const tagY = boxY + 4 * sc;
  g.fillStyle = PAL.amber;
  g.fillRect(padX, tagY + 1, 2 * sc, (GLYPH_H - 2) * sc);
  drawText(g, speaker, padX + 4 * sc, tagY, PAL.amber, 1, PAL.textShadow);
  const lineNo = `${frame.lineIdx + 1}/${BRIEF_SHOTS.length}`;
  drawText(g, lineNo, w - padX - textWidth(lineNo, 1), tagY, PAL.textDim, 1, PAL.textShadow);

  const textY = tagY + tagH;
  let left = frame.typed.length;
  let cursorX = padX;
  let cursorY = textY;
  lines.forEach((ln, i) => {
    const shown = ln.slice(0, Math.max(0, Math.min(ln.length, left)));
    const y = textY + i * lh;
    if (shown.length > 0) {
      drawTextOutlined(g, shown, padX, y, PAL.text, sc, PAL.textShadow);
      cursorX = padX + textWidth(shown, sc) + 2 * sc;
      cursorY = y;
    }
    left -= ln.length + 1;
  });
  if (frame.speaking || Math.floor(frame.t * 2) % 2 === 0) {
    g.fillStyle = PAL.amber;
    g.globalAlpha = frame.speaking ? 0.9 : 0.55;
    g.fillRect(cursorX, cursorY + (GLYPH_H - 2) * sc, 4 * sc, 2 * sc);
    g.globalAlpha = 1;
  }
}
