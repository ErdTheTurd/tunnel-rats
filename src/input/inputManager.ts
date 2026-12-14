import { MOUSE_SENS, PITCH_SENS_RATIO, TOUCH_LOOK_SENS } from '../game/constants';
import type { InputFrame } from '../game/types';

/** A single event bigger than this is the browser's lock-engage jump, not a hand. */
const MOVE_SPIKE = 400;

export const PACK_COLS = 4;

export class InputManager {
  private keys = new Set<string>();
  private yawAccum = 0;
  private pitchAccum = 0;
  private stickX = 0;
  private stickY = 0;
  private flashlightPressed = false;
  private firePressed = false;
  private interactPressed = false;
  private jumpPressed = false;
  private stanceDownPressed = false;
  private stanceUpPressed = false;
  private startPressed = false;
  private skipPressed = false;
  private mutePressed = false;
  private meleePressed = false;
  private shovePressed = false;
  private inventoryPressed = false;
  private menuNav = 0;
  private menuPick = -1;
  /** True while the pack is open: movement keys steer the selection and Enter or Space uses the item. */
  packOpen = false;
  /** Maps a screen point to a pack slot (or -1); set by the game once the renderer exists. */
  packHit: ((clientX: number, clientY: number) => number) | null = null;
  private pointerLocked = false;
  /** Pointer lock was refused or is unsupported (e.g. sandboxed iframe): plain hover turns the view. */
  private lockUnavailable = false;
  private hoverValid = false;
  private lookPointer: number | null = null;
  private lastX = 0;
  private lastY = 0;
  touchEnabled = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private root: HTMLElement,
  ) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerdown', () => {
      this.skipPressed = true;
    });
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointerleave', () => {
      this.hoverValid = false;
    });
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', this.onLockChange);
    document.addEventListener('pointerlockerror', () => {
      this.lockUnavailable = true;
      this.hoverValid = false;
    });

    this.setupTouch();
    this.detectTouch();
    window.addEventListener('resize', () => this.detectTouch());
  }

  get locked(): boolean {
    return this.pointerLocked;
  }

  /** Fallback look with no button held, because pointer lock can't be had. */
  get hoverLook(): boolean {
    return this.lockUnavailable && !this.pointerLocked;
  }

  private requestLock(): void {
    if (this.pointerLocked) return;
    if (typeof this.canvas.requestPointerLock !== 'function') {
      this.lockUnavailable = true;
      return;
    }
    try {
      const r = this.canvas.requestPointerLock() as unknown;
      if (r && typeof (r as Promise<void>).catch === 'function') {
        (r as Promise<void>).catch(() => {
          this.lockUnavailable = true;
          this.hoverValid = false;
        });
      }
    } catch {
      this.lockUnavailable = true;
    }
  }

  private setTouch(on: boolean): void {
    this.touchEnabled = on;
    const el = document.getElementById('touch-controls');
    if (el) {
      el.classList.toggle('hidden', !on);
      el.setAttribute('aria-hidden', on ? 'false' : 'true');
    }
  }

  private detectTouch(): void {
    if (window.matchMedia('(pointer: coarse)').matches) this.setTouch(true);
  }

  private setupTouch(): void {
    const stickZone = document.getElementById('stick-zone');
    const knob = document.getElementById('stick-knob');
    const base = document.getElementById('stick-base');
    if (stickZone && knob && base) {
      let activeId: number | null = null;
      const maxR = 36;
      const update = (cx: number, cy: number, clientX: number, clientY: number) => {
        let dx = clientX - cx;
        let dy = clientY - cy;
        const len = Math.hypot(dx, dy) || 1;
        if (len > maxR) {
          dx = (dx / len) * maxR;
          dy = (dy / len) * maxR;
        }
        this.stickX = dx / maxR;
        this.stickY = dy / maxR;
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
      };
      const reset = () => {
        this.stickX = 0;
        this.stickY = 0;
        knob.style.transform = 'translate(0,0)';
        activeId = null;
      };
      stickZone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        stickZone.setPointerCapture(e.pointerId);
        activeId = e.pointerId;
        const r = base.getBoundingClientRect();
        update(r.left + r.width / 2, r.top + r.height / 2, e.clientX, e.clientY);
      });
      stickZone.addEventListener('pointermove', (e) => {
        if (activeId !== e.pointerId) return;
        const r = base.getBoundingClientRect();
        update(r.left + r.width / 2, r.top + r.height / 2, e.clientX, e.clientY);
      });
      stickZone.addEventListener('pointerup', reset);
      stickZone.addEventListener('pointercancel', reset);
    }

    const bind = (id: string, fn: () => void) => {
      document.getElementById(id)?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        fn();
      });
    };
    bind('btn-light', () => {
      this.flashlightPressed = true;
    });
    bind('btn-fire', () => {
      this.firePressed = true;
    });
    bind('btn-clip', () => {
      this.interactPressed = true;
    });
    bind('btn-jump', () => {
      this.jumpPressed = true;
    });
    bind('btn-up', () => {
      this.stanceUpPressed = true;
    });
    bind('btn-down', () => {
      this.stanceDownPressed = true;
    });
    bind('btn-pack', () => {
      this.inventoryPressed = true;
    });
    const melee = document.getElementById('btn-melee');
    if (melee) {
      let timer: number | null = null;
      let held = false;
      melee.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        held = false;
        if (timer !== null) window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          held = true;
          this.shovePressed = true;
          navigator.vibrate?.(12);
        }, 380);
      });
      const release = (): void => {
        if (timer === null) return;
        window.clearTimeout(timer);
        timer = null;
        if (!held) this.meleePressed = true;
      };
      melee.addEventListener('pointerup', release);
      melee.addEventListener('pointercancel', () => {
        if (timer !== null) window.clearTimeout(timer);
        timer = null;
      });
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    if (e.code !== 'KeyM') this.skipPressed = true;
    this.keys.add(e.code);
    if (e.code === 'Tab' || e.code === 'KeyI') this.inventoryPressed = true;
    if (this.packOpen) {
      const nav = this.packNav(e.code);
      if (nav) this.menuNav = nav;
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') this.interactPressed = true;
      return;
    }
    if (e.code === 'KeyF') this.flashlightPressed = true;
    if (e.code === 'KeyE') this.interactPressed = true;
    if (e.code === 'KeyV') this.meleePressed = true;
    if (e.code === 'KeyG') this.shovePressed = true;
    if (e.code === 'KeyM') this.mutePressed = true;
    if (e.code === 'Enter' || e.code === 'Space') this.startPressed = true;
    if (e.code === 'KeyR') this.firePressed = true;
    if (e.code === 'Space') this.jumpPressed = true;
    if (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') this.stanceDownPressed = true;
    if (e.code === 'KeyX') this.stanceUpPressed = true;
  };

  private packNav(code: string): number {
    if (code === 'ArrowLeft' || code === 'KeyA') return -1;
    if (code === 'ArrowRight' || code === 'KeyD') return 1;
    if (code === 'ArrowUp' || code === 'KeyW') return -PACK_COLS;
    if (code === 'ArrowDown' || code === 'KeyS') return PACK_COLS;
    return 0;
  }

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.packOpen) {
      const hit = this.packHit ? this.packHit(e.clientX, e.clientY) : -1;
      if (hit >= 0) this.menuPick = hit;
      return;
    }
    this.startPressed = true;
    if (e.pointerType === 'mouse') {
      this.requestLock();
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      return;
    }
    this.setTouch(true);
    if (this.lookPointer === null) {
      this.lookPointer = e.pointerId;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.canvas.setPointerCapture(e.pointerId);
    }
  };

  /**
   * Mouse look, as in Red Hot: every mousemove adds its raw movementX/Y to an accumulator that the
   * game drains once per rendered frame. No smoothing, no acceleration; the OS curve is left alone.
   */
  private onMouseMove = (e: MouseEvent): void => {
    if (this.pointerLocked) {
      if (Math.abs(e.movementX) < MOVE_SPIKE && Math.abs(e.movementY) < MOVE_SPIKE) this.applyMouse(e.movementX || 0, e.movementY || 0);
    } else if (this.lockUnavailable && e.target === this.canvas) {
      if (this.hoverValid) this.applyMouse(e.clientX - this.lastX, e.clientY - this.lastY);
      this.hoverValid = true;
    }
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' || this.lookPointer !== e.pointerId) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.yawAccum += dx * TOUCH_LOOK_SENS;
    this.pitchAccum += -dy * TOUCH_LOOK_SENS * PITCH_SENS_RATIO;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse' && this.lookPointer === e.pointerId) this.lookPointer = null;
  };

  private applyMouse(dx: number, dy: number): void {
    this.yawAccum += dx * MOUSE_SENS;
    this.pitchAccum += -dy * MOUSE_SENS * PITCH_SENS_RATIO;
  }

  private onLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    if (this.pointerLocked) this.lockUnavailable = false;
  };

  /** Look accumulated since the last call, in radians. The game applies it every rendered frame. */
  takeLook(): { yaw: number; pitch: number } {
    const look = { yaw: this.yawAccum, pitch: this.pitchAccum };
    this.yawAccum = 0;
    this.pitchAccum = 0;
    return look;
  }

  sample(): InputFrame {
    const k = this.keys;
    const forward = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - this.stickY;
    const strafe = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + this.stickX;
    const turn = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);

    // Shift: creep. Half speed makes a lot less noise.
    const creep = k.has('ShiftLeft') || k.has('ShiftRight') ? 0.5 : 1;
    const frame: InputFrame = {
      forward: clamp(forward, -1, 1) * creep,
      strafe: clamp(strafe, -1, 1) * creep,
      turn,
      lookDelta: this.yawAccum,
      pitchDelta: this.pitchAccum,
      flashlightPressed: this.flashlightPressed,
      firePressed: this.firePressed,
      interactPressed: this.interactPressed,
      jumpPressed: this.jumpPressed,
      stanceDownPressed: this.stanceDownPressed,
      stanceUpPressed: this.stanceUpPressed,
      startPressed: this.startPressed,
      skipPressed: this.skipPressed,
      mutePressed: this.mutePressed,
      meleePressed: this.meleePressed,
      shovePressed: this.shovePressed,
      inventoryPressed: this.inventoryPressed,
      menuNav: this.menuNav,
      menuPick: this.menuPick,
    };

    this.yawAccum = 0;
    this.pitchAccum = 0;
    this.flashlightPressed = false;
    this.firePressed = false;
    this.interactPressed = false;
    this.startPressed = false;
    this.skipPressed = false;
    this.jumpPressed = false;
    this.stanceDownPressed = false;
    this.stanceUpPressed = false;
    this.mutePressed = false;
    this.meleePressed = false;
    this.shovePressed = false;
    this.inventoryPressed = false;
    this.menuNav = 0;
    this.menuPick = -1;
    void this.root;
    return frame;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onLockChange);
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
