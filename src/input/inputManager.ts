import { MOUSE_SENS, PITCH_SENS_RATIO, TOUCH_LOOK_SENS } from '../game/constants';
import type { InputFrame } from '../game/types';
import { isKey, KEYS, NON_SKIP } from './bindings';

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
  private touchUse = false;
  private jumpPressed = false;
  private stanceDownPressed = false;
  private stanceUpPressed = false;
  private startPressed = false;
  private skipPressed = false;
  private mutePressed = false;
  private meleePressed = false;
  private shovePressed = false;
  private pourPressed = false;
  private mapPressed = false;
  private bookPressed = false;
  private menuTab = 0;
  private inventoryPressed = false;
  private controlsPressed = false;
  private pausePressed = false;
  private pauseSet = false;
  private clickPressed = false;
  private menuNav = 0;
  private menuPick = -1;
  /** True while the pack is open: movement keys steer the selection and Enter or Space uses the item. */
  packOpen = false;
  /** The general's drill is on screen: Y and N answer the prompt. */
  tutorialOpen = false;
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
  /** Converts a screen point to the top-down view's own units; set by the game once the renderer exists. */
  benchPoint: ((clientX: number, clientY: number) => { x: number; y: number } | null) | null = null;
  private benchOpen = false;
  private cancelPressed = false;
  private ptr = { x: 0, y: 0, down: false, pressed: false, released: false };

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

  /** The on-screen ? button. */
  pressControls(): void {
    this.controlsPressed = true;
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
      this.touchUse = true;
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
      document.getElementById('btn-clip')?.addEventListener(ev, () => {
        this.touchUse = false;
      });
    }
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
    if (e.code === 'Space' || e.code === 'Tab' || e.code === 'F1' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    if (!NON_SKIP.some((a) => isKey(e.code, a))) this.skipPressed = true;
    this.keys.add(e.code);
    if (isKey(e.code, 'controls')) this.controlsPressed = true;
    if (isKey(e.code, 'pause')) this.pausePressed = true;
    if (isKey(e.code, 'cancel') && (this.benchOpen || this.packOpen)) this.cancelPressed = true;
    if (isKey(e.code, 'pack')) this.inventoryPressed = true;
    if (isKey(e.code, 'map')) this.mapPressed = true;
    if (isKey(e.code, 'book')) this.bookPressed = true;
    if (this.packOpen) {
      const nav = this.packNav(e.code);
      if (nav) this.menuNav = nav;
      if (isKey(e.code, 'packUse')) this.interactPressed = true;
      if (isKey(e.code, 'packTab')) this.menuTab = 1;
      if (this.tutorialOpen && isKey(e.code, 'tutYes')) this.menuPick = 0;
      if (this.tutorialOpen && isKey(e.code, 'tutNo')) this.menuPick = 1;
      if (isKey(e.code, 'shove')) this.shovePressed = true;
      return;
    }
    if (isKey(e.code, 'pour')) this.pourPressed = true;
    if (isKey(e.code, 'light')) this.flashlightPressed = true;
    if (isKey(e.code, 'interact')) this.interactPressed = true;
    if (isKey(e.code, 'melee')) this.meleePressed = true;
    if (isKey(e.code, 'shove')) this.shovePressed = true;
    if (isKey(e.code, 'mute')) this.mutePressed = true;
    if (isKey(e.code, 'start')) this.startPressed = true;
    if (isKey(e.code, 'fire')) this.firePressed = true;
    if (isKey(e.code, 'jump')) this.jumpPressed = true;
    if (isKey(e.code, 'crouch')) this.stanceDownPressed = true;
    if (isKey(e.code, 'stand')) this.stanceUpPressed = true;
  };

  private packNav(code: string): number {
    if (isKey(code, 'left') || isKey(code, 'turnLeft')) return -1;
    if (isKey(code, 'right') || isKey(code, 'turnRight')) return 1;
    if (isKey(code, 'forward')) return -PACK_COLS;
    if (isKey(code, 'back')) return PACK_COLS;
    return 0;
  }

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  /** The top-down view is open: the mouse is free, so look and pointer lock stand down. */
  setBench(open: boolean): void {
    if (open === this.benchOpen) return;
    this.benchOpen = open;
    this.hoverValid = false;
    this.yawAccum = 0;
    this.pitchAccum = 0;
    this.lookPointer = null;
    this.ptr.down = false;
    this.ptr.pressed = false;
    this.ptr.released = false;
    if (open) {
      if (document.pointerLockElement) document.exitPointerLock();
      this.stickX = 0;
      this.stickY = 0;
    }
    const el = document.getElementById('touch-controls');
    if (el && this.touchEnabled) {
      el.classList.toggle('hidden', open);
      el.setAttribute('aria-hidden', open ? 'true' : 'false');
    }
  }

  private trackBench(e: PointerEvent, kind: 'down' | 'move' | 'up'): void {
    this.ptr.x = e.clientX;
    this.ptr.y = e.clientY;
    if (kind === 'down') {
      if (e.button === 2) {
        this.cancelPressed = true;
        return;
      }
      this.ptr.down = true;
      this.ptr.pressed = true;
      this.canvas.setPointerCapture?.(e.pointerId);
    } else if (kind === 'up' && this.ptr.down) {
      this.ptr.down = false;
      this.ptr.released = true;
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.clickPressed = true;
    if (this.benchOpen) {
      if (e.pointerType !== 'mouse') this.setTouch(true);
      this.trackBench(e, 'down');
      return;
    }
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
    if (this.benchOpen) {
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      return;
    }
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
    if (this.benchOpen) {
      this.trackBench(e, 'move');
      return;
    }
    if (e.pointerType === 'mouse' || this.lookPointer !== e.pointerId) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.yawAccum += dx * TOUCH_LOOK_SENS;
    this.pitchAccum += -dy * TOUCH_LOOK_SENS * PITCH_SENS_RATIO;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.benchOpen) {
      this.trackBench(e, 'up');
      return;
    }
    if (e.pointerType !== 'mouse' && this.lookPointer === e.pointerId) this.lookPointer = null;
  };

  private applyMouse(dx: number, dy: number): void {
    this.yawAccum += dx * MOUSE_SENS;
    this.pitchAccum += -dy * MOUSE_SENS * PITCH_SENS_RATIO;
  }

  private onLockChange = (): void => {
    const was = this.pointerLocked;
    this.pointerLocked = document.pointerLockElement === this.canvas;
    if (this.pointerLocked) this.lockUnavailable = false;
    else if (was && !this.benchOpen) this.pauseSet = true;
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
    const down = (a: keyof typeof KEYS): boolean => KEYS[a].some((c) => k.has(c));
    const forward = (down('forward') ? 1 : 0) - (down('back') ? 1 : 0) - this.stickY;
    const strafe = (down('right') ? 1 : 0) - (down('left') ? 1 : 0) + this.stickX;
    const turn = (down('turnRight') ? 1 : 0) - (down('turnLeft') ? 1 : 0);

    // Shift: creep. Half speed makes a lot less noise.
    const creep = down('creep') ? 0.5 : 1;
    const frame: InputFrame = {
      forward: clamp(forward, -1, 1) * creep,
      strafe: clamp(strafe, -1, 1) * creep,
      turn,
      lookDelta: this.yawAccum,
      pitchDelta: this.pitchAccum,
      flashlightPressed: this.flashlightPressed,
      firePressed: this.firePressed,
      interactPressed: this.interactPressed,
      interactHeld: down('interact') || this.touchUse,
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
      menuTab: this.menuTab,
      pourPressed: this.pourPressed,
      mapPressed: this.mapPressed,
      bookPressed: this.bookPressed,
      controlsPressed: this.controlsPressed,
      pausePressed: this.pausePressed,
      pauseSet: this.pauseSet,
      clickPressed: this.clickPressed,
      cancelPressed: this.cancelPressed,
    };
    if (this.benchOpen && this.benchPoint) {
      const p = this.benchPoint(this.ptr.x, this.ptr.y);
      if (p) frame.pointer = { x: p.x, y: p.y, down: this.ptr.down, pressed: this.ptr.pressed, released: this.ptr.released };
    }
    this.ptr.pressed = false;
    this.ptr.released = false;
    this.cancelPressed = false;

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
    this.menuTab = 0;
    this.pourPressed = false;
    this.mapPressed = false;
    this.bookPressed = false;
    this.controlsPressed = false;
    this.pausePressed = false;
    this.pauseSet = false;
    this.clickPressed = false;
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
