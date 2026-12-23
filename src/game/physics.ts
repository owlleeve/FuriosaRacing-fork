import { checkTrackCollision, NO_COLLISION } from './collision';
import { CAR_SPAWN, DEG_TO_RAD, MAX_DELTA_SEC, PHYSICS, REFERENCE_FPS } from './constants';
import type { CarState, CollisionResult, ControlInputState, HeadlightMode } from './types';

export interface PhysicsStepOptions {
  /** True during countdown before green light (car cannot move or steer) */
  locked?: boolean;
  /** Optional collision checker override (useful for isolated unit tests) */
  collisionCheck?: (x: number, z: number) => CollisionResult;
}

export interface PhysicsStepResult {
  car: CarState;
  collision: CollisionResult;
}

/** Lateral tire friction decay per 60Hz tick for residual bumper bounce momentum */
const BOUNCE_DECAY_PER_TICK = 0.88;
const BOUNCE_EPSILON = 0.015;
const SEPARATION_MARGIN = 0.12;

export function createInitialCarState(headlightMode: HeadlightMode = 3): CarState {
  return {
    x: CAR_SPAWN.x,
    y: CAR_SPAWN.y,
    z: CAR_SPAWN.z,
    angleX: CAR_SPAWN.angleX,
    angleY: headlightMode === 1 ? CAR_SPAWN.angleYLowBeam : CAR_SPAWN.angleYHighBeam,
    velocity: 0,
    bounceVx: 0,
    bounceVz: 0,
    wheelAngle: 0,
    wheelSpin: 0,
  };
}

/**
 * Normalizes frame delta time to C++ 60Hz reference tick (16.67ms = 1.0 tick).
 * Clamps large frame drops to avoid tunneling through barriers.
 */
export function normalizeDeltaToTicks(deltaSec: number): number {
  if (!Number.isFinite(deltaSec) || deltaSec <= 0) {
    return 0;
  }
  return Math.min(deltaSec, MAX_DELTA_SEC) * REFERENCE_FPS;
}

function centerWheelAngle(currentWheelAngle: number, step: number): number {
  if (currentWheelAngle < 0) {
    return Math.min(currentWheelAngle + step, 0);
  }
  if (currentWheelAngle > 0) {
    return Math.max(currentWheelAngle - step, 0);
  }
  return 0;
}

/**
 * Linearly interpolates between previous and current CarState for jitter-free rendering.
 */
export function interpolateCarState(prev: CarState, curr: CarState, alpha: number): CarState {
  const t = Math.max(0, Math.min(1, alpha));
  return {
    ...curr,
    x: prev.x + (curr.x - prev.x) * t,
    y: prev.y + (curr.y - prev.y) * t,
    z: prev.z + (curr.z - prev.z) * t,
    angleX: prev.angleX + (curr.angleX - prev.angleX) * t,
    wheelAngle: prev.wheelAngle + (curr.wheelAngle - prev.wheelAngle) * t,
    wheelSpin: prev.wheelSpin + (curr.wheelSpin - prev.wheelSpin) * t,
  };
}

/**
 * Steps car physics forward by `deltaSec` using exact C++ Furiosa Racing handling
 * and surface-normal elastic bumper reflection (elasticity = 0.25).
 */
