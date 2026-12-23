import { describe, expect, it, vi } from 'vitest';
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

describe('End-to-End Full Lap & Persistence Flow', () => {
  it('completes full lifecycle: Menu -> Play -> Countdown Lock -> 7 Checkpoints -> Finish -> Best Lap Persist across Reload -> Race Again', () => {
    const storage = createMemoryStorage();
    const onLapFinished = vi.fn();
    const onCheckpointPassed = vi.fn();

    const engine = new RaceEngine({
      storage,
      initialTimeOfDay: 'day',
      callbacks: { onLapFinished, onCheckpointPassed },
    });

    // 1. Starts in Main Menu
    expect(engine.getSnapshot().phase).toBe('menu');

    // 2. Play Race -> Countdown locks car until Green light
    engine.startRace('night');
    expect(engine.getSnapshot().phase).toBe('countdown');
    expect(engine.getSnapshot().timeOfDay).toBe('night');

    engine.input.handleKeyDown('w');
    let now = 1000;
    engine.step(0.016, now); // Red 1
    expect(engine.getSnapshot().car.velocity).toBe(0);
    now += 1000;
    engine.step(1.0, now); // Red 2
    expect(engine.getSnapshot().car.velocity).toBe(0);
    now += 1000;
    engine.step(1.0, now); // Yellow
    expect(engine.getSnapshot().car.velocity).toBe(0);
    now += 1000;
    engine.step(1.0, now); // Green -> racing!
    expect(engine.getSnapshot().phase).toBe('racing');

    // 3. Drive forward across start line (z > 0) -> CP 0 -> 1
    engine.input.handleKeyDown('w');
    for (let i = 0; i < 60; i += 1) {
      now += 16;
      engine.step(1 / 60, now);
    }
    expect(engine.getSnapshot().checkpoints.currentCheckpoint).toBe(1);
    expect(engine.getSnapshot().checkpoints.timerRunning).toBe(true);

    // 4. Advance sequentially through remaining checkpoints using engine test pose helper
    const moveToCheckpoint = (targetX: number, targetZ: number, deltaMs: number) => {
      engine.setCarPoseForTest(targetX, targetZ);
      now += deltaMs;
      engine.step(1 / 60, now);
    };

    engine.input.releaseAll();

    // CP 1 -> 2 (z > 280)
    moveToCheckpoint(200, 295, 5000);
    expect(engine.getSnapshot().checkpoints.currentCheckpoint).toBe(2);

    // CP 2 -> 3 (x < -200)
    moveToCheckpoint(-220, 220, 5000);
    expect(engine.getSnapshot().checkpoints.currentCheckpoint).toBe(3);

    // CP 3 -> 4 (z < -320)
    moveToCheckpoint(-220, -340, 5000);
    expect(engine.getSnapshot().checkpoints.currentCheckpoint).toBe(4);

    // CP 4 -> 5 (x > 0 && z > 60)
    moveToCheckpoint(30, 85, 5000);
    expect(engine.getSnapshot().checkpoints.currentCheckpoint).toBe(5);

    // CP 5 -> 6 (x > 240, z < 0 before finish line)
    moveToCheckpoint(245, -20, 5000);
    expect(engine.getSnapshot().checkpoints.currentCheckpoint).toBe(6);

    // 5. Cross Finish Line (z > 0) -> phase === 'finished', timer stopped, Best Lap saved!
    moveToCheckpoint(245, 10, 5000);
    const finishedSnap = engine.getSnapshot();
    expect(finishedSnap.phase).toBe('finished');
    expect(finishedSnap.checkpoints.currentCheckpoint).toBe(7);
    expect(finishedSnap.checkpoints.timerRunning).toBe(false);
    expect(finishedSnap.checkpoints.isNewBestLap).toBe(true);
    expect(finishedSnap.checkpoints.bestLapTimeSec).toBeGreaterThan(25);
    expect(onCheckpointPassed).toHaveBeenCalledTimes(5);
    expect(onLapFinished).toHaveBeenCalledTimes(1);

    const savedBest = finishedSnap.checkpoints.bestLapTimeSec!;
    engine.dispose();

    // 6. Simulate browser reload: new RaceEngine instance loads persisted Best Lap from LocalStorage
    const reloadedEngine = new RaceEngine({ storage });
    expect(reloadedEngine.getSnapshot().phase).toBe('menu');
    expect(reloadedEngine.getSnapshot().checkpoints.hasBestLapTime).toBe(true);
    expect(reloadedEngine.getSnapshot().checkpoints.bestLapTimeSec).toBeCloseTo(savedBest, 2);

    // 7. Race Again preserves Best Lap while resetting checkpoints & countdown
    reloadedEngine.startRace();
    expect(reloadedEngine.getSnapshot().phase).toBe('countdown');
    expect(reloadedEngine.getSnapshot().checkpoints.currentCheckpoint).toBe(0);
    expect(reloadedEngine.getSnapshot().checkpoints.bestLapTimeSec).toBeCloseTo(savedBest, 2);

    reloadedEngine.dispose();
  });
});
