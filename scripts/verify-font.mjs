/**
 * Rasterises the full font into a specimen PNG (no dependencies) and checks
 * the rasterised pixels back against the glyph table, so a drawText bug cannot hide.
 * Run after `npm test` (which builds /tmp/tunnel-rats-test).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

const font = await import(pathToFileURL('/tmp/tunnel-rats-test/render/font.mjs').href);
const { glyphOf, glyphAscii, GLYPH_W, GLYPH_H, LINE_HEIGHT, drawText, textWidth, glyphPositions } = font;

const lines = [
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  '0123456789 .,:;!?\'"-_+=/%()<>*',
  'TUNNEL RATS NINE ON LINE',
  'WASD CRAWL  MOUSE LOOK  F LIGHT',
];
const scale = 4;
const pad = 8;
const W = Math.max(...lines.map((l) => textWidth(l, scale))) + pad * 2;
const H = lines.length * LINE_HEIGHT * scale + pad * 2;
const rgba = new Uint8Array(W * H * 4);
for (let i = 0; i < W * H; i++) rgba.set([18, 10, 7, 255], i * 4);
const ctx = {
  fillStyle: '#e6d8b8',
  fillRect(x, y, w, h) {
    if (this.fillStyle !== '#e6d8b8') return;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) rgba.set([230, 216, 184, 255], (yy * W + xx) * 4);
  },
};
lines.forEach((l, i) => drawText(ctx, l, pad, pad + i * LINE_HEIGHT * scale, '#e6d8b8', scale));

// Read every glyph back out of the raster and compare with the table.
let bad = null;
lines.forEach((l, li) => {
  const pos = glyphPositions(l);
  [...l].forEach((ch, ci) => {
    if (ch === ' ') return;
    const g = glyphOf(ch) ?? glyphOf('?');
    let hi = 0;
    for (const row of g) for (let c = 0; c < GLYPH_W; c++) if ((row >> (GLYPH_W - 1 - c)) & 1) hi = Math.max(hi, c);
    for (let r = 0; r < GLYPH_H; r++) {
      for (let c = 0; c <= hi; c++) {
        const x = pad + (pos.xs[ci] + c) * scale + 1;
        const y = pad + li * LINE_HEIGHT * scale + r * scale + 1;
        const on = rgba[(y * W + x) * 4] > 100;
        if (on !== Boolean((g[r] >> (GLYPH_W - 1 - c)) & 1)) bad = bad ?? `${ch} r${r} c${c}`;
      }
    }
  });
});
if (bad) {
  console.error('raster mismatch at', bad);
  process.exit(1);
}
const expectedN = ['##..##.', '###.##.', '######.', '##.###.', '##..##.', '##..##.', '##..##.'].join('\n');
if (glyphAscii('N') !== expectedN) {
  console.error('N glyph mismatch\n' + glyphAscii('N'));
  process.exit(1);
}

function crc32(buf) {
  let c;
  let crc = 0xffffffff;
  for (const b of buf) {
    c = (crc ^ b) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 4 + 1)] = 0;
  Buffer.from(rgba.buffer, y * W * 4, W * 4).copy(raw, y * (W * 4 + 1) + 1);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;
ihdr[9] = 6;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0)),
]);
mkdirSync('/opt/cursor/artifacts', { recursive: true });
writeFileSync('/opt/cursor/artifacts/font-specimen.png', png);
console.log('font raster matches glyph table; specimen written');
