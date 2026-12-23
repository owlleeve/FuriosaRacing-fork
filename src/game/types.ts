import type * as THREE from 'three';

export type TimeOfDay = 'day' | 'night';

export type CameraMode = 'tpv' | 'fpv';

export type HeadlightMode = 0 | 1 | 2 | 3; // 0: Off, 1: Low, 2: High, 3: Auto

export type GamePhase = 'loading' | 'menu' | 'countdown' | 'racing' | 'paused' | 'finished';

export type TextureAssetId = 'grass' | 'billboard';

export interface AssetManifestEntry {
  id: TextureAssetId;
  label: string;
  url: string;
  repeat?: [number, number];
}

export interface AssetLoadProgress {
  loaded: number;
  total: number;
  percent: number;
  currentLabel: string;
  done: boolean;
  error: string | null;
}

export interface LoadedTextures {
  grass: THREE.Texture;
  billboard: THREE.Texture;
}

export interface AudioStatus {
  unlocked: boolean;
  muted: boolean;
  bgmPlaying: boolean;
  engineRunning: boolean;
}

/** Axis-aligned box barrier matching C++ axisBarriers[][6]: [x1, y1, z1, x2, y2, z2] */
export type AxisBarrier = readonly [number, number, number, number, number, number];

/** Curved annular barrier/track matching C++ curveBarriers[][7]: [cx, cy, cz, outerR, innerR, startRad, endRad] */
export type CurveSegment = readonly [number, number, number, number, number, number, number];

/** Track quad matching C++ trackQuads[][5][3]: 4 vertices + normal */
export type Vec3Tuple = readonly [number, number, number];
export type TrackQuad = readonly [Vec3Tuple, Vec3Tuple, Vec3Tuple, Vec3Tuple, Vec3Tuple];

export interface TreeDefinition {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly trunkHeight: number;
  readonly treeHeight: number;
}

export interface CarState {
  x: number;
  y: number;
  z: number;
  /** Heading in degrees (0 = +Z, matching C++ angleX) */
  angleX: number;
  /** Headlight vertical pitch (matching C++ angleY) */
  angleY: number;
  /** Forward/reverse scalar speed (C++ range: -maxVelocity .. +maxVelocity) */
  velocity: number;
  /** Residual world-space bounce momentum from bumper impacts */
  bounceVx: number;
  bounceVz: number;
  /** Front wheel steering angle in degrees (-35 .. +35) */
  wheelAngle: number;
  /** Accumulated wheel rotation in radians (for 3D wheel spin) */
  wheelSpin: number;
}

export interface CollisionResult {
  collided: boolean;
  type: 'box' | 'curve' | null;
  barrierIndex: number;
  /** Outward unit surface normal pointing away from the barrier */
  normalX: number;
  normalZ: number;
  /** Penetration depth into the expanded barrier boundary */
  penetration: number;
}

export interface CheckpointState {
  /** 0 = before start, 1..6 = in-lap checkpoints, 7 = lap completed */
  currentCheckpoint: number;
  timerRunning: boolean;
  lapStartTimeMs: number | null;
  lapEndTimeMs: number | null;
  currentLapTimeSec: number;
  lastLapTimeSec: number | null;
  bestLapTimeSec: number | null;
  hasBestLapTime: boolean;
  isNewBestLap: boolean;
}

export interface CheckpointUpdateResult {
  state: CheckpointState;
  event: 'none' | 'lap_started' | 'checkpoint_passed' | 'lap_finished';
  passedCheckpointIndex: number | null;
}

export interface CountdownState {
  /** -1 = all off, 0 = red 1, 1 = red 2, 2 = yellow, 3 = green (GO) */
  lightRow: number;
  elapsedInStepSec: number;
  isLocked: boolean;
  finished: boolean;
}

export interface BestLapRecord {
  bestLapTimeSec: number;
  updatedAt: string;
  mode?: TimeOfDay;
}

export interface ControlInputState {
  accelerate: boolean;
  brakeReverse: boolean;
  steerLeft: boolean;
  steerRight: boolean;
  lookBehind: boolean;
  lookLeft: boolean;
  lookRight: boolean;
}

export type VirtualControlAction =
  | 'accelerate'
  | 'brakeReverse'
  | 'steerLeft'
  | 'steerRight'
  | 'lookBehind'
  | 'lookLeft'
  | 'lookRight';

export type DiscreteAction =
  | 'toggleFpv'
  | 'cycleHeadlight'
  | 'resetLap'
  | 'togglePause';

export interface RaceSnapshot {
  phase: GamePhase;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  headlightMode: HeadlightMode;
  car: CarState;
  /** Interpolated car transform for smooth rendering across variable FPS */
  renderCar: CarState;
  countdown: CountdownState;
  checkpoints: CheckpointState;
  speedMph: number;
  rpm: number;
  gear: 'D' | 'R' | 'N';
  collidedThisStep: boolean;
}
