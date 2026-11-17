import { MatchClock } from './MatchClock';

export interface ElixirState {
  elixir: number;
  lastUpdateTimestamp: number;
  isCapped: boolean;
  trackingConflict: number | null;
}

export class ElixirEngine {
  private maxElixir: number = 10;
  private clock: MatchClock;

  constructor(clock: MatchClock, maxElixir: number = 10) {
    this.clock = clock;
    this.maxElixir = maxElixir;
  }

  public computeElixir(
    lastElixir: number,
    lastTimestamp: number,
    targetTimestamp: number
  ): { elixir: number; isCapped: boolean } {
    if (targetTimestamp <= lastTimestamp) {
      return { elixir: lastElixir, isCapped: lastElixir >= this.maxElixir };
    }

    let currentElixir = lastElixir;
    let currentTime = lastTimestamp;

    while (currentTime < targetTimestamp) {
      const matchTime = this.clock.getElapsedTime(currentTime);
      const phaseConfig = this.clock.getPhaseConfig(matchTime);

      let nextBoundary = targetTimestamp;
      if (matchTime < 120) {
        const timeToDouble = 120 - matchTime;
        nextBoundary = Math.min(targetTimestamp, currentTime + timeToDouble * 1000);
      } else if (matchTime < 180) {
        const timeToTriple = 180 - matchTime;
        nextBoundary = Math.min(targetTimestamp, currentTime + timeToTriple * 1000);
      }

      const deltaSeconds = (nextBoundary - currentTime) / 1000;
      currentElixir += deltaSeconds * phaseConfig.rate;

      if (currentElixir >= this.maxElixir) {
        currentElixir = this.maxElixir;
        currentTime = nextBoundary;
        break;
      }

      currentTime = nextBoundary;
    }

    const isCapped = currentElixir >= this.maxElixir;
    return {
      elixir: Math.min(this.maxElixir, Math.max(0, currentElixir)),
      isCapped,
    };
  }

  public spendElixir(
    currentElixir: number,
    spendAmount: number
  ): { newElixir: number; trackingConflict: number | null } {
    const projected = currentElixir - spendAmount;
    if (projected < 0) {
      return {
        newElixir: 0,
        trackingConflict: Math.abs(projected),
      };
    }
    return {
      newElixir: projected,
      trackingConflict: null,
    };
  }
}
