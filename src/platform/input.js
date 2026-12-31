// Unified keyboard/mouse, gamepad (standard mapping) and optional touch input.
import { clamp } from '../engine/math.js';
import {
  bindingLabel,
  cloneKeyBindings,
  DEFAULT_KEY_BINDINGS,
  focusBindingLabel,
  normalizeKeyBindings,
} from '../shared/key-bindings.js';
// Standard gamepad mapping (DualSense): 0 cross,1 circle,2 square,3 triangle,4 L1,5 R1,6 L2,7 R2,8 create,9 options,10 L3,11 R3,12-15 dpad
const PADMAP = {
  0: 'jump',
  1: 'crouch',
  2: 'reload',
  3: 'nextWeapon',
  4: 'grapple',
  5: 'melee',
  6: 'aim',
  7: 'fire',
  9: 'pause',
  10: 'sprint',
  11: 'grenade',
  12: 'grenade',
  13: 'slot4',
  14: 'prevWeapon',
  15: 'nextWeapon',
  8: 'score',
  17: 'confirm',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.listeners = [];
    this.state = {};
    this.prev = {};
    this.frameState = {};
    this.keys = {};
    this.mouseBtns = {};
    this.bindings = cloneKeyBindings();
    this.keyMap = {};
    this.mouseMap = {};
    this.pressedCodes = new Set();
    this.pressedMouseButtons = new Set();
    this._mapBindings();
    this.move = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.mx = 0;
    this.my = 0;
    this.wheel = 0;
    this.mouseSens = 0.0022;
    this.padSensX = 3.4;
    this.padSensY = 2.6;
    this.usingGamepad = false;
    /** @type {Pick<import('./touch-input.js').TouchInput, 'active' | 'sample'> | null} */
    this.touchInput = null;
    /** @type {Set<string> | undefined} */
    this.touchPressed = undefined;
    this.gamepadIndex = -1;
    this.padHoldTime = 0;
    this.pointerLocked = false;
    this.anyInput = false;
    this.lastPadButtons = [];
    this.onLockChange = null;
    this.onAnyInput = null;
    this.lastActive = performance.now();
    this.invertY = false;
    this.onDeviceChange = null;

    this._listen(window, 'keydown', (e) => {
      if (e.repeat) return;
      this.lastActive = performance.now();
      const a = this.keyMap[e.code];
      this.pressedCodes.add(e.code);
      this._syncKeys();
      if (a) this._setUsingGamepad(false);
      if (
        ['Space', 'ArrowUp', 'ArrowDown'].includes(e.code) ||
        (e.code === 'Tab' && this.pointerLocked)
      )
        e.preventDefault();
      this.anyInput = true;
    });
    this._listen(window, 'keyup', (e) => {
      this.pressedCodes.delete(e.code);
      this._syncKeys();
    });
    this._listen(document, 'visibilitychange', () => {
      if (document.hidden) {
        this.pressedCodes.clear();
        this.pressedMouseButtons.clear();
        this.keys = {};
        this.mouseBtns = {};
      }
    });
    this._listen(window, 'blur', () => {
      this.pressedCodes.clear();
      this.pressedMouseButtons.clear();
      this.keys = {};
      this.mouseBtns = {};
    });
    this.padState = {};
    this.padPrev = {};
    this._listen(document, 'mousemove', (e) => {
      if (!this.pointerLocked) return;
      let dx = e.movementX,
        dy = e.movementY;
      // guard against pointer-lock spikes
      if (Math.abs(dx) > 400) dx = 0;
      if (Math.abs(dy) > 400) dy = 0;
      this.mx += dx;
      this.my += dy;
      this._setUsingGamepad(false);
      this.lastActive = performance.now();
    });
    this._listen(document, 'mousedown', (e) => {
      this.pressedMouseButtons.add(e.button);
      this._syncMouseButtons();
      this._setUsingGamepad(false);
      this.anyInput = true;
      this.lastActive = performance.now();
      if (e.button === 1 || e.button === 3 || e.button === 4) e.preventDefault();
    });
    this._listen(document, 'mouseup', (e) => {
      this.pressedMouseButtons.delete(e.button);
      this._syncMouseButtons();
    });
    this._listen(document, 'contextmenu', (e) => e.preventDefault());
    this._listen(
      document,
      'wheel',
      (e) => {
        const step = Math.sign(e.deltaY);
        if (!step) return;
        this.wheel += step;
        this._setUsingGamepad(false);
      },
      { passive: true },
    );
    this._listen(document, 'pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      // A native desktop request can complete after switching into a touch session.
      if (this.pointerLocked && this.touchActive) this.exitLock();
      if (this.onLockChange) this.onLockChange(this.pointerLocked);
    });
    this._listen(window, 'gamepadconnected', (e) => {
      this.gamepadIndex = e.gamepad.index;
    });
  }

  _listen(target, event, handler, options) {
    target.addEventListener(event, handler, options);
    this.listeners.push(() => target.removeEventListener(event, handler, options));
  }
  _setUsingGamepad(usingGamepad) {
    if (this.usingGamepad === usingGamepad) return;
    this.usingGamepad = usingGamepad;
    this.onDeviceChange?.(usingGamepad);
  }
  _mapBindings() {
    this.keyMap = {};
    this.mouseMap = {};
    for (const [action, binding] of Object.entries(this.bindings)) {
      for (const code of binding.keys) this.keyMap[code] = action;
      for (const button of binding.mouse) this.mouseMap[button] = action;
    }
  }
  _syncKeys() {
    this.keys = {};
    for (const code of this.pressedCodes) {
      const action = this.keyMap[code];
      if (action) this.keys[action] = true;
    }
  }
  _syncMouseButtons() {
    this.mouseBtns = {};
    for (const button of this.pressedMouseButtons) {
      const action = this.mouseMap[button];
      if (action) this.mouseBtns[action] = true;
    }
  }
  getKeyBindings() {
    return cloneKeyBindings(this.bindings);
  }
  keyLabel(action) {
    if (action === 'block') return this.keyLabel('aim');
    if (action === 'slide') return this.keyLabel('crouch');
    if (action === 'focus') return focusBindingLabel((input) => this.keyLabel(input));
    return this.bindings[action] ? bindingLabel(action, this.bindings) : action;
  }
  setKeyBindings(bindings) {
    this.bindings = normalizeKeyBindings(bindings);
    this._mapBindings();
    this.pressedCodes.clear();
    this.pressedMouseButtons.clear();
    this.keys = {};
    this.mouseBtns = {};
    this.state = {};
    this.prev = {};
    return this.getKeyBindings();
  }
  updateBinding(action, device, value) {
    const current = this.bindings[action];
    if (!current) return null;
    for (const [otherAction, binding] of Object.entries(this.bindings)) {
      if (otherAction === action) continue;
      const conflict =
        device === 'key' ? binding.keys.includes(value) : binding.mouse.includes(value);
      if (conflict) return otherAction;
    }
    const next = this.getKeyBindings();
    const values = device === 'key' ? next[action].keys : next[action].mouse;
    values.splice(0, values.length, value);
    this.setKeyBindings(next);
    return null;
  }
  clearBinding(action, device) {
    if (!this.bindings[action]) return;
    const next = this.getKeyBindings();
    next[action][device === 'key' ? 'keys' : 'mouse'] = [];
    this.setKeyBindings(next);
  }
  resetKeyBindings() {
    this.setKeyBindings(DEFAULT_KEY_BINDINGS);
  }
  /** @param {typeof this.touchInput} touchInput */
  setTouchInput(touchInput) {
    this.touchInput = touchInput;
  }
  get touchActive() {
    return this.touchInput?.active ?? false;
  }
  dispose() {
    this.setTouchInput(null);
    this.exitLock();
    for (const remove of this.listeners) remove();
    this.listeners.length = 0;
    this.onLockChange = null;
    this.onDeviceChange = null;
  }

  // browsers refuse a new pointer lock for about a second after Esc released the last one, so a
  // failed request is retried until it takes or the game stops wanting it
  requestLock() {
    if (this.touchActive) return;
    this.wantLock = true;
    if (this.pointerLocked) return;
    const attempt = (opts) => {
      if (this.touchActive) return Promise.resolve();
      try {
        const p = this.canvas.requestPointerLock(opts);
        return p && p.catch ? p : Promise.resolve();
      } catch (err) {
        return Promise.reject(err);
      }
    };
    attempt({ unadjustedMovement: true })
      .catch(() => attempt())
      .catch(() => {
        clearTimeout(this._lockRetry);
        this._lockRetry = setTimeout(() => {
          if (this.wantLock && !this.pointerLocked) this.requestLock();
        }, 1200);
      });
  }
  exitLock() {
    this.wantLock = false;
    clearTimeout(this._lockRetry);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  _getPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    if (this.gamepadIndex >= 0 && pads[this.gamepadIndex]) return pads[this.gamepadIndex];
    for (const p of pads)
      if (p && p.connected) {
        this.gamepadIndex = p.index;
        return p;
      }
    return null;
  }

  update(dt) {
    // rotate button states
    this.prev = this.state;
    this.state = {};
    const s = this.state;
    for (const k in this.keys) if (this.keys[k]) s[k] = true;
    for (const k in this.mouseBtns) if (this.mouseBtns[k]) s[k] = true;
    if (this.wheel > 0) s.nextWeapon = true;
    else if (this.wheel < 0) s.prevWeapon = true;
    this.wheel = 0;

    // movement from keys
    let mx = (s.right ? 1 : 0) - (s.left ? 1 : 0);
    let my = (s.forward ? 1 : 0) - (s.back ? 1 : 0);
    // look from mouse
    let lx = -this.mx * this.mouseSens,
      ly = -this.my * this.mouseSens;
    this.mx = 0;
    this.my = 0;

    const pad = this._getPad();
    const padS = {};
    if (pad) {
      const dz = (v) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);
      const ax = dz(pad.axes[0] || 0),
        ay = dz(pad.axes[1] || 0),
        rx = dz(pad.axes[2] || 0),
        ry = dz(pad.axes[3] || 0);
      let padActive = false;
      if (Math.abs(ax) > 0 || Math.abs(ay) > 0) {
        mx = ax;
        my = -ay;
        padActive = true;
      }
      if (Math.abs(rx) > 0 || Math.abs(ry) > 0) {
        padActive = true;
        const mag = Math.hypot(rx, ry);
        if (mag > 0.94) this.padHoldTime += dt;
        else this.padHoldTime = 0;
        const accel = 1 + clamp((this.padHoldTime - 0.25) / 0.6, 0, 1) * 0.9;
        const curve = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.8);
        lx += -curve(rx) * this.padSensX * accel * dt;
        ly += -curve(ry) * this.padSensY * accel * dt;
      } else this.padHoldTime = 0;
      for (const idx in PADMAP) {
        const b = pad.buttons[idx];
        if (!b) continue;
        const pressed = b.pressed || b.value > 0.35;
        if (pressed) {
          s[PADMAP[idx]] = true;
          padS[PADMAP[idx]] = true;
          padActive = true;
        }
      }
      if (padActive) {
        this._setUsingGamepad(true);
        this.anyInput = true;
        this.lastActive = performance.now();
      }
      this._pad = pad;
    } else this._pad = null;
    this.padPrev = this.padState;
    this.padState = padS;

    const touch = this.touchInput?.active ? this.touchInput.sample() : null;
    this.touchPressed = touch?.pressed;
    if (touch) {
      for (const action of touch.down) s[action] = true;
      if (touch.move.x || touch.move.y) ({ x: mx, y: my } = touch.move);
      lx -= touch.look.x * this.mouseSens * 2;
      ly -= touch.look.y * this.mouseSens * 2;
      if (touch.activity) {
        this._setUsingGamepad(false);
        this.anyInput = true;
        this.lastActive = performance.now();
      }
    }

    const ml = Math.hypot(mx, my);
    if (ml > 1) {
      mx /= ml;
      my /= ml;
    }
    this.move.x = mx;
    this.move.y = my;
    this.look.x = lx;
    this.look.y = this.invertY ? -ly : ly;
  }

  down(a) {
    return !!this.state[a];
  }
  get idleSeconds() {
    return (performance.now() - this.lastActive) / 1000;
  }
  pressed(a) {
    return (
      (!!this.state[a] && (!this.prev[a] || !!this.touchPressed?.has(a))) ||
      (!!this.padState[a] && !this.padPrev[a])
    );
  }
  released(a) {
    return !this.state[a] && !!this.prev[a];
  }
  consume(a) {
    this.state[a] = false;
  }
  anyPressed() {
    for (const k in this.state)
      if (this.state[k] && (!this.prev[k] || this.touchPressed?.has(k))) return true;
    return false;
  }

  rumble(strong = 0.5, weak = 0.5, ms = 80) {
    const pad = this._pad;
    if (!pad) return;
    const act = pad.vibrationActuator || (pad.hapticActuators && pad.hapticActuators[0]);
    if (!act || !act.playEffect) return;
    try {
      const effect = act.playEffect('dual-rumble', {
        duration: ms,
        strongMagnitude: clamp(strong, 0, 1),
        weakMagnitude: clamp(weak, 0, 1),
      });
      effect?.catch(() => {
        // Haptics may be rejected when the controller disconnects or the tab loses focus.
      });
    } catch (e) {
      /* ignore */
    }
  }
}
