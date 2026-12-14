/**
 * Rasterize "TUNNEL RATS NINE ON LINE" and dump each letter's pixels.
 * Fails if N is not the 4-wide stem+diagonal pattern.
 */
import { pathToFileURL } from 'node:url';
import { writeFileSync, mkdirSync } from 'node:fs';
import { PNG } from 'pngjs';

const font = await import(pathToFileURL('/tmp/tunnel-rats-test/render/font.mjs').href);
const { glyphOf, glyphAscii, GLYPH_W, GLYPH_H, GLYPH_ADVANCE, drawText, textWidth } = font;

const expectedN = ['#...#', '##..#', '#.#.#', '#..##', '#...#'].join('\n');
const actualN = glyphAscii('N');
if (actualN !== expectedN) {
  console.error('N glyph mismatch\nexpected:\n' + expectedN + '\ngot:\n' + actualN);
  process.exit(1);
}

const test = 'TUNNEL RATS NINE ON LINE';
console.log('--- glyph table check ---');
for (const ch of ['N', 'M', 'W', 'X', 'H']) {
  console.log(ch + ':\n' + glyphAscii(ch) + '\n');
}

// Software raster into PNG (no DOM)
const scale = 4;
const pad = 8;
const w = textWidth(test, scale) + pad * 2;
const h = GLYPH_H * scale + pad * 2;
const png = new PNG({ width: w, height: h });
png.data.fill(16);
const ink = [232, 200, 120];

let cx = pad;
for (const ch of test.toUpperCase()) {
  const g = glyphOf(ch) ?? glyphOf('?');
  for (let row = 0; row < GLYPH_H; row++) {
    const bits = g[row];
    for (let col = 0; col < GLYPH_W; col++) {
      if (bits & (1 << (GLYPH_W - 1 - col))) {
        for (let yy = 0; yy < scale; yy++) {
          for (let xx = 0; xx < scale; xx++) {
            const x = cx + col * scale + xx;
            const y = pad + row * scale + yy;
            const i = (y * w + x) * 4;
            png.data[i] = ink[0];
            png.data[i + 1] = ink[1];
            png.data[i + 2] = ink[2];
            png.data[i + 3] = 255;
          }
        }
      }
    }
  }
  // Sample this glyph's on-pixels into ascii
  if ('NMWX'.includes(ch) || ch === 'N') {
    /* per-char dump below */
  }
  cx += GLYPH_ADVANCE * scale;
}

mkdirSync('/opt/cursor/artifacts', { recursive: true });
writeFileSync('/opt/cursor/artifacts/font-test-string.png', PNG.sync.write(png));

// Dump sampled glyphs from the raster for N letters in TUNNEL / NINE / ON / LINE
function sampleGlyphAt(charIndex) {
  const ox = pad + charIndex * GLYPH_ADVANCE * scale;
  const rows = [];
  for (let row = 0; row < GLYPH_H; row++) {
    let line = '';
    for (let col = 0; col < GLYPH_W; col++) {
      let lit = 0;
      const x = ox + col * scale + (scale >> 1);
      const y = pad + row * scale + (scale >> 1);
      const i = (y * w + x) * 4;
      lit = png.data[i] + png.data[i + 1] + png.data[i + 2];
      line += lit > 200 ? '#' : '.';
    }
    rows.push(line);
  }
  return rows.join('\n');
}

const positions = [];
for (let i = 0; i < test.length; i++) {
  if (test[i].toUpperCase() === 'N') positions.push(i);
}
console.log('--- sampled N glyphs from raster "' + test + '" ---');
for (const i of positions) {
  const sampled = sampleGlyphAt(i);
  console.log('N at index', i, 'char context', test.slice(Math.max(0, i - 2), i + 3));
  console.log(sampled);
  if (sampled !== expectedN) {
    console.error('FAIL sampled N does not match expected');
    process.exit(1);
  }
}

// Ensure no sampled N equals X or M
const mAscii = glyphAscii('M');
const xAscii = glyphAscii('X');
checkDistinct('N', expectedN, 'M', mAscii);
checkDistinct('N', expectedN, 'X', xAscii);
checkDistinct('M', mAscii, 'W', glyphAscii('W'));
checkDistinct('W', glyphAscii('W'), 'X', xAscii);

function checkDistinct(a, aa, b, bb) {
  if (aa === bb) {
    console.error(`FAIL ${a} identical to ${b}`);
    process.exit(1);
  }
  console.log(`OK ${a} ≠ ${b}`);
}

void drawText;
console.log('OK font raster written to /opt/cursor/artifacts/font-test-string.png');
