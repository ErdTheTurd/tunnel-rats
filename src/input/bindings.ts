/**
 * Every keyboard binding the game reads, in one place. The input manager, the volume keys and the
 * controls card all use this table, so the card cannot drift from what the keys really do.
 */
export const KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA'],
  right: ['KeyD'],
  turnLeft: ['ArrowLeft'],
  turnRight: ['ArrowRight'],
  creep: ['ShiftLeft', 'ShiftRight'],
  crouch: ['KeyC', 'ControlLeft', 'ControlRight'],
  stand: ['KeyX'],
  jump: ['Space'],
  interact: ['KeyE'],
  light: ['KeyF'],
  fire: ['KeyR'],
  melee: ['KeyV'],
  shove: ['KeyG'],
  pour: ['KeyT'],
  map: ['KeyN'],
  book: ['KeyB'],
  packTab: ['KeyQ'],
  pack: ['Tab', 'KeyI'],
  packUse: ['Enter', 'Space', 'KeyE'],
  mute: ['KeyM'],
  volumeDown: ['Minus', 'NumpadSubtract'],
  volumeUp: ['Equal', 'NumpadAdd'],
  controls: ['KeyH', 'F1'],
  pause: ['KeyP'],
  start: ['Enter', 'Space'],
  cancel: ['Escape'],
  /** The tutorial prompt. */
  tutYes: ['KeyY'],
  tutNo: ['KeyN'],
} as const;

export type Action = keyof typeof KEYS;

export function isKey(code: string, action: Action): boolean {
  return (KEYS[action] as readonly string[]).includes(code);
}

/** Keys that never count as "any key" for skipping cutscenes. */
export const NON_SKIP: readonly Action[] = ['mute', 'volumeDown', 'volumeUp', 'controls', 'pause'];

const LABELS: Record<string, string> = {
  ArrowUp: 'UP',
  ArrowDown: 'DOWN',
  ArrowLeft: 'LEFT',
  ArrowRight: 'RIGHT',
  ShiftLeft: 'SHIFT',
  ShiftRight: 'SHIFT',
  ControlLeft: 'CTRL',
  ControlRight: 'CTRL',
  Space: 'SPACE',
  Tab: 'TAB',
  Enter: 'ENTER',
  Minus: '-',
  Equal: '=',
  NumpadSubtract: '-',
  NumpadAdd: '+',
  F1: 'F1',
};

export function codeLabel(code: string): string {
  if (LABELS[code]) return LABELS[code]!;
  if (code.startsWith('Key')) return code.slice(3);
  return code.toUpperCase();
}

/** The distinct key caps for an action, for display (Shift left and right collapse to one). */
export function keyCaps(action: Action, limit = 2): string[] {
  const out: string[] = [];
  for (const c of KEYS[action]) {
    const l = codeLabel(c);
    if (!out.includes(l)) out.push(l);
  }
  return out.slice(0, limit);
}
