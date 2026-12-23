import { describe, expect, it, vi } from 'vitest';
import { InputManager } from '../input';
import {
  clearBestLapRecord,
  loadBestLapRecord,
  saveBestLapIfFaster,
  saveBestLapRecord,
  type StorageLike,
} from '../storage';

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

describe('storage.ts', () => {
  it('saves, loads, updates only when faster, and clears Best Lap cleanly', () => {
    const storage = createMemoryStorage();
    expect(loadBestLapRecord(storage)).toBeNull();

    const first = saveBestLapIfFaster(45.25, 'day', storage);
    expect(first.ok).toBe(true);
    expect(first.saved).toBe(true);
    expect(loadBestLapRecord(storage)?.bestLapTimeSec).toBe(45.25);

    // Slower lap should NOT overwrite
    const slower = saveBestLapIfFaster(48.9, 'night', storage);
    expect(slower.ok).toBe(true);
    expect(slower.saved).toBe(false);
    expect(loadBestLapRecord(storage)?.bestLapTimeSec).toBe(45.25);

    // Faster lap SHOULD overwrite
    const faster = saveBestLapIfFaster(41.125, 'night', storage);
    expect(faster.ok).toBe(true);
    expect(faster.saved).toBe(true);
    expect(loadBestLapRecord(storage)?.bestLapTimeSec).toBe(41.125);
    expect(loadBestLapRecord(storage)?.mode).toBe('night');

    expect(clearBestLapRecord(storage)).toBe(true);
    expect(loadBestLapRecord(storage)).toBeNull();
  });

  it('rejects invalid lap times and handles corrupted or throwing LocalStorage', () => {
    const storage = createMemoryStorage();
    expect(saveBestLapRecord(-5, 'day', storage).ok).toBe(false);
    expect(saveBestLapRecord(Number.NaN, 'day', storage).ok).toBe(false);
    expect(saveBestLapRecord(0, 'day', storage).ok).toBe(false);

    // Corrupted JSON
    storage.setItem('furiosa_racing_best_lap_v1', '{broken-json');
    expect(loadBestLapRecord(storage)).toBeNull();

    // Throwing storage (e.g. QuotaExceededError / private mode)
    const brokenStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(loadBestLapRecord(brokenStorage)).toBeNull();
    expect(saveBestLapRecord(32.5, 'day', brokenStorage).ok).toBe(false);
    expect(clearBestLapRecord(brokenStorage)).toBe(false);
  });
});

describe('input.ts', () => {
  it('tracks keyboard holds, discrete non-repeat toggles, and releases on keyup/releaseAll', () => {
    const input = new InputManager();
    const onDiscrete = vi.fn();
    input.onDiscreteAction(onDiscrete);

    input.handleKeyDown('W');
    input.handleKeyDown('a');
    input.handleKeyDown('c');
    expect(input.getState()).toMatchObject({
      accelerate: true,
      steerLeft: true,
      lookBehind: true,
      steerRight: false,
    });

    // Discrete key ignores repeat
    input.handleKeyDown('x', false);
    input.handleKeyDown('x', true);
    expect(onDiscrete).toHaveBeenCalledTimes(1);
    expect(onDiscrete).toHaveBeenCalledWith('toggleFpv');

    input.handleKeyUp('W');
    expect(input.getState().accelerate).toBe(false);
    expect(input.getState().steerLeft).toBe(true);

    input.releaseAll();
    expect(input.getState()).toEqual({
      accelerate: false,
      brakeReverse: false,
      steerLeft: false,
      steerRight: false,
      lookBehind: false,
      lookLeft: false,
      lookRight: false,
    });
  });

  it('maps Arrow Keys identically to WASD and deduplicates simultaneous presses', () => {
    const input = new InputManager();

    // Arrow keys work independently
    input.handleKeyDown('ArrowUp');
    input.handleKeyDown('ArrowLeft');
    expect(input.getState()).toMatchObject({
      accelerate: true,
      steerLeft: true,
      brakeReverse: false,
      steerRight: false,
    });

    // Holding W alongside ArrowUp stays a single boolean accelerate=true
    input.handleKeyDown('w');
    expect(input.getState().accelerate).toBe(true);

    // Releasing ArrowUp keeps accelerate=true while W is still held
    input.handleKeyUp('ArrowUp');
    expect(input.getState().accelerate).toBe(true);

    // Releasing W turns accelerate=false
    input.handleKeyUp('w');
    expect(input.getState().accelerate).toBe(false);

    // ArrowDown and ArrowRight work identically to S and D
    input.handleKeyUp('ArrowLeft');
    input.handleKeyDown('ArrowDown');
    input.handleKeyDown('ArrowRight');
    expect(input.getState()).toMatchObject({
      brakeReverse: true,
      steerRight: true,
      steerLeft: false,
    });
  });

  it('supports multi-touch virtual controls with independent pointer IDs', () => {
    const input = new InputManager();

    // Thumb #1 presses gas, Thumb #2 presses steer left
    input.setVirtualInput('accelerate', true, 1);
    input.setVirtualInput('steerLeft', true, 2);
    expect(input.getState().accelerate).toBe(true);
    expect(input.getState().steerLeft).toBe(true);

    // Lifting Thumb #2 releases steerLeft only, gas stays held
    input.releasePointer(2);
    expect(input.getState().accelerate).toBe(true);
    expect(input.getState().steerLeft).toBe(false);

    // Lifting Thumb #1 releases gas
    input.releasePointer(1);
    expect(input.getState().accelerate).toBe(false);
  });
});
