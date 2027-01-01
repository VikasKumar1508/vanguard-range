export interface FixedLoopMetrics {
  stepsExecuted: number;
  interpolationAlpha: number;
  clampedDt: number;
}

/**
 * Deterministic fixed-timestep accumulator decoupled from render frame rate.
 * Clamps frame delta time to prevent spiral-of-death after tab switches or lag spikes.
 */
export class FixedLoop {
  readonly fixedStepSec: number;
  readonly maxFrameDeltaSec: number;
  readonly maxStepsPerFrame: number;
  private accumulator = 0;

  constructor(fixedStepSec = 1 / 60, maxFrameDeltaSec = 0.05, maxStepsPerFrame = 4) {
    this.fixedStepSec = fixedStepSec;
    this.maxFrameDeltaSec = maxFrameDeltaSec;
    this.maxStepsPerFrame = maxStepsPerFrame;
  }

  reset(): void {
    this.accumulator = 0;
  }

  advance(rawDeltaSec: number, stepCallback: (dt: number) => void): FixedLoopMetrics {
    const clampedDt =
      Number.isFinite(rawDeltaSec) && rawDeltaSec > 0
        ? Math.min(rawDeltaSec, this.maxFrameDeltaSec)
        : 0;
    this.accumulator += clampedDt;

    let stepsExecuted = 0;
    while (this.accumulator >= this.fixedStepSec && stepsExecuted < this.maxStepsPerFrame) {
      stepCallback(this.fixedStepSec);
      this.accumulator -= this.fixedStepSec;
      stepsExecuted++;
    }

    if (stepsExecuted === this.maxStepsPerFrame && this.accumulator >= this.fixedStepSec) {
      this.accumulator = 0;
    }

    return {
      stepsExecuted,
      interpolationAlpha: this.accumulator / this.fixedStepSec,
      clampedDt,
    };
  }
}
