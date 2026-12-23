import { AXIS_BARRIERS, COLLISION, CURVE_BARRIERS, RAD_TO_DEG } from './constants';
import type { AxisBarrier, CollisionResult, CurveSegment } from './types';

export const NO_COLLISION: CollisionResult = {
  collided: false,
  type: null,
  barrierIndex: -1,
  normalX: 0,
  normalZ: 0,
  penetration: 0,
};

/**
 * Exact TypeScript port of game.cpp::isInsideAnyBox.
 * Checks if point (x, z) is inside any axis-aligned box barrier expanded by `radius` (5.0).
 */
export function isInsideAnyBox(
  x: number,
  z: number,
  boxes: readonly AxisBarrier[] = AXIS_BARRIERS,
  radius: number = COLLISION.boxCarRadius,
): number {
  for (let i = 0; i < boxes.length; i += 1) {
    const box = boxes[i];
    const x1 = Math.min(box[0], box[3]) - radius;
    const x2 = Math.max(box[0], box[3]) + radius;
    const z1 = Math.min(box[2], box[5]) - radius;
    const z2 = Math.max(box[2], box[5]) + radius;

    if (x >= x1 && x <= x2 && z >= z1 && z <= z2) {
      return i;
    }
  }
  return -1;
}

/**
 * Normalizes any angle in degrees to [0, 360).
 */
function normalizeDegrees(angleDeg: number): number {
  const mod = angleDeg % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Exact TypeScript port of game.cpp::isWithinAngles.
 */
export function isWithinAngles(
  x: number,
  z: number,
  cx: number,
  cz: number,
  startAngleDeg: number,
  endAngleDeg: number,
): boolean {
  if (Math.abs(endAngleDeg - startAngleDeg) >= 360) {
    return true;
  }

  let angleToPoint = Math.atan2(z - cz, x - cx) * RAD_TO_DEG;
  if (angleToPoint < 0) {
    angleToPoint += 360;
  }

  const normalizedStart = normalizeDegrees(startAngleDeg);
  const normalizedEnd = normalizeDegrees(endAngleDeg);

  if (normalizedStart <= normalizedEnd) {
    return angleToPoint >= normalizedStart && angleToPoint <= normalizedEnd;
  }
  return angleToPoint >= normalizedStart || angleToPoint <= normalizedEnd;
}

/**
 * Exact TypeScript port of game.cpp::isInsideAnyCircle.
 * Checks if point (x, z) touches any curved annular barrier expanded by `carRadius` (6.0).
 */
export function isInsideAnyCircle(
  x: number,
  z: number,
  circles: readonly CurveSegment[] = CURVE_BARRIERS,
  carRadius: number = COLLISION.curveCarRadius,
): number {
  for (let i = 0; i < circles.length; i += 1) {
    const circle = circles[i];
    const cx = circle[0];
    const cz = circle[2];

    const outerRadius = circle[3] + carRadius;
    const innerRadius = Math.max(0, circle[4] - carRadius);

    const startAngleDeg = circle[5] * RAD_TO_DEG;
    const endAngleDeg = circle[6] * RAD_TO_DEG;

    const outerRadiusSq = outerRadius * outerRadius;
    const innerRadiusSq = innerRadius * innerRadius;

    const dx = x - cx;
    const dz = z - cz;
    const distSq = dx * dx + dz * dz;

    if (
      distSq <= outerRadiusSq &&
      distSq >= innerRadiusSq &&
      isWithinAngles(x, z, cx, cz, startAngleDeg, endAngleDeg)
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * Computes outward surface normal and penetration depth for an AABB barrier collision.
 */
function computeBoxCollisionDetails(
  x: number,
  z: number,
  box: AxisBarrier,
  radius: number,
): { normalX: number; normalZ: number; penetration: number } {
  const minX = Math.min(box[0], box[3]);
  const maxX = Math.max(box[0], box[3]);
  const minZ = Math.min(box[2], box[5]);
  const maxZ = Math.max(box[2], box[5]);

  // Closest point on the solid (unexpanded) box
  const clampedX = Math.max(minX, Math.min(x, maxX));
  const clampedZ = Math.max(minZ, Math.min(z, maxZ));

  const dx = x - clampedX;
  const dz = z - clampedZ;
  const distSq = dx * dx + dz * dz;

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    // Use exact expanded AABB minimum penetration along dominant normal axis for clean separation
    const nx = dx / dist;
    const nz = dz / dist;
    const penetration = Math.max(0.05, radius - dist);
    return { normalX: nx, normalZ: nz, penetration };
  }

  // Fallback if car center penetrated inside the raw box: push out along nearest face
  const penLeft = x - (minX - radius);
  const penRight = maxX + radius - x;
  const penBottom = z - (minZ - radius);
  const penTop = maxZ + radius - z;
  const minPen = Math.min(penLeft, penRight, penBottom, penTop);

  if (minPen === penLeft) return { normalX: -1, normalZ: 0, penetration: penLeft };
  if (minPen === penRight) return { normalX: 1, normalZ: 0, penetration: penRight };
  if (minPen === penBottom) return { normalX: 0, normalZ: -1, penetration: penBottom };
  return { normalX: 0, normalZ: 1, penetration: penTop };
}

/**
 * Computes radial outward surface normal and penetration depth for a curved annular barrier.
 */
function computeCurveCollisionDetails(
  x: number,
  z: number,
  circle: CurveSegment,
  carRadius: number,
): { normalX: number; normalZ: number; penetration: number } {
  const cx = circle[0];
  const cz = circle[2];
  const rawOuter = circle[3];
  const rawInner = circle[4];
  const expandedOuter = rawOuter + carRadius;
  const expandedInner = Math.max(0, rawInner - carRadius);

  const dx = x - cx;
  const dz = z - cz;
  const dist = Math.sqrt(dx * dx + dz * dz);

  if (dist < 1e-6) {
    return { normalX: 1, normalZ: 0, penetration: expandedOuter };
  }

  const rx = dx / dist;
  const rz = dz / dist;
  const midRadius = (rawOuter + rawInner) * 0.5;

  // If car is on the outer side of the wall (or solid pillar where rawInner === 0), push radially outward
  if (rawInner <= 0.001 || dist >= midRadius) {
    return {
      normalX: rx,
      normalZ: rz,
      penetration: Math.max(0.05, expandedOuter - dist),
    };
  }

  // Car is on the inner side of the curved barrier -> push radially inward toward track center
  return {
    normalX: -rx,
    normalZ: -rz,
    penetration: Math.max(0.05, dist - expandedInner),
  };
}

/**
 * Unified track collision detector against all straight and curved barriers,
 * returning exact outward surface normal and penetration depth for elastic bounce physics.
 */
export function checkTrackCollision(
  x: number,
  z: number,
  boxes: readonly AxisBarrier[] = AXIS_BARRIERS,
  circles: readonly CurveSegment[] = CURVE_BARRIERS,
): CollisionResult {
  const boxIndex = isInsideAnyBox(x, z, boxes);
  if (boxIndex !== -1) {
    const details = computeBoxCollisionDetails(x, z, boxes[boxIndex], COLLISION.boxCarRadius);
    return {
      collided: true,
      type: 'box',
      barrierIndex: boxIndex,
      ...details,
    };
  }

  const curveIndex = isInsideAnyCircle(x, z, circles);
  if (curveIndex !== -1) {
    const details = computeCurveCollisionDetails(x, z, circles[curveIndex], COLLISION.curveCarRadius);
    return {
      collided: true,
      type: 'curve',
      barrierIndex: curveIndex,
      ...details,
    };
  }

  return NO_COLLISION;
}
