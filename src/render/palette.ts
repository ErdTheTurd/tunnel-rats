/** Limited deliberate palette — earth, damp clay, lantern amber, muted olive. */
export const PAL = {
  void: '#0a0806',
  clay0: '#1a1510',
  clay1: '#2a2118',
  clay2: '#3d2e1f',
  clay3: '#5a4330',
  damp: '#2c3428',
  olive: '#4a5240',
  oliveDark: '#2e3428',
  amber: '#c4a35a',
  amberDim: '#8a7038',
  lantern: '#e8c878',
  bone: '#c8b89a',
  rust: '#6b3a28',
  blood: '#5c2018',
  wire: '#d8d0b8',
  text: '#d2c4a8',
  textDim: '#8a7e68',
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