export function stepCarPhysics(
  car: CarState,
  input: ControlInputState,
  deltaSec: number,
  options: PhysicsStepOptions = {},
): PhysicsStepResult {
  const dtScale = normalizeDeltaToTicks(deltaSec);

  if (dtScale === 0) {
    return { car: { ...car }, collision: NO_COLLISION };
  }

  const wheelStep = PHYSICS.wheelAngleStep * dtScale;

  // Modern countdown lock: car remains stationary until green light
  if (options.locked) {
    return {
      car: {
        ...car,
        velocity: 0,
        bounceVx: 0,
        bounceVz: 0,
        wheelAngle: centerWheelAngle(car.wheelAngle, wheelStep),
      },
      collision: NO_COLLISION,
    };
  }

  let { x, z, angleX, velocity, bounceVx, bounceVz, wheelAngle, wheelSpin } = car;

  // 1. Longitudinal velocity (acceleration=0.05 / deceleration=0.02 / maxVelocity=3.0)
  if (input.accelerate && !input.brakeReverse) {
    velocity += PHYSICS.acceleration * dtScale;
    if (velocity > PHYSICS.maxVelocity) {
      velocity = PHYSICS.maxVelocity;
    }
  } else if (input.brakeReverse && !input.accelerate) {
    velocity -= PHYSICS.deceleration * dtScale;
    if (velocity < -PHYSICS.maxVelocity) {
      velocity = -PHYSICS.maxVelocity;
    }
  } else {
    const decelStep = PHYSICS.deceleration * dtScale;
    if (velocity > 0) {
      velocity -= decelStep;
    } else if (velocity < 0) {
      velocity += decelStep;
    }
    if (Math.abs(velocity) < decelStep) {
      velocity = 0;
    }
  }

  // 2. Steering & front wheel angle (exact C++ game.cpp::update formula)
  const steeringLeftOnly = input.steerLeft && !input.steerRight;
  const steeringRightOnly = input.steerRight && !input.steerLeft;

  if (velocity !== 0 && (steeringLeftOnly || steeringRightOnly)) {
    const speedFactor = Math.abs(velocity) / PHYSICS.maxVelocity;
    const steeringPower = Math.max(
      PHYSICS.steeringMinPower,
      PHYSICS.steeringBasePower - PHYSICS.steeringSpeedPenalty * speedFactor,
    );
    const turnAdjustment =
      PHYSICS.turnSpeed * steeringPower * (velocity > 0 ? 1 : -1) * dtScale;

    if (steeringLeftOnly) {
      angleX += turnAdjustment;
      wheelAngle = Math.min(wheelAngle + wheelStep, PHYSICS.maxWheelAngle);
    } else if (steeringRightOnly) {
      angleX -= turnAdjustment;
      wheelAngle = Math.max(wheelAngle - wheelStep, -PHYSICS.maxWheelAngle);
    }
  } else {
    wheelAngle = centerWheelAngle(wheelAngle, wheelStep);
  }

  // 3. Decay residual lateral bounce momentum via tire grip
  const decay = Math.pow(BOUNCE_DECAY_PER_TICK, dtScale);
  bounceVx *= decay;
  bounceVz *= decay;
  if (Math.abs(bounceVx) < BOUNCE_EPSILON) bounceVx = 0;
  if (Math.abs(bounceVz) < BOUNCE_EPSILON) bounceVz = 0;

  // 4. Proposed world displacement (heading velocity + bounce momentum)
  const rad = angleX * DEG_TO_RAD;
  const sinA = Math.sin(rad);
  const cosA = Math.cos(rad);

  const vx = velocity * sinA + bounceVx;
  const vz = velocity * cosA + bounceVz;

  const proposedX = x + vx * dtScale;
  const proposedZ = z + vz * dtScale;

  const detectCollision = options.collisionCheck ?? checkTrackCollision;
  const collision = detectCollision(proposedX, proposedZ);

  if (!collision.collided) {
    x = proposedX;
    z = proposedZ;
  } else {
    // Surface-normal elastic reflection (elasticity = 0.25 from C++)
    let nx = collision.normalX;
    let nz = collision.normalZ;

    // Fallback normal opposite to velocity if custom test mock omitted normal
    if (nx === 0 && nz === 0) {
      nx = -sinA;
      nz = -cosA;
    }

    const vn = vx * nx + vz * nz; // Negative when moving into barrier
    const e = PHYSICS.collisionElasticity;

    // Reflect incoming velocity vector across barrier surface normal
    let rvx = vx;
    let rvz = vz;
    if (vn < 0) {
      const impulse = -(1 + e) * vn;
      rvx = vx + impulse * nx;
      rvz = vz + impulse * nz;
    } else {
      // Already moving away or zero normal speed: apply slight outward push
      rvx = -vx * e + nx * 0.15;
      rvz = -vz * e + nz * 0.15;
    }

    // Decompose reflected velocity into car-heading scalar velocity + lateral bounce vector
    // Note: For pure head-on (n = -fwd), reflectedFwd = -e * velocity and bounceV = (0, 0)!
    const reflectedFwd = rvx * sinA + rvz * cosA;
    velocity = Math.max(-PHYSICS.maxVelocity, Math.min(PHYSICS.maxVelocity, reflectedFwd));
    bounceVx = rvx - velocity * sinA;
    bounceVz = rvz - velocity * cosA;

    // Cleanly separate car outside the barrier along surface normal to prevent sticking/jitter
    const sep = collision.penetration + SEPARATION_MARGIN;
    const sepX = proposedX + nx * sep;
    const sepZ = proposedZ + nz * sep;

    if (!detectCollision(sepX, sepZ).collided) {
      x = sepX;
      z = sepZ;
    } else {
      // Corner case (two barriers meeting): try stepping from pre-collision position along normal
      const fallbackX = x + nx * SEPARATION_MARGIN;
      const fallbackZ = z + nz * SEPARATION_MARGIN;
      if (!detectCollision(fallbackX, fallbackZ).collided) {
        x = fallbackX;
        z = fallbackZ;
      }
    }
  }

  // 5. Wheel spin rotation
  wheelSpin += velocity * dtScale * 0.25;

  return {
    car: {
      ...car,
      x,
      z,
      angleX,
      velocity,
      bounceVx,
      bounceVz,
      wheelAngle,
      wheelSpin,
    },
    collision,
  };
}

/** Speed in MPH matching car.cpp::drawHUDGauge (|velocity * 40|) */
export function getSpeedMph(velocity: number): number {
  return Math.abs(Math.trunc(velocity * PHYSICS.speedToMph));
}

/** RPM reading matching car.cpp::drawHUDGauge (|velocity * 120|) */
export function getEngineRpm(velocity: number): number {
  return Math.abs(Math.trunc(velocity * PHYSICS.speedToRpm));
}

/** Normalized speed in [0, 1] for audio engine and RPM bars */
export function getNormalizedSpeed(velocity: number): number {
  return Math.min(1, Math.abs(velocity) / PHYSICS.maxVelocity);
}

/** Gear indicator matching car.cpp::drawHUDGauge */
export function getGear(velocity: number): 'D' | 'R' | 'N' {
  if (velocity < -0.01) return 'R';
  if (velocity > 0.01) return 'D';
  return 'N';
}
