type Vector = { x: number; y: number };
type Contact = {
  role: string;
  action?: string;
  x: number;
  y: number;
};
interface TouchPorts {
  root: HTMLElement;
  identify(target: EventTarget): string;
  onCancel(): void;
  showMovement?(move: Readonly<Vector>): void;
  radial?: {
    open(): void;
    drag(x: number, y: number): string | undefined;
    finish(x: number, y: number): string | undefined;
    close(): void;
  };
}

const STICK_RADIUS = 42;
const STICK_DEAD_ZONE = 0.12;
const canLook = (role: string) => role === 'look' || role === 'aim' || role === 'fire';

/** Owns browser touch contacts and provides normalized movement, action edges and pixel deltas. */
export class TouchInput {
  private enabled = false;
  private activity = false;
  private readonly contacts = new Map<number, Contact>();
  private cameraContact?: Contact;
  private readonly held = new Set<string>();
  private pressed = new Set<string>();
  private readonly controller = new AbortController();
  private readonly move = { x: 0, y: 0 };
  private look = { x: 0, y: 0 };

  constructor(private readonly ports: TouchPorts) {
    const { root } = ports;
    const options = { signal: this.controller.signal, passive: false };
    root.addEventListener('touchstart', this.start, options);
    root.addEventListener('touchmove', this.drag, options);
    root.addEventListener('touchend', this.end, options);
    root.addEventListener('touchcancel', this.cancelEvent, options);
    // Safari uses gesture events for some multi-finger gestures.
    root.addEventListener('gesturestart', this.preventGesture, options);
    root.addEventListener('gesturechange', this.preventGesture, options);
    window.addEventListener('blur', this.cancel, options);
    window.addEventListener('pagehide', this.cancel, options);
    window.addEventListener('orientationchange', this.cancel, options);
    window.screen.orientation?.addEventListener('change', this.cancel, options);
    document.addEventListener('visibilitychange', this.visibilityChanged, options);
  }

  get active() {
    return this.enabled;
  }

  setActive(active: boolean) {
    if (active && this.controller.signal.aborted) return;
    if (active === this.enabled) return;
    if (!active) this.cancel();
    this.enabled = active;
  }

  sample() {
    const pressed = this.pressed;
    const { look, activity } = this;
    this.pressed = new Set();
    this.look = { x: 0, y: 0 };
    this.activity = false;
    // A tap between frames must reach the same down/pressed consumers as a longer hold.
    return {
      move: { ...this.move },
      look,
      down: new Set([...this.held, ...pressed]),
      pressed,
      activity,
    };
  }

  dispose() {
    this.setActive(false);
    this.controller.abort();
  }

  private accepts(event: Event) {
    if (!this.enabled) return false;
    event.preventDefault();
    return true;
  }

  private readonly start = (event: TouchEvent) => {
    if (!this.accepts(event)) return;
    for (const touch of Array.from(event.changedTouches)) {
      if (this.contacts.has(touch.identifier)) continue;
      const role = this.ports.identify(touch.target);
      if ((role === 'move' || role === 'radial') && this.hasRole(role)) continue;
      const contact = { role, x: touch.clientX, y: touch.clientY };
      this.contacts.set(touch.identifier, contact);
      if (role === 'radial') this.ports.radial?.open();
      else if (role !== 'move' && role !== 'look') this.hold(contact, role);
      this.activity = true;
    }
    this.cameraContact = this.nextCameraContact();
  };

  private readonly drag = (event: TouchEvent) => {
    if (!this.accepts(event)) return;
    for (const touch of Array.from(event.changedTouches)) {
      const contact = this.contacts.get(touch.identifier);
      if (!contact) continue;
      const dx = touch.clientX - contact.x;
      const dy = touch.clientY - contact.y;
      if (contact.role === 'move') this.moveStick(dx, dy);
      else if (contact.role === 'radial' || canLook(contact.role)) {
        this.dragContact(contact, touch.clientX, touch.clientY, dx, dy);
      } else continue;
      if (dx || dy) this.activity = true;
    }
  };

  private dragContact(contact: Contact, x: number, y: number, dx: number, dy: number) {
    if (contact.role === 'radial') {
      const action = this.ports.radial?.drag(x, y);
      if (action) this.hold(contact, action);
    } else if (contact === this.cameraContact) {
      this.look.x += dx;
      this.look.y += dy;
    }
    contact.x = x;
    contact.y = y;
  }

  private readonly end = (event: TouchEvent) => {
    if (!this.accepts(event)) return;
    let handOffLook = false;
    for (const touch of Array.from(event.changedTouches)) {
      const contact = this.contacts.get(touch.identifier);
      if (!contact) continue;
      this.contacts.delete(touch.identifier);
      if (contact === this.cameraContact) handOffLook = true;
      if (contact.role === 'move') this.moveStick(0, 0);
      if (contact.role === 'radial') {
        const action = this.ports.radial?.finish(touch.clientX, touch.clientY);
        if (action && !this.held.has(action)) {
          this.pressed.add(action);
          this.activity = true;
        }
      }
      if (contact.action && !this.hasAction(contact.action)) this.held.delete(contact.action);
    }
    if (handOffLook) this.cameraContact = this.nextCameraContact();
  };

  private nextCameraContact() {
    // Playfield drags take priority; Aim/Fire can steer when no playfield contact is held.
    let fallback: Contact | undefined;
    for (const contact of this.contacts.values()) {
      if (contact.role === 'look') return contact;
      if (canLook(contact.role)) fallback ??= contact;
    }
    return fallback;
  }

  private hold(contact: Contact, action: string) {
    contact.action = action;
    if (!this.held.has(action)) this.pressed.add(action);
    this.held.add(action);
  }

  private hasAction(action: string) {
    for (const contact of this.contacts.values()) if (contact.action === action) return true;
    return false;
  }

  private hasRole(role: string) {
    for (const contact of this.contacts.values()) if (contact.role === role) return true;
    return false;
  }

  private moveStick(dx: number, dy: number) {
    const distance = Math.hypot(dx, dy);
    const strength = Math.max(
      0,
      (Math.min(distance / STICK_RADIUS, 1) - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE),
    );
    const scale = distance ? strength / distance : 0;
    this.move.x = scale ? dx * scale : 0;
    this.move.y = scale ? -dy * scale : 0;
    this.ports.showMovement?.(this.move);
  }

  private readonly cancel = () => {
    if (!this.enabled) return;
    this.contacts.clear();
    this.cameraContact = undefined;
    this.ports.radial?.close();
    this.held.clear();
    this.pressed.clear();
    this.activity = false;
    this.look.x = 0;
    this.look.y = 0;
    this.moveStick(0, 0);
    this.ports.onCancel();
  };
  private readonly cancelEvent = (event: TouchEvent) => {
    if (this.accepts(event)) this.cancel();
  };
  private readonly visibilityChanged = () => {
    if (document.hidden) this.cancel();
  };
  private readonly preventGesture = (event: Event) => {
    this.accepts(event);
  };
}
