import { describe, expect, it } from 'vitest';
import {
  GET_UP_SECONDS,
  KNOCKDOWN_IMMUNITY_SECONDS,
  KNOCKDOWN_SECONDS,
  KnockdownTimer,
} from '../../../../src/domain/knockdown.js';

describe('knockdown timer', () => {
  it('runs the full knockdown, exposes get-up and expires into immunity', () => {
    const timer = new KnockdownTimer();
    expect(timer.trigger()).toBe(true);
    expect(timer.active).toBe(true);
    expect(timer.gettingUp).toBe(false);
    timer.update(KNOCKDOWN_SECONDS - GET_UP_SECONDS - 0.01);
    expect(timer.active).toBe(true);
    expect(timer.gettingUp).toBe(false);
    timer.update(0.02);
    expect(timer.gettingUp).toBe(true);
    timer.update(GET_UP_SECONDS);
    expect(timer.active).toBe(false);
    expect(timer.immune).toBe(true);
    timer.update(KNOCKDOWN_IMMUNITY_SECONDS);
    expect(timer.immune).toBe(false);
  });

  it('ignores retriggers while down and during immunity, then accepts one', () => {
    const timer = new KnockdownTimer();
    expect(timer.trigger()).toBe(true);
    expect(timer.trigger()).toBe(false);
    timer.update(KNOCKDOWN_SECONDS);
    expect(timer.trigger()).toBe(false);
    timer.update(KNOCKDOWN_IMMUNITY_SECONDS - 0.01);
    expect(timer.trigger()).toBe(false);
    timer.update(0.02);
    expect(timer.trigger()).toBe(true);
  });

  it('clears both windows on reset', () => {
    const timer = new KnockdownTimer();
    timer.trigger();
    timer.reset();
    expect(timer.active).toBe(false);
    expect(timer.immune).toBe(false);
    expect(timer.trigger()).toBe(true);
  });
});
