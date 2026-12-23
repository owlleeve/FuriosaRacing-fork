import type { AxisBarrier, CurveSegment, TrackQuad, TreeDefinition, Vec3Tuple } from './types';

/**
 * Exact gameplay, track, barrier, and environment constants ported from:
 * - globals.cpp
 * - game.cpp
 * - track.cpp
 * - environment.cpp
 */

export const PI = Math.PI;
export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

/** Reference tick rate from C++ glutTimerFunc(16, update, 0) (~60 FPS) */
export const REFERENCE_FPS = 60;
export const MAX_DELTA_SEC = 0.05; // Clamp large frame spikes (e.g. tab switch)

/** Spawn transform (globals.cpp, game.cpp::switchToMainGame) */
export const CAR_SPAWN = {
  x: 240,
  y: 0,
  z: -40,
  angleX: 0,
  angleYLowBeam: -1.25,
  angleYHighBeam: -1.0,
} as const;

/** Car physics parameters (globals.cpp, game.cpp::update) */
export const PHYSICS = {
  acceleration: 0.05,
  deceleration: 0.02,
  maxVelocity: 3.0,
  turnSpeed: 0.75,
  maxWheelAngle: 35.0,
  wheelAngleStep: 6.5,
  steeringBasePower: 2.2,
  steeringSpeedPenalty: 0.7,
  steeringMinPower: 1.25,
  collisionElasticity: 0.25,
  /** C++ drawHUDGauge(): mph = |velocity * 40|, rpm = |velocity * 120| */
  speedToMph: 40,
  speedToRpm: 120,
  /** C++ noclip debug arrow key step sizes */
  noclipStepSize: 1.0,
  noclipTurnSize: 5.0,
} as const;

/** Collision radii (game.cpp::isInsideAnyBox & isInsideAnyCircle) */
export const COLLISION = {
  boxCarRadius: 5.0,
  curveCarRadius: 6.0,
} as const;

/** Countdown start light timing (globals.cpp, track.cpp, game.cpp) */
export const COUNTDOWN = {
  initialLightRow: -1,
  greenLightRow: 3,
  stepIntervalSec: 1.0, // C++ lightUpdateTime = 1000ms
  totalRows: 4,
  lightsPerRow: 6,
} as const;

/** Total sequential checkpoints before finish line (0..6, finish at 7) */
export const TOTAL_CHECKPOINTS = 6;

/**
 * Axis-aligned straight barriers ported from track.cpp::axisBarriers.
 * Duplicate entry #17 (identical to #16) is preserved in geometry bounds without double-checking.
 */
export const AXIS_BARRIERS: readonly AxisBarrier[] = [
  [-75, 0, -320, -200, 2.5, -325],
  [-80, 0, -112.5, -75, 2.5, -320],
  [-200, 0, -325, -205, 2.5, 200],
  [-205, 0, 200, -40, 2.5, 205],
  [-205, 0, 275, -35, 2.5, 280],
  [-275, 0, 200, -280, 2.5, -395],
  [2.5, 0, -55, -2.5, 2.5, -395],
  [80, 0, -112.5, 75, 2.5, -317.5],
  [125, 0, 200, 120, 2.5, 280],
  [160, 0, -235, 200, 2.5, -240],
  [160, 0, -240, 240, 2.5, -245],
  [160, 0, -160, 205, 2.5, -165],
  [200, 0, 195, 195, 2.5, 280],
  [200, 0, -160, 205, 2.5, 125],
  [280, 0, -160, 275, 2.5, 120],
  [240, 0, -400, -280, 2.5, -395],
  [240, 0, -322.5, 75, 2.5, -317.5],
] as const;

/**
 * Curved barriers ported from track.cpp::curveBarriers.
 * Format: [centerX, centerY, centerZ, outerRadius, innerRadius, startAngleRad, endAngleRad]
 */
export const CURVE_BARRIERS: readonly CurveSegment[] = [
  [80, 2.5, 280, 120, 115, 0, PI],
  [80, 2.5, 280, 45, 40, 0, PI],
  [-40, 2.5, 280, 80, 75, (3 * PI) / 2, 2 * PI],
  [-200, 2.5, 200, 80, 75, PI / 2, PI],
  [240, 2.5, -320, 80, 75, (3 * PI) / 2, (5 * PI) / 2],
  [160, 2.5, -240, 80, 75, PI / 2, PI],
  [200, 2.5, -160, 80, 75, (3 * PI) / 2, 2 * PI],
  [0, 2.5, 0, 140, 135, 1.6875 * PI, 3.3125 * PI],
  [0, 2.5, 0, 60, 55, 1.5125 * PI, 3.4875 * PI],
  [200, 2.5, 120, 80, 75, 0, PI / 2],
  [200, 2.5, 200, 80, 75, PI, (3 * PI) / 2],
  [80, 2.5, -240, 5, 0, (3 * PI) / 2, 2 * PI],
  [160, 2.5, -240, 5, 0, PI / 2, (3 * PI) / 2],
] as const;

