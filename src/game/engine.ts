import { createInitialCheckpointState, resetLapCheckpoints, updateCheckpoints } from './checkpoints';
import { CAR_SPAWN, MAX_DELTA_SEC, REFERENCE_FPS } from './constants';
import { createInitialCountdownState, stepCountdown } from './countdown';
import { InputManager } from './input';
import {
  createInitialCarState,
  getEngineRpm,
  getGear,
  getSpeedMph,
  interpolateCarState,
  stepCarPhysics,
} from './physics';
import { loadBestLapRecord, saveBestLapIfFaster, type StorageLike } from './storage';
import type {
  CameraMode,
  CarState,
  CheckpointState,
  CountdownState,
  DiscreteAction,
  GamePhase,
  HeadlightMode,
  RaceSnapshot,
  TimeOfDay,
} from './types';

export interface RaceEngineCallbacks {
  onCountdownTone?: (isGo: boolean, lightRow: number) => void;
  onCheckpointPassed?: (checkpointIndex: number) => void;
  onLapStarted?: () => void;
  onLapFinished?: (lapTimeSec: number, isNewBest: boolean) => void;
  onCollision?: () => void;
  onPhaseChange?: (nextPhase: GamePhase, prevPhase: GamePhase) => void;
}

export interface RaceEngineOptions {
  input?: InputManager;
  storage?: StorageLike | null;
  callbacks?: RaceEngineCallbacks;
  initialTimeOfDay?: TimeOfDay;
}

/** Fixed physics timestep (1/60s = 16.667ms) matching C++ 60Hz tick */
export const FIXED_PHYSICS_DT = 1 / REFERENCE_FPS;
const MAX_SUBSTEPS_PER_FRAME = 4;

/**
 * Pure TypeScript core game orchestrator for Furiosa Racing.
 * Uses a fixed-timestep accumulator with render-state interpolation so car motion
 * and camera tracking remain smooth and deterministic across 30/60/120/144Hz.
 */
export class RaceEngine {
  public readonly input: InputManager;
  private readonly storage: StorageLike | null | undefined;
  private readonly callbacks: RaceEngineCallbacks;

  private phase: GamePhase = 'menu';
  private timeOfDay: TimeOfDay;
  private cameraMode: CameraMode = 'tpv';
  private headlightMode: HeadlightMode = 3; // Auto (matches C++ globals.cpp)
  private car: CarState;
  private prevCar: CarState;
  private renderCar: CarState;
  private accumulatorSec = 0;

  private countdown: CountdownState;
  private checkpoints: CheckpointState;
  private collidedThisStep = false;

  // Pause clock compensation so pausing never inflates lap time
  private pausedAtMs: number | null = null;
  private totalPausedMs = 0;
  private phaseBeforePause: GamePhase = 'racing';

  private unsubscribeInput: () => void;

  constructor(options: RaceEngineOptions = {}) {
    this.input = options.input ?? new InputManager();
    this.storage = options.storage;
    this.callbacks = options.callbacks ?? {};
    this.timeOfDay = options.initialTimeOfDay ?? 'day';

    const savedRecord =
      this.storage !== undefined ? loadBestLapRecord(this.storage) : loadBestLapRecord();

    this.car = createInitialCarState(this.headlightMode);
    this.prevCar = { ...this.car };
    this.renderCar = { ...this.car };
    this.countdown = createInitialCountdownState();
    this.checkpoints = createInitialCheckpointState(savedRecord?.bestLapTimeSec ?? null);

    this.unsubscribeInput = this.input.onDiscreteAction((action) => {
      this.handleDiscreteAction(action);
    });
  }

  private resetCarTransform(): void {
    this.car = createInitialCarState(this.headlightMode);
    this.prevCar = { ...this.car };
    this.renderCar = { ...this.car };
    this.accumulatorSec = 0;
  }

