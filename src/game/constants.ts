export const TICK_HZ = 60;
export const DT = 1 / TICK_HZ;
/** Clamp spiral after long frames (tab switch, hitch). */
export const MAX_FRAME_DT = 0.05;

/** Internal pixel buffer for crisp retro look. */
export const VIEW_W = 320;
export const VIEW_H = 200;

export const MOVE_SPEED = 1.35;
export const STRAFE_SPEED = 0.95;
export const TURN_SPEED = 1.85;
export const MOUSE_SENS = 0.0022;
export const TOUCH_LOOK_SENS = 0.0035;

export const PLAYER_RADIUS = 0.18;
export const FLASHLIGHT_RANGE = 8.5;
export const DARK_RANGE = 2.6;
export const FOV = Math.PI / 2.75;

export const PISTOL_COOLDOWN = 0.85;
export const PISTOL_AMMO_START = 6;
export const TRAP_DAMAGE = 0.45;
export const LISTEN_TRIGGER_DIST = 3.2;

export const SAVE_KEY = 'tunnel_rats_save_v1';
export const SAVE_BACKUP_KEY = 'tunnel_rats_save_v1_bak';
export const SAVE_CORRUPT_KEY = 'tunnel_rats_save_v1_corrupt';
export const MUTE_KEY = 'tunnel_rats_muted_v1';

/** Current schema. Future unknown versions must still load known fields. */
export const SAVE_VERSION = 1;
