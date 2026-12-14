/**
 * Hand-picked palette. Cu Chi laterite runs from near-black umber through
 * brick red to a dusty orange; everything else is a small supporting cast.
 */
export const PAL = {
  void: '#0a0605',
  // laterite ramp, dark to light
  lat0: '#1d0f0a',
  lat1: '#31180f',
  lat2: '#4b2616',
  lat3: '#6a351e',
  lat4: '#8a4627',
  lat5: '#a9602f',
  lat6: '#c8803f',
  // wet / mossy patches
  wet0: '#241a16',
  wet1: '#352a22',
  moss0: '#2c3322',
  moss1: '#454d30',
  // roots
  root0: '#4a3320',
  root1: '#745037',
  root2: '#a07c55',
  // support timber
  wood0: '#2b1b10',
  wood1: '#4a2f1a',
  wood2: '#6f4a28',
  wood3: '#92683a',
  // gear
  steel0: '#1b1c1a',
  steel1: '#34362f',
  steel2: '#585c50',
  steel3: '#8c9082',
  canvas0: '#2f3322',
  canvas1: '#48502f',
  canvas2: '#667143',
  skin0: '#6b3b26',
  skin1: '#94583a',
  skin2: '#bd7f55',
  skin3: '#d9a074',
  lens: '#ffe9a0',
  lensRim: '#d6b45c',
  // UI
  amber: '#d8a850',
  amberDim: '#8a6a34',
  lantern: '#f2d68a',
  bone: '#d3c3a2',
  rust: '#7a3a22',
  blood: '#8a2a1c',
  wire: '#e8e0c8',
  text: '#e6d8b8',
  textDim: '#a39578',
  textShadow: '#120a07',
  panel: 'rgba(16,9,6,0.78)',
  panelEdge: '#4b2616',
  olive: '#667143',
  oliveDark: '#2f3322',
} as const;

export function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export function shade(hex: string, factor: number): string {
  const [r, g, b] = hexRgb(hex);
  const f = Math.max(0, Math.min(1, factor));
  return `rgb(${(r * f) | 0},${(g * f) | 0},${(b * f) | 0})`;
}
