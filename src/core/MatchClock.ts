export type GamePhase = 'single' | 'double' | 'triple';

export interface PhaseConfig {
  phase: GamePhase;
  rate: number; // Elixir per second (e.g., 1 / 2.8 for single)
}

export class MatchClock {
  private startTime: number | null = null;
  private pausedDuration: number = 0;
  private pauseStart: number | null = null;

  public start(now: number = Date.now()): void {
    this.startTime = now;
    this.pausedDuration = 0;
    this.pauseStart = null;
  }

  public pause(now: number = Date.now()): void {
    if (this.startTime !== null && this.pauseStart === null) {
      this.pauseStart = now;
    }
  }

  public resume(now: number = Date.now()): void {
    if (this.pauseStart !== null) {
      this.pausedDuration += now - this.pauseStart;
      this.pauseStart = null;
    }
  }

  public getElapsedTime(now: number = Date.now()): number {
    if (this.startTime === null) return 0;
    const effectiveNow = this.pauseStart !== null ? this.pauseStart : now;
    return Math.max(0, (effectiveNow - this.startTime - this.pausedDuration) / 1000);
  }

  public getPhaseConfig(matchTimeSeconds: number): PhaseConfig {
    if (matchTimeSeconds >= 180) {
      return { phase: 'triple', rate: 3 / 2.8 };
    } else if (matchTimeSeconds >= 120) {
      return { phase: 'double', rate: 1 / 1.4 };
    } else {
      return { phase: 'single', rate: 1 / 2.8 };
    }
  }

  public reset(): void {
    this.startTime = null;
    this.pausedDuration = 0;
    this.pauseStart = null;
  }
}
