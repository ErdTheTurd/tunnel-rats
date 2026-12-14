export const TICK_HZ = 60;
export const DT = 1 / TICK_HZ;
/** Clamp spiral after long frames (tab switch, hitch). */
export const MAX_FRAME_DT = 0.05;

/** Internal pixel buffer for crisp retro look. */
export const VIEW_W = 320;
export const VIEW_H = 200;

export const MOVE_SPEED = 0.72;
export const STRAFE_SPEED = 0.5;
export const TURN_SPEED = 1.35;
/** Radians of yaw per pixel of mouse movement. */
export const MOUSE_SENS = 0.0019;
/** Radians of yaw per CSS pixel of touch drag. */
export const TOUCH_LOOK_SENS = 0.0042;
/** Pitch is a y-shear, so keep the range small. */
export const PITCH_LIMIT = 0.3;
export const PITCH_SENS_RATIO = 0.75;

/** Eye height above the local floor (world units; wall cells are 1 wide). */
export const EYE_HEIGHT = 0.25;

export const PLAYER_RADIUS = 0.18;
export const FLASHLIGHT_RANGE = 9.5;
export const DARK_RANGE = 3.0;
export const FOV = Math.PI / 2.55;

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