  private setPhase(nextPhase: GamePhase): void {
    if (this.phase === nextPhase) return;
    const prevPhase = this.phase;
    this.phase = nextPhase;
    // Always release held inputs on phase transition (e.g. menu, pause, finished)
    if (nextPhase !== 'racing') {
      this.input.releaseAll();
    }
    this.callbacks.onPhaseChange?.(nextPhase, prevPhase);
  }

  public setTimeOfDay(timeOfDay: TimeOfDay): void {
    this.timeOfDay = timeOfDay;
  }

  public toggleTimeOfDay(): TimeOfDay {
    this.timeOfDay = this.timeOfDay === 'day' ? 'night' : 'day';
    return this.timeOfDay;
  }

  public startRace(timeOfDay?: TimeOfDay): void {
    if (timeOfDay) {
      this.timeOfDay = timeOfDay;
    }
    this.resetCarTransform();
    this.countdown = createInitialCountdownState();
    this.checkpoints = resetLapCheckpoints(this.checkpoints);
    this.pausedAtMs = null;
    this.totalPausedMs = 0;
    this.collidedThisStep = false;
    this.input.releaseAll();
    this.setPhase('countdown');
  }

  public resetLap(): void {
    if (this.phase === 'menu' || this.phase === 'loading') return;
    this.startRace();
  }

  public returnToMenu(): void {
    this.resetCarTransform();
    this.countdown = createInitialCountdownState();
    this.checkpoints = resetLapCheckpoints(this.checkpoints);
    this.pausedAtMs = null;
    this.totalPausedMs = 0;
    this.collidedThisStep = false;
    this.setPhase('menu');
  }

  public pause(nowMs: number = performance.now()): void {
    if (this.phase !== 'racing' && this.phase !== 'countdown') return;
    this.phaseBeforePause = this.phase;
    this.pausedAtMs = nowMs;
    this.accumulatorSec = 0;
    this.setPhase('paused');
  }

  public resume(nowMs: number = performance.now()): void {
    if (this.phase !== 'paused') return;
    if (this.pausedAtMs !== null) {
      this.totalPausedMs += Math.max(0, nowMs - this.pausedAtMs);
      this.pausedAtMs = null;
    }
    this.accumulatorSec = 0;
    this.setPhase(this.phaseBeforePause);
  }

  public togglePause(nowMs: number = performance.now()): void {
    if (this.phase === 'paused') {
      this.resume(nowMs);
    } else if (this.phase === 'racing' || this.phase === 'countdown') {
      this.pause(nowMs);
    }
  }

  /**
   * Test-only helper to place car cleanly on a checkpoint gate during automated E2E tests.
   */
  public setCarPoseForTest(x: number, z: number, angleX: number = this.car.angleX): void {
    this.car = { ...this.car, x, z, angleX, bounceVx: 0, bounceVz: 0 };
    this.prevCar = { ...this.car };
    this.renderCar = { ...this.car };
  }

  public handleDiscreteAction(action: DiscreteAction, nowMs: number = performance.now()): void {
    switch (action) {
      case 'toggleFpv':
        this.cameraMode = this.cameraMode === 'tpv' ? 'fpv' : 'tpv';
        break;

      case 'cycleHeadlight':
        this.headlightMode = ((this.headlightMode + 1) % 4) as HeadlightMode;
        this.car = {
          ...this.car,
          angleY: this.headlightMode === 1 ? CAR_SPAWN.angleYLowBeam : CAR_SPAWN.angleYHighBeam,
        };
        this.renderCar = { ...this.renderCar, angleY: this.car.angleY };
        break;

      case 'resetLap':
        this.resetLap();
        break;

      case 'togglePause':
        this.togglePause(nowMs);
        break;
    }
  }

