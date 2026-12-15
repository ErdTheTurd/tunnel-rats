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
/** Radians of yaw per pixel of mouse movement (about 1.6 screen px per mouse px at 1280x800, like Red Hot). */
export const MOUSE_SENS = 0.0018;
/** Radians of yaw per CSS pixel of touch drag. */
export const TOUCH_LOOK_SENS = 0.0042;
/** Pitch is a y-shear, so keep the range small. */
export const PITCH_LIMIT = 0.38;
export const PITCH_SENS_RATIO = 1;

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
export const VOLUME_KEY = 'tunnel_rats_volume_v1';

/** Current schema. Future unknown versions must still load known fields. */
export const SAVE_VERSION = 1;

/** Stances: 0 crawl, 1 crouch, 2 stand. */
export const STANCE_EYE = [0.25, 0.38, 0.52] as const;
export const STANCE_SPEED = [0.72, 0.88, 1.02] as const;
/** Floor-to-ceiling clearance needed to hold each stance (eye + headroom). */
export const STANCE_CLEARANCE = [0.4, 0.56, 0.78] as const;
/** Noise radius (tunnel steps) at full speed and when creeping, per stance. */
export const STANCE_NOISE_LOUD = [4.5, 6, 8] as const;
export const STANCE_NOISE_SOFT = [1.8, 2.6, 3.6] as const;
export const JUMP_VELOCITY = 1.7;
export const JUMP_GRAVITY = 3.6;
/** Highest step (world units) walked up without jumping. */
export const STEP_HEIGHT = 0.16;
/** Steepest floor rise per unit of ground walked. Floors are drawn smooth, so this is a gentle ramp, never a wall. */
export const MAX_SLOPE = 0.9;

export const BRIEF_CPS = 26;
export const BRIEF_LEAD_IN = 1.4;
export const BRIEF_LEAD_OUT = 1.4;
export const DESCENT_DURATION = 9.2;
export const DESCENT_CLICK = 7.7;
export const SKIP_GRACE = 0.4;
