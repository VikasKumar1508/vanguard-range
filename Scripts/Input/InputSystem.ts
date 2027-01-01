import type { InputFrame, UserSettings } from '../Core/types';

export class MultiTouchTracker {
  movePointerId: number | null = null;
  moveOriginX = 0;
  moveOriginY = 0;
  moveX = 0;
  moveZ = 0;
  joystickRadiusPx = 56;

  lookPointerId: number | null = null;
  lookLastX = 0;
  lookLastY = 0;
  lookDeltaX = 0;
  lookDeltaY = 0;

  firePointers = new Set<number>();
  adsPointers = new Set<number>();
  crouchToggled = false;
  pendingReload = false;
  pendingJump = false;
  pendingSwitchWeapon = false;
  pendingFirePress = false;
  pendingSkill = false;
  pendingFlip = false;
  pendingEmote = false;
  pendingMedkit = false;
  pendingVehicle = false;

  startMove(pointerId: number, x: number, y: number): boolean {
    if (this.movePointerId !== null) return false;
    this.movePointerId = pointerId;
    this.moveOriginX = x;
    this.moveOriginY = y;
    this.moveX = 0;
    this.moveZ = 0;
    return true;
  }

  updateMove(pointerId: number, x: number, y: number): { nx: number; ny: number } | null {
    if (this.movePointerId !== pointerId) return null;
    const dx = x - this.moveOriginX;
    const dy = y - this.moveOriginY;
    const dist = Math.hypot(dx, dy);
    const maxR = Math.max(24, this.joystickRadiusPx);
    const clamped = Math.min(dist, maxR);
    const scale = dist > 1e-4 ? clamped / dist : 0;
    const ox = dx * scale;
    const oy = dy * scale;
    const deadzone = 0.08;
    const mag = clamped / maxR;
    if (mag < deadzone) {
      this.moveX = 0;
      this.moveZ = 0;
    } else {
      this.moveX = ox / maxR;
      this.moveZ = -oy / maxR;
    }
    return { nx: ox, ny: oy };
  }

  endMove(pointerId: number): boolean {
    if (this.movePointerId !== pointerId) return false;
    this.movePointerId = null;
    this.moveX = 0;
    this.moveZ = 0;
    return true;
  }

  startLook(pointerId: number, x: number, y: number): boolean {
    if (this.lookPointerId !== null) return false;
    this.lookPointerId = pointerId;
    this.lookLastX = x;
    this.lookLastY = y;
    return true;
  }

  updateLook(pointerId: number, x: number, y: number): boolean {
    if (this.lookPointerId !== pointerId) return false;
    this.lookDeltaX += x - this.lookLastX;
    this.lookDeltaY += y - this.lookLastY;
    this.lookLastX = x;
    this.lookLastY = y;
    return true;
  }

  endLook(pointerId: number): boolean {
    if (this.lookPointerId !== pointerId) return false;
    this.lookPointerId = null;
    return true;
  }

  handlePointerCancelOrEnd(pointerId: number): void {
    this.endMove(pointerId);
    this.endLook(pointerId);
    this.firePointers.delete(pointerId);
    this.adsPointers.delete(pointerId);
  }

  resetAll(): void {
    this.movePointerId = null;
    this.moveX = 0;
    this.moveZ = 0;
    this.lookPointerId = null;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.firePointers.clear();
    this.adsPointers.clear();
    this.crouchToggled = false;
    this.pendingReload = false;
    this.pendingJump = false;
    this.pendingSwitchWeapon = false;
    this.pendingFirePress = false;
    this.pendingSkill = false;
    this.pendingFlip = false;
    this.pendingEmote = false;
    this.pendingMedkit = false;
    this.pendingVehicle = false;
  }
}

export interface InputBindings {
  joystickZone: HTMLElement;
  joystickKnob: HTMLElement;
  lookZone: HTMLElement;
  fireBtn: HTMLElement;
  adsBtn: HTMLElement;
  reloadBtn: HTMLElement;
  jumpBtn: HTMLElement;
  crouchBtn: HTMLElement;
  swapBtn: HTMLElement;
  skillBtn: HTMLElement;
  flipBtn: HTMLElement;
  emoteBtn: HTMLElement;
  medBtn: HTMLElement;
  vehicleBtn: HTMLElement;
  canvas: HTMLCanvasElement;
}

