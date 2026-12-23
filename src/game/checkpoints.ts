import type { CheckpointState, CheckpointUpdateResult } from './types';

export function createInitialCheckpointState(
  savedBestLapSec: number | null = null,
): CheckpointState {
  const hasValidBest =
    savedBestLapSec !== null && Number.isFinite(savedBestLapSec) && savedBestLapSec > 0;

  return {
    currentCheckpoint: 0,
    timerRunning: false,
    lapStartTimeMs: null,
    lapEndTimeMs: null,
    currentLapTimeSec: 0,
    lastLapTimeSec: null,
    bestLapTimeSec: hasValidBest ? savedBestLapSec : null,
    hasBestLapTime: hasValidBest,
    isNewBestLap: false,
  };
}

/**
 * Resets current lap progress while preserving the player's Best Lap Time.
 */
export function resetLapCheckpoints(state: CheckpointState): CheckpointState {
  return {
    ...state,
    currentCheckpoint: 0,
    timerRunning: false,
    lapStartTimeMs: null,
    lapEndTimeMs: null,
    currentLapTimeSec: 0,
    lastLapTimeSec: null,
    isNewBestLap: false,
  };
}

/**
 * Exact 7-stage sequential checkpoint system ported from game.cpp::updateCheckpoint.
 *
 * Sequence:
 * - Stage 0 -> 1: z > 0 && !timerRunning (Valid start line crossing, starts lap timer)
 * - Stage 1 -> 2: z > 280
 * - Stage 2 -> 3: x < -200
 * - Stage 3 -> 4: z < -320
 * - Stage 4 -> 5: x > 0 && z > 60
 * - Stage 5 -> 6: x > 240
 * - Stage 6 -> 7: z > 0 (Finish line crossing, stops timer & updates Best Lap)
 *
 * Out-of-order checkpoint crossing is impossible because each stage only evaluates
 * the exact next checkpoint condition.
 */
export function updateCheckpoints(
  state: CheckpointState,
  x: number,
  z: number,
  nowMs: number,
  options: { isCountdownLocked?: boolean } = {},
): CheckpointUpdateResult {
  const next: CheckpointState = { ...state };
  let event: CheckpointUpdateResult['event'] = 'none';
  let passedCheckpointIndex: number | null = null;

  // Update live elapsed lap timer if running
  if (next.timerRunning && next.lapStartTimeMs !== null) {
    next.currentLapTimeSec = Math.max(0, (nowMs - next.lapStartTimeMs) / 1000);
  }

  // Cannot start or advance checkpoints while locked at countdown
  if (options.isCountdownLocked) {
    return { state: next, event, passedCheckpointIndex };
  }

  switch (next.currentCheckpoint) {
    // Start line crossing
    case 0:
      if (z > 0 && !next.timerRunning) {
        next.currentCheckpoint = 1;
        next.lapStartTimeMs = nowMs;
        next.lapEndTimeMs = null;
        next.timerRunning = true;
        next.currentLapTimeSec = 0;
        next.isNewBestLap = false;
        event = 'lap_started';
        passedCheckpointIndex = 0;
      }
      break;

    // Checkpoint 1 (North hairpin)
    case 1:
      if (z > 280) {
        next.currentCheckpoint = 2;
        event = 'checkpoint_passed';
        passedCheckpointIndex = 1;
      }
      break;

    // Checkpoint 2 (West straight entry)
    case 2:
      if (x < -200) {
        next.currentCheckpoint = 3;
        event = 'checkpoint_passed';
        passedCheckpointIndex = 2;
      }
      break;

    // Checkpoint 3 (South straight)
    case 3:
      if (z < -320) {
        next.currentCheckpoint = 4;
        event = 'checkpoint_passed';
        passedCheckpointIndex = 3;
      }
      break;

    // Checkpoint 4 (Central roundabout / chicane)
    case 4:
      if (x > 0 && z > 60) {
        next.currentCheckpoint = 5;
        event = 'checkpoint_passed';
        passedCheckpointIndex = 4;
      }
      break;

    // Checkpoint 5 (Return to main straight)
    case 5:
      if (x > 240) {
        next.currentCheckpoint = 6;
        event = 'checkpoint_passed';
        passedCheckpointIndex = 5;
      }
      break;

    // Finish line crossing (only valid if timerRunning && lapStartTimeMs !== null)
    case 6:
      if (z > 0 && next.timerRunning && next.lapStartTimeMs !== null) {
        const lapTimeSec = (nowMs - next.lapStartTimeMs) / 1000;
        if (Number.isFinite(lapTimeSec) && lapTimeSec > 0) {
          next.currentCheckpoint = 7;
          next.timerRunning = false;
          next.lapEndTimeMs = nowMs;
          next.currentLapTimeSec = lapTimeSec;
          next.lastLapTimeSec = lapTimeSec;

          if (!next.hasBestLapTime || next.bestLapTimeSec === null || lapTimeSec < next.bestLapTimeSec) {
            next.bestLapTimeSec = lapTimeSec;
            next.hasBestLapTime = true;
            next.isNewBestLap = true;
          } else {
            next.isNewBestLap = false;
          }

          event = 'lap_finished';
          passedCheckpointIndex = 6;
        }
      }
      break;

    default:
      break;
  }

  return { state: next, event, passedCheckpointIndex };
}
