export const KNOCKDOWN_SECONDS = 1.6;
export const GET_UP_SECONDS = 0.4;
export const KNOCKDOWN_IMMUNITY_SECONDS = 1.5;

/** Timer-only knockdown policy: no input, physics or presentation access. */
export class KnockdownTimer {
  private remaining = 0;
  private immunity = 0;
  get active() {
    return this.remaining > 0;
  }
  get gettingUp() {
    return this.active && this.remaining <= GET_UP_SECONDS;
  }
  get immune() {
    return this.immunity > 0;
  }
  trigger() {
    if (this.active || this.immunity > 0) return false;
    this.remaining = KNOCKDOWN_SECONDS;
    return true;
  }
  update(dt: number) {
    if (this.active) {
      this.remaining = Math.max(0, this.remaining - dt);
      if (!this.active) this.immunity = KNOCKDOWN_IMMUNITY_SECONDS;
      return;
    }
    if (this.immunity > 0) this.immunity = Math.max(0, this.immunity - dt);
  }
  reset() {
    this.remaining = 0;
    this.immunity = 0;
  }
}
