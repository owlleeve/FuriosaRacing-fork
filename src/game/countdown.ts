import { COUNTDOWN } from './constants';
import type { CountdownState } from './types';

export interface CountdownStepResult {
  state: CountdownState;
  /** Row index (0..3) that just illuminated on this step, or null if unchanged */
  triggeredRow: number | null;
  /** True when row 3 (Green / GO) illuminates */
  isGoSignal: boolean;
}

export function createInitialCountdownState(): CountdownState {
  return {
    lightRow: COUNTDOWN.initialLightRow,
    elapsedInStepSec: 0,
    isLocked: true,
    finished: false,
  };
}

/**
 * Advances the modern 4-stage start light countdown:
 * -1 (Off) -> 0 (Red 1) -> 1 (Red 2) -> 2 (Yellow) -> 3 (Green / GO).
 * Car stays locked while `lightRow < 3`.
 */
export function stepCountdown(
  state: CountdownState,
  deltaSec: number,
): CountdownStepResult {
  if (state.finished || !Number.isFinite(deltaSec) || deltaSec <= 0) {
    return {
      state: { ...state },
      triggeredRow: null,
      isGoSignal: false,
    };
  }

  let { lightRow, elapsedInStepSec } = state;
  let triggeredRow: number | null = null;
  let isGoSignal = false;

  // Immediately light row 0 on the first active frame of countdown (matches C++ updateLightSequence(0))
  if (lightRow < 0) {
    lightRow = 0;
    elapsedInStepSec = 0;
    triggeredRow = 0;
  } else {
    elapsedInStepSec += deltaSec;
    while (elapsedInStepSec >= COUNTDOWN.stepIntervalSec && lightRow < COUNTDOWN.greenLightRow) {
      elapsedInStepSec -= COUNTDOWN.stepIntervalSec;
      lightRow += 1;
      triggeredRow = lightRow;
      if (lightRow === COUNTDOWN.greenLightRow) {
        isGoSignal = true;
      }
    }
  }

  const finished = lightRow >= COUNTDOWN.greenLightRow;
  return {
    state: {
      lightRow,
      elapsedInStepSec: finished ? 0 : elapsedInStepSec,
      isLocked: !finished,
      finished,
    },
    triggeredRow,
    isGoSignal,
  };
}
