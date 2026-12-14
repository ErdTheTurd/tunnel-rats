import { MOUSE_SENS, TOUCH_LOOK_SENS } from '../game/constants';
import type { InputFrame } from '../game/types';

export class InputManager {
  private keys = new Set<string>();
  private lookAccum = 0;
  private turnTouch = 0;
  private stickX = 0;
  private stickY = 0;
  private flashlightPressed = false;
  private firePressed = false;
  private interactPressed = false;
  private startPressed = false;
  private mutePressed = false;
  private pointerLocked = false;
  private lookDragging = false;
  private lastLookX = 0;
  touchEnabled = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private root: HTMLElement,
  ) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('click', this.onCanvasClick);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', this.onLockChange);
    document.addEventListener('mousemove', this.onMouseMove);

    this.setupTouch();
    this.detectTouch();
    window.addEventListener('resize', () => this.detectTouch());
  }

  private detectTouch(): void {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const narrow = window.innerWidth <= 900;
    this.touchEnabled = coarse || narrow;
    const el = document.getElementById('touch-controls');
    if (el) {
      el.classList.toggle('hidden', !this.touchEnabled);
      el.setAttribute('aria-hidden', this.touchEnabled ? 'false' : 'true');
    }
  }

  private setupTouch(): void {
    const stickZone = document.getElementById('stick-zone');
    const knob = document.getElementById('stick-knob');
    const base = document.getElementById('stick-base');
    if (stickZone && knob && base) {
      let activeId: number | null = null;
      const maxR = 40;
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

    const btnLight = document.getElementById('btn-light');
    const btnFire = document.getElementById('btn-fire');
    const btnClip = document.getElementById('btn-clip');
    const btnLook = document.getElementById('btn-look');
    btnLight?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.flashlightPressed = true;
    });
    btnFire?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.firePressed = true;
    });
    btnClip?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.interactPressed = true;
    });

    // Look pad: hold LOOK and drag on canvas / look button area
    btnLook?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.lookDragging = true;
      this.lastLookX = e.clientX;
      btnLook.setPointerCapture(e.pointerId);
    });
    btnLook?.addEventListener('pointermove', (e) => {
      if (!this.lookDragging) return;
      const dx = e.clientX - this.lastLookX;
      this.lastLookX = e.clientX;
      this.lookAccum += dx * TOUCH_LOOK_SENS * 60;
    });
    btnLook?.addEventListener('pointerup', () => {
      this.lookDragging = false;
    });

    // Also allow look drag on right half of canvas for touch
    this.canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (!this.touchEnabled || e.pointerType === 'mouse') return;
        if (e.clientX > window.innerWidth * 0.45) {
          this.lookDragging = true;
          this.lastLookX = e.clientX;
          this.canvas.setPointerCapture(e.pointerId);
        } else {
          this.startPressed = true;
        }
      },
      { passive: false },
    );
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.lookDragging || e.pointerType === 'mouse') return;
      const dx = e.clientX - this.lastLookX;
      this.lastLookX = e.clientX;
      this.lookAccum += dx * TOUCH_LOOK_SENS * 60;
    });
    this.canvas.addEventListener('pointerup', () => {
      if (this.touchEnabled) this.lookDragging = false;
    });
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    this.keys.add(e.code);
    if (e.code === 'KeyF') this.flashlightPressed = true;
    if (e.code === 'KeyE') this.interactPressed = true;
    if (e.code === 'KeyM') this.mutePressed = true;
    if (e.code === 'Enter' || e.code === 'Space') this.startPressed = true;
    if (e.code === 'KeyR' || e.code === 'ControlLeft' || e.code === 'ControlRight') {
      this.firePressed = true;
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onCanvasClick = (): void => {
    this.startPressed = true;
    if (!this.touchEnabled) {
      this.canvas.requestPointerLock?.();
    }
  };

  private onLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    this.lookAccum += e.movementX * MOUSE_SENS * 60;
  };

  sample(): InputFrame {
    const forward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) -
      this.stickY;
    const strafe =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.stickX;
    const turn =
      (this.keys.has('KeyQ') ? -1 : 0) + (this.keys.has('KeyC') ? 1 : 0) + this.turnTouch;

    const frame: InputFrame = {
      forward: clamp(forward, -1, 1),
      strafe: clamp(strafe, -1, 1),
      turn: clamp(turn, -1, 1),
      lookDelta: this.lookAccum,
      flashlightPressed: this.flashlightPressed,
      firePressed: this.firePressed,
      interactPressed: this.interactPressed,
      startPressed: this.startPressed,
      mutePressed: this.mutePressed,
    };

    this.lookAccum = 0;
    this.flashlightPressed = false;
    this.firePressed = false;
    this.interactPressed = false;
    this.startPressed = false;
    this.mutePressed = false;
    this.turnTouch = 0;
    void this.root;
    return frame;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
