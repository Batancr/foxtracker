import { describe, it, expect, beforeEach } from 'vitest';
import { MatchClock } from '../../src/core/MatchClock';
import { ElixirEngine } from '../../src/core/ElixirEngine';

describe('ElixirEngine & MatchClock', () => {
  let clock: MatchClock;
  let engine: ElixirEngine;

  beforeEach(() => {
    clock = new MatchClock();
    engine = new ElixirEngine(clock);
  });

  it('should regenerate elixir correctly in single elixir phase', () => {
    const startTime = 1000000;
    clock.start(startTime);

    const targetTime = startTime + 2800;
    const result = engine.computeElixir(5.0, startTime, targetTime);

    expect(result.elixir).toBeCloseTo(6.0, 1);
    expect(result.isCapped).toBeFalsy();
  });

  it('should clamp elixir at 10 and prevent overflow/leak accumulation', () => {
    const startTime = 1000000;
    clock.start(startTime);

    const targetTime = startTime + 10000;
    const result = engine.computeElixir(9.0, startTime, targetTime);

    expect(result.elixir).toBe(10);
    expect(result.isCapped).toBeTruthy();
  });

  it('should handle spending and detect tracking conflicts when negative', () => {
    const { newElixir, trackingConflict } = engine.spendElixir(3.2, 5.0);

    expect(newElixir).toBe(0);
    expect(trackingConflict).toBeCloseTo(1.8, 1);
  });
});