/**
 * Straight track surface quads ported from track.cpp::trackQuads
 * (duplicate index 2 omitted since it is identical to index 0).
 */
export const TRACK_QUADS: readonly TrackQuad[] = [
  [[280, 0, -160], [280, 0, 120], [200, 0, 120], [200, 0, -160], [0, 1, 0]],
  [[200, 0, 200], [200, 0, 280], [120, 0, 280], [120, 0, 200], [0, 1, 0]],
  [[-40, 0, 200], [-40, 0, 280], [-200, 0, 280], [-200, 0, 200], [0, 1, 0]],
  [[-200, 0, 200], [-280, 0, 200], [-280, 0, -400], [-200, 0, -400], [0, 1, 0]],
  [[-80, 0, -400], [-80, 0, -320], [-200, 0, -320], [-200, 0, -400], [0, 1, 0]],
  [[240, 0, -400], [240, 0, -240], [-80, 0, -240], [-80, 0, -400], [0, 1, 0]],
  [[200, 0, -240], [200, 0, -160], [160, 0, -160], [160, 0, -240], [0, 1, 0]],
  [[-80, 0, -240], [-80, 0, -120], [80, 0, -120], [80, 0, -240], [0, 1, 0]],
] as const;

/**
 * Curved track surfaces ported from track.cpp::trackCurves.
 * Format: [centerX, centerY, centerZ, outerRadius, innerRadius, startAngleRad, endAngleRad]
 */
export const TRACK_CURVES: readonly CurveSegment[] = [
  [80, 0, 280, 120, 40, 0, PI],
  [-40, 0, 280, 80, 0, (3 * PI) / 2, 2 * PI],
  [-200, 0, 200, 80, 0, PI / 2, PI],
  [240, 0, -320, 80, 0, (3 * PI) / 2, (5 * PI) / 2],
  [160, 0, -240, 80, 0, PI / 2, PI],
  [200, 0, -160, 80, 0, (3 * PI) / 2, 2 * PI],
  [0, 0, 0, 140, 60, 0, 2 * PI],
  [200, 0, 120, 80, 0, 0, PI / 2],
  [200, 0, 200, 80, 0, PI, (3 * PI) / 2],
] as const;

/** Environment placements ported from environment.cpp & game.cpp */
export const ENVIRONMENT_POSITIONS = {
  trophy: [0, 0, 0] as Vec3Tuple,
  billboard: { x: 325, z: -60, poleHeight: 18, width: 50, height: 30 },
  hill: { x: -200, y: 0, z: 450, scale: 90 },
  sun: [400, 300, 1000] as Vec3Tuple,
  moon: [-400, 300, -1000] as Vec3Tuple,
  confettiCannon1: [200, 0, 100] as Vec3Tuple,
  confettiCannon2: [280, 10, 100] as Vec3Tuple,
  maxConfettiPerCannon: 100,
} as const;

/** Hand-placed trees from environment.cpp */
export const DEFAULT_TREES: readonly TreeDefinition[] = [
  { x: 253, y: 0, z: 196, trunkHeight: 5.6, treeHeight: 10.3 },
  { x: 230, y: 0, z: 326, trunkHeight: 6.7, treeHeight: 9.5 },
  { x: 174, y: 0, z: 87, trunkHeight: 7.3, treeHeight: 12.3 },
  { x: 160, y: 0, z: 120, trunkHeight: 6.2, treeHeight: 10.7 },
  { x: 156, y: 0, z: -50, trunkHeight: 7.1, treeHeight: 12.6 },
  { x: 80, y: 0, z: 280, trunkHeight: 8.4, treeHeight: 12.5 },
  { x: 10, y: 0, z: 180, trunkHeight: 9.5, treeHeight: 14.3 },
  { x: -90, y: 8, z: 360, trunkHeight: 5.6, treeHeight: 13.1 },
  { x: -140, y: 0, z: 310, trunkHeight: 7.0, treeHeight: 12.0 },
  { x: -160, y: 0, z: 160, trunkHeight: 5.6, treeHeight: 13.1 },
  { x: -150, y: 0, z: 36, trunkHeight: 7.2, treeHeight: 12.2 },
  { x: -185, y: 0, z: -86, trunkHeight: 7.1, treeHeight: 12.5 },
  { x: -150, y: 0, z: -175, trunkHeight: 7.8, treeHeight: 12.3 },
] as const;

/** Storage key for LocalStorage Best Lap persistence */
export const BEST_LAP_STORAGE_KEY = 'furiosa_racing_best_lap_v1';
