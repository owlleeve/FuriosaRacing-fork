import { describe, expect, it, vi } from 'vitest';
import { createInitialCheckpointState, updateCheckpoints } from '../checkpoints';
import { createInitialCountdownState, stepCountdown } from '../countdown';
import { RaceEngine } from '../engine';
import type { StorageLike } from '../storage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('checkpoints.ts & countdown.ts', () => {
  it('enforces strict 7-stage sequential checkpoints and prevents out-of-order skipping', () => {
    let state = createInitialCheckpointState();

    // Try jumping straight to CP5 or Finish before starting -> ignored
    state = updateCheckpoints(state, 250, -10, 1000).state;
    expect(state.currentCheckpoint).toBe(0);
    expect(state.timerRunning).toBe(false);

    // Stage 0 -> 1: valid start crossing z > 0
    let res = updateCheckpoints(state, 240, 5, 2000);
    state = res.state;
    expect(res.event).toBe('lap_started');
    expect(state.currentCheckpoint).toBe(1);
    expect(state.timerRunning).toBe(true);

    // Try skipping CP1 (z > 280) and jumping straight to CP2 (x < -200) -> rejected
    res = updateCheckpoints(state, -250, 100, 3000);
    state = res.state;
    expect(res.event).toBe('none');
    expect(state.currentCheckpoint).toBe(1);

    // Pass CP1..CP5 in valid order
    res = updateCheckpoints(state, 200, 285, 5000); // CP1
    state = res.state;
    expect(state.currentCheckpoint).toBe(2);

    res = updateCheckpoints(state, -210, 240, 9000); // CP2
    state = res.state;
    expect(state.currentCheckpoint).toBe(3);

    res = updateCheckpoints(state, -240, -330, 14000); // CP3
    state = res.state;
    expect(state.currentCheckpoint).toBe(4);

    res = updateCheckpoints(state, 10, 80, 20000); // CP4
    state = res.state;
    expect(state.currentCheckpoint).toBe(5);

    res = updateCheckpoints(state, 245, -100, 25000); // CP5
    state = res.state;
    expect(state.currentCheckpoint).toBe(6);

    // Finish line crossing (Stage 6 -> 7) at t = 32000ms -> 30.00s lap
    res = updateCheckpoints(state, 240, 5, 32000);
    state = res.state;
    expect(res.event).toBe('lap_finished');
    expect(state.currentCheckpoint).toBe(7);
    expect(state.timerRunning).toBe(false);
    expect(state.lastLapTimeSec).toBeCloseTo(30.0, 5);
    expect(state.bestLapTimeSec).toBeCloseTo(30.0, 5);
    expect(state.isNewBestLap).toBe(true);
  });

  it('prevents starting lap while countdown is locked', () => {
    const state = createInitialCheckpointState();
    const res = updateCheckpoints(state, 240, 10, 1000, { isCountdownLocked: true });
    expect(res.event).toBe('none');
    expect(res.state.currentCheckpoint).toBe(0);
    expect(res.state.timerRunning).toBe(false);
  });

  it('progresses countdown rows -1 -> 0 -> 1 -> 2 -> 3 and unlocks only at green', () => {
    let cd = createInitialCountdownState();
    expect(cd.isLocked).toBe(true);

    // First frame lights row 0 (Red 1)
    let res = stepCountdown(cd, 0.016);
    cd = res.state;
    expect(res.triggeredRow).toBe(0);
    expect(res.isGoSignal).toBe(false);
    expect(cd.isLocked).toBe(true);

    // +1s -> Row 1 (Red 2)
    res = stepCountdown(cd, 1.0);
    cd = res.state;
    expect(res.triggeredRow).toBe(1);
    expect(cd.isLocked).toBe(true);

    // +1s -> Row 2 (Yellow)
    res = stepCountdown(cd, 1.0);
    cd = res.state;
    expect(res.triggeredRow).toBe(2);
    expect(cd.isLocked).toBe(true);

    // +1s -> Row 3 (Green / GO!)
    res = stepCountdown(cd, 1.0);
    cd = res.state;
    expect(res.triggeredRow).toBe(3);
    expect(res.isGoSignal).toBe(true);
    expect(cd.isLocked).toBe(false);
    expect(cd.finished).toBe(true);
  });

  it('integrates countdown lock, SFX tones, pause clock compensation, and start timer in RaceEngine', () => {
    const onCountdownTone = vi.fn();
    const storage = createMemoryStorage();
    const engine = new RaceEngine({
      storage,
      callbacks: { onCountdownTone },
    });

    engine.startRace('day');
    engine.input.handleKeyDown('w');

    // Step through countdown (0.016s + 1s + 1s = still locked!)
    let snap = engine.step(0.016, 100);
    expect(snap.phase).toBe('countdown');
    expect(snap.car.velocity).toBe(0);

    snap = engine.step(1.0, 1100);
    expect(snap.phase).toBe('countdown');
    expect(snap.car.velocity).toBe(0);

    snap = engine.step(1.0, 2100);
    expect(snap.phase).toBe('countdown');
    expect(snap.car.velocity).toBe(0);

    // +1.0s -> Green light!
    snap = engine.step(1.0, 3100);
    expect(snap.phase).toBe('racing');
    expect(snap.countdown.isLocked).toBe(false);
    expect(onCountdownTone).toHaveBeenCalledTimes(4);
    expect(onCountdownTone).toHaveBeenNthCalledWith(4, true, 3);

    // Hold gas until crossing start line (z > 0)
    engine.input.handleKeyDown('w');
    let now = 3100;
    for (let i = 0; i < 60; i += 1) {
      now += 16;
      snap = engine.step(1 / 60, now);
    }
    expect(snap.car.z).toBeGreaterThan(0);
    expect(snap.checkpoints.timerRunning).toBe(true);

    // Pause for 5000ms and verify lap timer does NOT include paused time
    const timeBeforePause = snap.checkpoints.currentLapTimeSec;
    engine.pause(now);
    expect(engine.getSnapshot().phase).toBe('paused');
    // Inputs must be released when paused
    expect(engine.input.getState().accelerate).toBe(false);

    now += 5000;
    engine.resume(now);
    snap = engine.step(1 / 60, now + 16);
    expect(snap.checkpoints.currentLapTimeSec).toBeCloseTo(timeBeforePause + 0.016, 2);

    engine.dispose();
  });
});