export class InputSystem {
  readonly tracker = new MultiTouchTracker();
  private readonly keys = new Set<string>();
  private settings: UserSettings;
  private bindings: InputBindings;
  private cleanups: Array<() => void> = [];
  private mouseFireHeld = false;
  private mouseAdsHeld = false;
  private mouseLookDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private active = false;
  private isCurrentlyAds = false;

  constructor(bindings: InputBindings, settings: UserSettings) {
    this.bindings = bindings;
    this.settings = settings;
    this.attach();
  }

  setSettings(settings: UserSettings): void {
    this.settings = settings;
  }

  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    if (!active) this.reset();
  }

  setAdsState(ads: boolean): void {
    this.isCurrentlyAds = ads;
  }

  private addDomListener<K extends keyof WindowEventMap>(
    target: Window,
    type: K,
    listener: (ev: WindowEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void;
  private addDomListener<K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    listener: (ev: HTMLElementEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void;
  private addDomListener(
    target: EventTarget,
    type: string,
    listener: EventListener,
    options?: AddEventListenerOptions,
  ): void {
    target.addEventListener(type, listener, options);
    this.cleanups.push(() => target.removeEventListener(type, listener, options));
  }

  private attach(): void {
    const b = this.bindings;

    this.addDomListener(b.joystickZone, 'pointerdown', (e) => {
      e.preventDefault();
      b.joystickZone.setPointerCapture?.(e.pointerId);
      if (this.tracker.startMove(e.pointerId, e.clientX, e.clientY)) {
        b.joystickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
      }
    });
    this.addDomListener(b.joystickZone, 'pointermove', (e) => {
      const offset = this.tracker.updateMove(e.pointerId, e.clientX, e.clientY);
      if (offset) {
        b.joystickKnob.style.transform = `translate3d(${offset.nx.toFixed(1)}px, ${offset.ny.toFixed(1)}px, 0px)`;
      }
    });
    const endJoy = (e: PointerEvent): void => {
      if (this.tracker.endMove(e.pointerId)) {
        b.joystickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
      }
    };
    this.addDomListener(b.joystickZone, 'pointerup', endJoy);
    this.addDomListener(b.joystickZone, 'pointercancel', endJoy);

    this.addDomListener(b.lookZone, 'pointerdown', (e) => {
      e.preventDefault();
      if (e.pointerType === 'mouse') {
        if (e.button === 0) {
          this.mouseLookDragging = true;
          this.lastMouseX = e.clientX;
          this.lastMouseY = e.clientY;
        }
        return;
      }
      b.lookZone.setPointerCapture?.(e.pointerId);
      this.tracker.startLook(e.pointerId, e.clientX, e.clientY);
    });
    this.addDomListener(b.lookZone, 'pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        if (this.mouseLookDragging && document.pointerLockElement !== b.canvas) {
          this.tracker.lookDeltaX += e.clientX - this.lastMouseX;
          this.tracker.lookDeltaY += e.clientY - this.lastMouseY;
          this.lastMouseX = e.clientX;
          this.lastMouseY = e.clientY;
        }
        return;
      }
      this.tracker.updateLook(e.pointerId, e.clientX, e.clientY);
    });
    const endLook = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse') {
        this.mouseLookDragging = false;
        return;
      }
      this.tracker.endLook(e.pointerId);
    };
    this.addDomListener(b.lookZone, 'pointerup', endLook);
    this.addDomListener(b.lookZone, 'pointercancel', endLook);

    this.addDomListener(b.fireBtn, 'pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      b.fireBtn.setPointerCapture?.(e.pointerId);
      this.tracker.firePointers.add(e.pointerId);
      this.tracker.pendingFirePress = true;
      this.tracker.startLook(e.pointerId, e.clientX, e.clientY);
      b.fireBtn.classList.add('is-active');
    });
    this.addDomListener(b.fireBtn, 'pointermove', (e) => {
      if (this.tracker.firePointers.has(e.pointerId)) {
        this.tracker.updateLook(e.pointerId, e.clientX, e.clientY);
      }
    });
    const endFire = (e: PointerEvent): void => {
      this.tracker.firePointers.delete(e.pointerId);
      this.tracker.endLook(e.pointerId);
      if (this.tracker.firePointers.size === 0) b.fireBtn.classList.remove('is-active');
    };
    this.addDomListener(b.fireBtn, 'pointerup', endFire);
    this.addDomListener(b.fireBtn, 'pointercancel', endFire);

    this.addDomListener(b.adsBtn, 'pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      b.adsBtn.setPointerCapture?.(e.pointerId);
      this.tracker.adsPointers.add(e.pointerId);
      b.adsBtn.classList.add('is-active');
    });
    const endAds = (e: PointerEvent): void => {
      this.tracker.adsPointers.delete(e.pointerId);
      if (this.tracker.adsPointers.size === 0) b.adsBtn.classList.remove('is-active');
    };
    this.addDomListener(b.adsBtn, 'pointerup', endAds);
    this.addDomListener(b.adsBtn, 'pointercancel', endAds);

    const bindTap = (el: HTMLElement, fn: () => void): void => {
      this.addDomListener(el, 'pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      });
    };

    bindTap(b.reloadBtn, () => { this.tracker.pendingReload = true; });
    bindTap(b.jumpBtn, () => { this.tracker.pendingJump = true; });
    bindTap(b.swapBtn, () => { this.tracker.pendingSwitchWeapon = true; });
    bindTap(b.skillBtn, () => { this.tracker.pendingSkill = true; });
    bindTap(b.flipBtn, () => { this.tracker.pendingFlip = true; });
    bindTap(b.emoteBtn, () => { this.tracker.pendingEmote = true; });
    bindTap(b.medBtn, () => { this.tracker.pendingMedkit = true; });
    bindTap(b.vehicleBtn, () => { this.tracker.pendingVehicle = true; });
    bindTap(b.crouchBtn, () => {
      this.tracker.crouchToggled = !this.tracker.crouchToggled;
      b.crouchBtn.classList.toggle('is-active', this.tracker.crouchToggled);
    });

    // Desktop keyboard & mouse fallback
    this.addDomListener(window, 'keydown', (e) => {
      if (!this.active) return;
      this.keys.add(e.code);
      if (e.code === 'Space') { e.preventDefault(); this.tracker.pendingJump = true; }
      else if (e.code === 'KeyR') this.tracker.pendingReload = true;
      else if (e.code === 'KeyC') {
        this.tracker.crouchToggled = !this.tracker.crouchToggled;
        b.crouchBtn.classList.toggle('is-active', this.tracker.crouchToggled);
      } else if (e.code === 'KeyQ' || e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
        this.tracker.pendingSwitchWeapon = true;
      } else if (e.code === 'KeyZ' || e.code === 'KeyU') this.tracker.pendingSkill = true;
      else if (e.code === 'KeyX') this.tracker.pendingFlip = true;
      else if (e.code === 'KeyG') this.tracker.pendingEmote = true;
      else if (e.code === 'KeyH') this.tracker.pendingMedkit = true;
      else if (e.code === 'KeyV') this.tracker.pendingVehicle = true;
    });
    this.addDomListener(window, 'keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.addDomListener(b.canvas, 'mousedown', (e) => {
      if (!this.active) return;
      if (document.pointerLockElement !== b.canvas) b.canvas.requestPointerLock?.();
      if (e.button === 0) {
        this.mouseFireHeld = true;
        this.tracker.pendingFirePress = true;
      } else if (e.button === 2) {
        this.mouseAdsHeld = true;
      }
    });
    this.addDomListener(window, 'mouseup', (e) => {
      if (e.button === 0) this.mouseFireHeld = false;
      if (e.button === 2) this.mouseAdsHeld = false;
    });
    this.addDomListener(b.canvas, 'contextmenu', (e) => e.preventDefault());
    this.addDomListener(window, 'mousemove', (e) => {
      if (!this.active) return;
      if (document.pointerLockElement === b.canvas) {
        this.tracker.lookDeltaX += e.movementX;
        this.tracker.lookDeltaY += e.movementY;
      }
    });

    this.addDomListener(window, 'blur', () => this.reset());
    this.addDomListener(window, 'resize', () => {
      this.tracker.endMove(this.tracker.movePointerId ?? -999);
      this.tracker.endLook(this.tracker.lookPointerId ?? -999);
      b.joystickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
    });
  }

  sample(): InputFrame {
    let moveX = this.tracker.moveX;
    let moveZ = this.tracker.moveZ;

    if (this.keys.has('KeyA')) moveX -= 1;
    if (this.keys.has('KeyD')) moveX += 1;
    if (this.keys.has('KeyW')) moveZ += 1;
    if (this.keys.has('KeyS')) moveZ -= 1;

    let keyYaw = 0;
    let keyPitch = 0;
    if (this.keys.has('ArrowLeft')) keyYaw -= 26;
    if (this.keys.has('ArrowRight')) keyYaw += 26;
    if (this.keys.has('ArrowUp')) keyPitch -= 16;
    if (this.keys.has('ArrowDown')) keyPitch += 16;

    const sensBase = 0.0042 * this.settings.lookSensitivity;
    const adsMult = this.isCurrentlyAds ? this.settings.adsSensitivityRatio : 1.0;
    const sens = sensBase * adsMult;
    const invert = this.settings.invertY ? -1 : 1;

    const lookDeltaYaw = (this.tracker.lookDeltaX + keyYaw) * sens;
    const lookDeltaPitch = (this.tracker.lookDeltaY + keyPitch) * sens * invert;
    this.tracker.lookDeltaX = 0;
    this.tracker.lookDeltaY = 0;

    const frame: InputFrame = {
      moveX: Math.max(-1, Math.min(1, moveX)),
      moveZ: Math.max(-1, Math.min(1, moveZ)),
      lookDeltaYaw,
      lookDeltaPitch,
      fireHeld: this.tracker.firePointers.size > 0 || this.mouseFireHeld || this.keys.has('KeyF'),
      firePressed: this.tracker.pendingFirePress,
      adsHeld: this.tracker.adsPointers.size > 0 || this.mouseAdsHeld || this.keys.has('KeyE'),
      reloadPressed: this.tracker.pendingReload,
      jumpPressed: this.tracker.pendingJump,
      crouchHeld: this.tracker.crouchToggled || this.keys.has('ControlLeft'),
      sprintHeld: this.keys.has('ShiftLeft') || moveZ > 0.85,
      switchWeaponPressed: this.tracker.pendingSwitchWeapon,
      skillPressed: this.tracker.pendingSkill,
      flipPressed: this.tracker.pendingFlip,
      emotePressed: this.tracker.pendingEmote,
      medkitPressed: this.tracker.pendingMedkit,
      vehicleTogglePressed: this.tracker.pendingVehicle,
    };

    this.tracker.pendingFirePress = false;
    this.tracker.pendingReload = false;
    this.tracker.pendingJump = false;
    this.tracker.pendingSwitchWeapon = false;
    this.tracker.pendingSkill = false;
    this.tracker.pendingFlip = false;
    this.tracker.pendingEmote = false;
    this.tracker.pendingMedkit = false;
    this.tracker.pendingVehicle = false;

    return frame;
  }

  reset(): void {
    this.tracker.resetAll();
    this.keys.clear();
    this.mouseFireHeld = false;
    this.mouseAdsHeld = false;
    this.mouseLookDragging = false;
    this.bindings.joystickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
    this.bindings.fireBtn.classList.remove('is-active');
    this.bindings.adsBtn.classList.remove('is-active');
    this.bindings.crouchBtn.classList.remove('is-active');
  }

  dispose(): void {
    this.reset();
    for (const fn of this.cleanups) fn();
    this.cleanups = [];
  }
}
