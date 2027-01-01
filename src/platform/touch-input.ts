type Vector = { x: number; y: number };
type Contact = {
  role: string;
  action?: string;
  origin: Vector;
  x: number;
  y: number;
  aimDragged?: boolean;
};
interface TouchPorts {
  root: HTMLElement;
  identify(target: EventTarget, clientX: number): string;
  onCancel(): void;
  showStick?(origin?: Readonly<Vector>): void;
  showMovement?(move: Readonly<Vector>): void;
  showAim?(active: boolean): void;
  radial?: {
    open(): void;
    drag(x: number, y: number): string | undefined;
    finish(x: number, y: number): string | undefined;
    close(): void;
  };
}

const STICK_RADIUS = 42;
const STICK_DEAD_ZONE = 0.12;
const SPRINT_STRENGTH = 0.85;
const SPRINT_FORWARD_RATIO = 0.65; // Includes 45° diagonals, but not primarily sideways movement.
const AIM_TAP_SLOP = 8;
const singleOwner = new Set(['move', 'aim', 'radial']);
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
    const down = new Set([...this.held, ...pressed]);
    const { x, y } = this.move;
    const strength = Math.hypot(x, y);
    // Sprint follows the current stick position, not a queued press from a completed gesture.
    if (strength >= SPRINT_STRENGTH && y >= strength * SPRINT_FORWARD_RATIO) down.add('sprint');
    return {
      move: { x, y },
      look,
      down,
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
      const { identifier, target, clientX: x, clientY: y } = touch;
      const role = this.ports.identify(target, x);
      if (singleOwner.has(role) && this.hasRole(role)) continue;
      const origin = { x, y };
      const contact = { role, origin, x, y };
      this.contacts.set(identifier, contact);
      if (role === 'move') this.ports.showStick?.(origin);
      else if (role === 'radial') this.ports.radial?.open();
      else if (role !== 'aim' && role !== 'look') this.hold(contact, role);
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
      if (contact.role === 'move') {
        this.moveStick(touch.clientX - contact.origin.x, touch.clientY - contact.origin.y);
      } else if (contact.role === 'radial' || canLook(contact.role)) {
        this.dragContact(contact, touch.clientX, touch.clientY, dx, dy);
      } else continue;
      contact.x = touch.clientX;
      contact.y = touch.clientY;
      if (dx || dy) this.activity = true;
    }
  };

  private dragContact(contact: Contact, x: number, y: number, dx: number, dy: number) {
    if (contact.role === 'aim') contact.aimDragged ||= this.outsideAimTap(contact, x, y);
    if (contact.role === 'radial') {
      const action = this.ports.radial?.drag(x, y);
      if (action) this.hold(contact, action);
    } else if (contact === this.cameraContact && (contact.role !== 'aim' || contact.aimDragged)) {
      this.look.x += dx;
      this.look.y += dy;
    }
  }

  private readonly end = (event: TouchEvent) => {
    if (!this.accepts(event)) return;
    let handOffLook = false;
    for (const touch of Array.from(event.changedTouches)) {
      const contact = this.contacts.get(touch.identifier);
      if (!contact) continue;
      this.contacts.delete(touch.identifier);
      if (contact === this.cameraContact) handOffLook = true;
      if (contact.role === 'move') this.releaseStick();
      if (
        contact.role === 'aim' &&
        !contact.aimDragged &&
        !this.outsideAimTap(contact, touch.clientX, touch.clientY)
      ) {
        this.toggleAim();
        this.activity = true;
      }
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
    // Look first, then Fire: a finger tapping Aim cannot interrupt firing and steering.
    let fire: Contact | undefined;
    let aim: Contact | undefined;
    for (const contact of this.contacts.values()) {
      if (contact.role === 'look') return contact;
      if (contact.role === 'fire') fire ??= contact;
      if (contact.role === 'aim') aim = contact;
    }
    return fire ?? aim;
  }

  private outsideAimTap({ origin }: Contact, x: number, y: number) {
    return Math.hypot(x - origin.x, y - origin.y) > AIM_TAP_SLOP;
  }

  private toggleAim() {
    const active = !this.held.delete('aim');
    if (active) {
      this.held.add('aim');
      this.pressed.add('aim');
    } else this.pressed.delete('aim');
    this.ports.showAim?.(active);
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

  private releaseStick() {
    this.moveStick(0, 0);
    this.ports.showStick?.();
  }

  readonly cancel = () => {
    if (!this.enabled) return;
    this.contacts.clear();
    this.cameraContact = undefined;
    this.ports.radial?.close();
    this.held.clear();
    this.pressed.clear();
    this.activity = false;
    this.look.x = 0;
    this.look.y = 0;
    this.releaseStick();
    this.ports.showAim?.(false);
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