  /**
   * Advances simulation using fixed-timestep physics accumulator (1/60s)
   * and updates `renderCar` via smooth interpolation between previous and current physics ticks.
   */
  public step(deltaSec: number, nowMs: number = performance.now()): RaceSnapshot {
    this.collidedThisStep = false;

    if (this.phase === 'countdown') {
      const cd = stepCountdown(this.countdown, deltaSec);
      this.countdown = cd.state;

      if (cd.triggeredRow !== null) {
        this.callbacks.onCountdownTone?.(cd.isGoSignal, cd.triggeredRow);
      }

      // Car remains strictly locked until green light
      this.prevCar = { ...this.car };
      const lockedPhysics = stepCarPhysics(this.car, this.input.getState(), FIXED_PHYSICS_DT, {
        locked: this.countdown.isLocked,
      });
      this.car = lockedPhysics.car;
      this.renderCar = { ...this.car };

      if (this.countdown.finished) {
        this.accumulatorSec = 0;
        this.setPhase('racing');
      }
      return this.getSnapshot();
    }

    if (this.phase !== 'racing') {
      this.renderCar = { ...this.car };
      return this.getSnapshot();
    }

    // Clamp frame delta to prevent spiral of death on tab switch or lag spikes
    const clampedDelta =
      Number.isFinite(deltaSec) && deltaSec > 0 ? Math.min(deltaSec, MAX_DELTA_SEC) : 0;

    this.accumulatorSec += clampedDelta;
    const inputState = this.input.getState();

    let substeps = 0;
    while (this.accumulatorSec >= FIXED_PHYSICS_DT - 1e-6 && substeps < MAX_SUBSTEPS_PER_FRAME) {
      this.prevCar = { ...this.car };

      const phys = stepCarPhysics(this.car, inputState, FIXED_PHYSICS_DT, {
        locked: false,
      });
      this.car = phys.car;

      if (phys.collision.collided) {
        this.collidedThisStep = true;
        this.callbacks.onCollision?.();
      }

      this.accumulatorSec = Math.max(0, this.accumulatorSec - FIXED_PHYSICS_DT);
      substeps += 1;

      // Update checkpoints on every fixed physics substep so fast motion never misses a gate
      const effectiveNowMs = nowMs - this.totalPausedMs;
      const cp = updateCheckpoints(this.checkpoints, this.car.x, this.car.z, effectiveNowMs, {
        isCountdownLocked: false,
      });
      this.checkpoints = cp.state;

      if (cp.event === 'lap_started') {
        this.callbacks.onLapStarted?.();
      } else if (cp.event === 'checkpoint_passed' && cp.passedCheckpointIndex !== null) {
        this.callbacks.onCheckpointPassed?.(cp.passedCheckpointIndex);
      } else if (cp.event === 'lap_finished' && this.checkpoints.lastLapTimeSec !== null) {
        if (this.storage !== undefined) {
          saveBestLapIfFaster(this.checkpoints.lastLapTimeSec, this.timeOfDay, this.storage);
        } else {
          saveBestLapIfFaster(this.checkpoints.lastLapTimeSec, this.timeOfDay);
        }
        this.callbacks.onLapFinished?.(
          this.checkpoints.lastLapTimeSec,
          this.checkpoints.isNewBestLap,
        );
        this.renderCar = { ...this.car };
        this.accumulatorSec = 0;
        this.setPhase('finished');
        return this.getSnapshot();
      }
    }

    // Interpolate renderCar between prevCar and car using remaining accumulator fraction
    const alpha = Math.max(0, Math.min(1, this.accumulatorSec / FIXED_PHYSICS_DT));
    this.renderCar = interpolateCarState(this.prevCar, this.car, alpha);

    return this.getSnapshot();
  }

  public getSnapshot(): RaceSnapshot {
    return {
      phase: this.phase,
      timeOfDay: this.timeOfDay,
      cameraMode: this.cameraMode,
      headlightMode: this.headlightMode,
      car: { ...this.car },
      renderCar: { ...this.renderCar },
      countdown: { ...this.countdown },
      checkpoints: { ...this.checkpoints },
      speedMph: getSpeedMph(this.car.velocity),
      rpm: getEngineRpm(this.car.velocity),
      gear: getGear(this.car.velocity),
      collidedThisStep: this.collidedThisStep,
    };
  }

  public dispose(): void {
    this.unsubscribeInput();
    this.input.releaseAll();
  }
}
