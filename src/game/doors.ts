import type { Door, SimState } from './types';

export const DOOR_REACH = 1.25;
/** How far off straight ahead a door can be and still count as the one you are facing (radians). */
export const DOOR_CONE = 1.0;

/** The door E would work. With `facing`, only one in front of you (or right at your feet) counts. */
export function doorTarget(state: SimState, facing: boolean): { door: Door; d: number } | null {
  const { player, map } = state;
  let best: Door | null = null;
  let bestD = DOOR_REACH;
  for (const door of map.doors) {
    if (door.hidden && !door.revealed) continue;
    if (door.slam) continue;
    const cx = door.x + 0.5;
    const cy = door.y + 0.5;
    const d = Math.hypot(player.x - cx, player.y - cy);
    if (d >= bestD) continue;
    if (facing && d > 0.7) {
      let da = Math.atan2(cy - player.y, cx - player.x) - player.angle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) > DOOR_CONE) continue;
    }
    best = door;
    bestD = d;
  }
  return best ? { door: best, d: bestD } : null;
}
