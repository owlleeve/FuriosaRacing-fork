import { describe, expect, it } from 'vitest';
import { NO_COLLISION } from '../collision';
import { CAR_SPAWN, PHYSICS } from '../constants';
import { RaceEngine } from '../engine';
import {
  createInitialCarState,
  getEngineRpm,
  getGear,
  getSpeedMph,
  stepCarPhysics,
} from '../physics';
import type { CollisionResult, ControlInputState } from '../types';

const IDLE_INPUT: ControlInputState = {
  accelerate: false,
  brakeReverse: false,
  steerLeft: false,
  steerRight: false,
  lookBehind: false,
  lookLeft: false,
  lookRight: false,
};

const NO_HIT = (): CollisionResult => NO_COLLISION;
const HEAD_ON_WALL = (): CollisionResult => ({
  collided: true,
  type: 'box',
  barrierIndex: 0,
  normalX: 0,
  normalZ: -1,
  penetration: 0.5,
});

describe('physics.ts', () => {
  it('spawns car at exact C++ coordinates (240, 0, -40)', () => {
    const car = createInitialCarState();
    expect(car.x).toBe(CAR_SPAWN.x);
    expect(car.y).toBe(CAR_SPAWN.y);
    expect(car.z).toBe(CAR_SPAWN.z);
    expect(car.angleX).toBe(0);
    expect(car.velocity).toBe(0);
  });

  it('accelerates up to maxVelocity and coasts back to zero', () => {
    let car = createInitialCarState();
    const gas: ControlInputState = { ...IDLE_INPUT, accelerate: true };

    for (let i = 0; i < 120; i += 1) {
      car = stepCarPhysics(car, gas, 1 / 60, { collisionCheck: NO_HIT }).car;
    }
    expect(car.velocity).toBeCloseTo(PHYSICS.maxVelocity, 5);
    expect(getSpeedMph(car.velocity)).toBe(120);
    expect(getEngineRpm(car.velocity)).toBe(360);
    expect(getGear(car.velocity)).toBe('D');

    for (let i = 0; i < 200; i += 1) {
      car = stepCarPhysics(car, IDLE_INPUT, 1 / 60, { collisionCheck: NO_HIT }).car;
    }
    expect(car.velocity).toBe(0);
    expect(getGear(car.velocity)).toBe('N');
  });

  it('keeps fixed-timestep RaceEngine simulation consistent across 30Hz, 60Hz, and 120Hz', () => {
    const runAtFps = (fps: number) => {
      const engine = new RaceEngine({ storage: null });
      engine.startRace('day');
      let now = 0;
      // Fast-forward countdown to green
      engine.step(0.016, now);
      for (let i = 0; i < 3; i += 1) {
        now += 1000;
        engine.step(1.0, now);
      }
      engine.input.handleKeyDown('w');
      engine.input.handleKeyDown('a');

      const totalFrames = fps; // 1.0 second of driving
      const dt = 1 / fps;
      for (let i = 0; i < totalFrames; i += 1) {
        now += dt * 1000;
        engine.step(dt, now);
      }
      const snap = engine.getSnapshot();
      engine.dispose();
      return snap.car;
    };

    const car30 = runAtFps(30);
    const car60 = runAtFps(60);
    const car120 = runAtFps(120);

    expect(car30.velocity).toBeCloseTo(car60.velocity, 3);
    expect(car120.velocity).toBeCloseTo(car60.velocity, 3);
    expect(car30.angleX).toBeCloseTo(car60.angleX, 2);
    expect(car120.angleX).toBeCloseTo(car60.angleX, 2);
    expect(car120.z).toBeCloseTo(car60.z, 1);
  });

  it('strictly locks car movement when countdown lock is active', () => {
    const start = createInitialCarState();
    const gasSteer: ControlInputState = { ...IDLE_INPUT, accelerate: true, steerLeft: true };

    const result = stepCarPhysics(start, gasSteer, 1 / 60, {
      locked: true,
      collisionCheck: NO_HIT,
    });

    expect(result.car.velocity).toBe(0);
    expect(result.car.x).toBe(start.x);
    expect(result.car.z).toBe(start.z);
    expect(result.car.angleX).toBe(start.angleX);
  });

  it('reflects head-on impact with exact C++ elasticity = 0.25', () => {
    const movingCar = { ...createInitialCarState(), velocity: 2.0 };
    const result = stepCarPhysics(movingCar, { ...IDLE_INPUT, accelerate: true }, 1 / 60, {
      collisionCheck: HEAD_ON_WALL,
    });

    expect(result.collision.collided).toBe(true);
    expect(result.car.velocity).toBeCloseTo(
      -(2.0 + PHYSICS.acceleration) * PHYSICS.collisionElasticity,
      5,
    );
  });

  it('produces lateral bounce momentum on diagonal bumper hit and remains controllable', () => {
    // Car heading 45 deg toward right straight wall (x=275..280, expanded x >= 270, normal = -X)
    const diagonalCar = {
      ...createInitialCarState(),
      x: 268.5,
      z: 20,
      angleX: 45,
      velocity: 2.8,
    };

    const hit = stepCarPhysics(diagonalCar, { ...IDLE_INPUT, accelerate: true }, 1 / 60);
    expect(hit.collision.collided).toBe(true);
    expect(hit.collision.normalX).toBeLessThan(-0.9);
    // Lateral bounce pushes car away from the right wall (-X direction)
    expect(hit.car.bounceVx).toBeLessThan(0);
    expect(hit.car.x).toBeLessThan(270);

    // Subsequent frame: car stays free of wall and responds to left steering
    const recover = stepCarPhysics(
      hit.car,
      { ...IDLE_INPUT, accelerate: true, steerLeft: true },
      1 / 60,
    );
    expect(recover.collision.collided).toBe(false);
    expect(recover.car.angleX).toBeGreaterThan(45);
  });

  it('clamps front wheelAngle to ±35° and centers on release', () => {
    let car = { ...createInitialCarState(), velocity: 1.5 };
    const turnLeft: ControlInputState = { ...IDLE_INPUT, accelerate: true, steerLeft: true };

    for (let i = 0; i < 20; i += 1) {
      car = stepCarPhysics(car, turnLeft, 1 / 60, { collisionCheck: NO_HIT }).car;
    }
    expect(car.wheelAngle).toBe(PHYSICS.maxWheelAngle);

    for (let i = 0; i < 20; i += 1) {
      car = stepCarPhysics(car, { ...IDLE_INPUT, accelerate: true }, 1 / 60, {
        collisionCheck: NO_HIT,
      }).car;
    }
    expect(car.wheelAngle).toBe(0);
  });
});
