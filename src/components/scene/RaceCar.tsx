import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DEG_TO_RAD } from '../../game/constants';
import type { ControlInputState, HeadlightMode, RaceSnapshot, TimeOfDay } from '../../game/types';

interface RaceCarProps {
  snapshotRef: MutableRefObject<RaceSnapshot>;
  getInputState: () => ControlInputState;
  timeOfDay: TimeOfDay;
  headlightMode: HeadlightMode;
  isFpv: boolean;
}

interface WheelProps {
  position: [number, number, number];
  steerRef?: MutableRefObject<THREE.Group | null>;
  spinRef: MutableRefObject<THREE.Group | null>;
}

const SPOKE_ANGLES = [0, 72, 144, 216, 288].map((deg) => deg * DEG_TO_RAD);

function RaceWheel({ position, steerRef, spinRef }: WheelProps) {
  return (
    <group
      position={position}
      ref={(el) => {
        if (steerRef) steerRef.current = el;
      }}
    >
      {/* Rotate 90 deg around Y so wheel axle aligns with local X */}
      <group rotation={[0, Math.PI / 2, 0]}>
        <group
          ref={(el) => {
            spinRef.current = el;
          }}
        >
          {/* Rubber tire */}
          <mesh castShadow>
            <torusGeometry args={[0.62, 0.3, 14, 28]} />
            <meshStandardMaterial color="#15171c" roughness={0.85} metalness={0.08} />
          </mesh>
          {/* Outer alloy rim */}
          <mesh>
            <torusGeometry args={[0.34, 0.12, 10, 24]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.22} metalness={0.88} />
          </mesh>
          {/* 5-spoke silver rim */}
          {SPOKE_ANGLES.map((rad, idx) => (
            <mesh key={idx} rotation={[0, 0, rad]} position={[0, 0, 0]}>
              <mesh position={[0, 0.22, 0]}>
                <boxGeometry args={[0.07, 0.3, 0.06]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.85} />
              </mesh>
            </mesh>
          ))}
          {/* Center hub */}
          <mesh>
            <sphereGeometry args={[0.11, 12, 10]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.25} metalness={0.9} />
          </mesh>
        </group>

        {/* Stationary orange brake caliper */}
        <mesh position={[0.08, 0.32, 0]}>
          <boxGeometry args={[0.12, 0.18, 0.25]} />
          <meshStandardMaterial color="#ea580c" roughness={0.35} metalness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Procedural 3D Racecar reconstructed from car.cpp with PBR materials.
 * Purely reads transform, wheel steering, wheel spin, and headlight state from RaceEngine.
 */
export function RaceCar({
  snapshotRef,
  getInputState,
  timeOfDay,
  headlightMode,
  isFpv,
}: RaceCarProps) {
  const carGroupRef = useRef<THREE.Group>(null);
  const bodyTiltRef = useRef<THREE.Group>(null);
  const flSteerRef = useRef<THREE.Group | null>(null);
  const frSteerRef = useRef<THREE.Group | null>(null);
  const flSpinRef = useRef<THREE.Group | null>(null);
  const frSpinRef = useRef<THREE.Group | null>(null);
  const rlSpinRef = useRef<THREE.Group | null>(null);
  const rrSpinRef = useRef<THREE.Group | null>(null);

  const leftSpotRef = useRef<THREE.SpotLight>(null);
  const rightSpotRef = useRef<THREE.SpotLight>(null);
  const leftLensMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const rightLensMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const tailLeftMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const tailRightMatRef = useRef<THREE.MeshStandardMaterial>(null);

  // SpotLight targets mounted inside the car local frame so beams follow steering
  const leftTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(-1.15, -1.8, -18);
    return obj;
  }, []);

  const rightTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(1.15, -1.8, -18);
    return obj;
  }, []);

  // Determine whether headlights are ON based on the 4 C++ modes:
  // 0 = Off, 1 = Low Beam, 2 = High Beam, 3 = Auto (On at Night, Off in Day)
  const headlightsActive =
    headlightMode === 1 ||
    headlightMode === 2 ||
    (headlightMode === 3 && timeOfDay === 'night');
  const isHighBeam = headlightMode === 2 || (headlightMode === 3 && timeOfDay === 'night');

  useFrame((_, delta) => {
    const root = carGroupRef.current;
    if (!root) return;

    const snap = snapshotRef.current;
    // Read fixed-timestep interpolated pose from RaceEngine (single authority, zero jitter)
    const car = snap.renderCar;
    const input = getInputState();

    // Sync world transform directly from RaceEngine (no secondary physics!)
    root.position.set(car.x, car.y, car.z);
    root.rotation.set(0, car.angleX * DEG_TO_RAD, 0);

    // Subtle visual suspension roll on steering (purely cosmetic)
    if (bodyTiltRef.current) {
      const targetRoll = -(car.wheelAngle / 35) * (Math.abs(car.velocity) / 3) * 0.045;
      bodyTiltRef.current.rotation.z = THREE.MathUtils.lerp(
        bodyTiltRef.current.rotation.z,
        targetRoll,
        Math.min(1, delta * 10),
      );
    }

    // Front wheel steering angle & 4-wheel spin rotation
    const steerRad = car.wheelAngle * DEG_TO_RAD;
    if (flSteerRef.current) flSteerRef.current.rotation.y = steerRad;
    if (frSteerRef.current) frSteerRef.current.rotation.y = steerRad;

    const spin = -car.wheelSpin;
    if (flSpinRef.current) flSpinRef.current.rotation.z = spin;
    if (frSpinRef.current) frSpinRef.current.rotation.z = spin;
    if (rlSpinRef.current) rlSpinRef.current.rotation.z = spin;
    if (rrSpinRef.current) rrSpinRef.current.rotation.z = spin;

    // Update spotlight pitch & intensity from headlightMode + car.angleY
    const targetY = headlightMode === 1 ? -3.4 : -1.8;
    const targetZ = headlightMode === 1 ? -16 : -28;
    leftTarget.position.set(-1.15, targetY, targetZ);
    rightTarget.position.set(1.15, targetY, targetZ);

    const spotIntensity = headlightsActive ? (isHighBeam ? 950 : 520) : 0;
    const spotDistance = isHighBeam ? 240 : 155;
    const spotAngle = isHighBeam ? 0.58 : 0.48;

    if (leftSpotRef.current) {
      leftSpotRef.current.intensity = spotIntensity;
      leftSpotRef.current.distance = spotDistance;
      leftSpotRef.current.angle = spotAngle;
      leftSpotRef.current.target = leftTarget;
    }
    if (rightSpotRef.current) {
      rightSpotRef.current.intensity = spotIntensity;
      rightSpotRef.current.distance = spotDistance;
      rightSpotRef.current.angle = spotAngle;
      rightSpotRef.current.target = rightTarget;
    }

    // Emissive lenses & brake lights
    const headEmissive = headlightsActive ? (isHighBeam ? 3.2 : 2.0) : 0.05;
    if (leftLensMatRef.current) leftLensMatRef.current.emissiveIntensity = headEmissive;
    if (rightLensMatRef.current) rightLensMatRef.current.emissiveIntensity = headEmissive;

    const braking = input.brakeReverse || car.velocity < -0.05;
    const tailEmissive = braking ? 3.2 : headlightsActive ? 1.2 : 0.35;
    if (tailLeftMatRef.current) tailLeftMatRef.current.emissiveIntensity = tailEmissive;
    if (tailRightMatRef.current) tailRightMatRef.current.emissiveIntensity = tailEmissive;
  });

  return (
    <group ref={carGroupRef} name="furiosa-racecar">
      {/* Match car.cpp: rotate 180 deg around Y, scale 3x, lift y=+1 inside scaled space */}
      <group rotation={[0, Math.PI, 0]} scale={[3, 3, 3]}>
        <group position={[0, 1.0, 0]}>
          {/* Headlight spotlight targets */}
          <primitive object={leftTarget} />
          <primitive object={rightTarget} />

          {/* Left & Right Headlight SpotLights */}
          <spotLight
            ref={leftSpotRef}
            position={[-1.15, 0.48, -3.95]}
            color="#eef6ff"
            intensity={0}
            distance={200}
            angle={0.55}
            penumbra={0.55}
            decay={1.4}
          />
          <spotLight
            ref={rightSpotRef}
            position={[1.15, 0.48, -3.95]}
            color="#eef6ff"
            intensity={0}
            distance={200}
            angle={0.55}
            penumbra={0.55}
            decay={1.4}
          />

          {/* Car Body (tilts slightly on cornering) */}
          <group ref={bodyTiltRef}>
            {/* Underbody & exhaust */}
            <mesh position={[0, -0.3, 0]} castShadow>
              <boxGeometry args={[3.2, 0.08, 7.0]} />
              <meshStandardMaterial color="#0f1116" roughness={0.85} metalness={0.2} />
            </mesh>
            <mesh position={[0, -0.3, -3.3]}>
              <boxGeometry args={[2.8, 0.1, 0.8]} />
              <meshStandardMaterial color="#1e222b" roughness={0.7} metalness={0.3} />
            </mesh>
            <mesh position={[-0.6, -0.28, 3.8]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.1, 0.1, 0.35, 12]} />
              <meshStandardMaterial color="#64748b" roughness={0.25} metalness={0.9} />
            </mesh>

            {/* Main Chassis & Lower Body */}
            <mesh position={[0, -0.18, 0]} castShadow receiveShadow>
              <boxGeometry args={[3.6, 0.2, 7.6]} />
              <meshPhysicalMaterial color="#1d4ed8" roughness={0.24} metalness={0.55} clearcoat={0.9} />
            </mesh>
            <mesh position={[0, 0.26, -0.1]} castShadow receiveShadow>
              <boxGeometry args={[3.5, 0.72, 7.4]} />
              <meshPhysicalMaterial color="#2563eb" roughness={0.2} metalness={0.5} clearcoat={1.0} />
            </mesh>

            {/* Wheel Fenders */}
            <mesh position={[-1.92, 0.22, -2.2]} castShadow>
              <boxGeometry args={[0.28, 0.55, 1.8]} />
              <meshPhysicalMaterial color="#2563eb" roughness={0.2} metalness={0.5} clearcoat={1.0} />
            </mesh>
            <mesh position={[1.92, 0.22, -2.2]} castShadow>
              <boxGeometry args={[0.28, 0.55, 1.8]} />
              <meshPhysicalMaterial color="#2563eb" roughness={0.2} metalness={0.5} clearcoat={1.0} />
            </mesh>
            <mesh position={[-1.92, 0.22, 2.1]} castShadow>
              <boxGeometry args={[0.28, 0.6, 2.0]} />
              <meshPhysicalMaterial color="#2563eb" roughness={0.2} metalness={0.5} clearcoat={1.0} />
            </mesh>
            <mesh position={[1.92, 0.22, 2.1]} castShadow>
              <boxGeometry args={[0.28, 0.6, 2.0]} />
              <meshPhysicalMaterial color="#2563eb" roughness={0.2} metalness={0.5} clearcoat={1.0} />
            </mesh>

            {/* Hood & Hood Vents */}
            <mesh position={[0, 0.63, -2.2]} castShadow receiveShadow>
              <boxGeometry args={[3.4, 0.12, 3.0]} />
              <meshPhysicalMaterial color="#3b82f6" roughness={0.18} metalness={0.48} clearcoat={1.0} />
            </mesh>
            <mesh position={[0, 0.68, -0.9]} castShadow>
              <boxGeometry args={[3.4, 0.1, 1.0]} />
              <meshPhysicalMaterial color="#2563eb" roughness={0.2} metalness={0.5} clearcoat={1.0} />
            </mesh>
            <mesh position={[-0.65, 0.71, -2.0]}>
              <boxGeometry args={[0.7, 0.08, 1.0]} />
              <meshStandardMaterial color="#0f172a" roughness={0.6} metalness={0.4} />
            </mesh>
            <mesh position={[0.65, 0.71, -2.0]}>
              <boxGeometry args={[0.7, 0.08, 1.0]} />
              <meshStandardMaterial color="#0f172a" roughness={0.6} metalness={0.4} />
            </mesh>

            {/* Roof & Cabin Dome */}
            <mesh position={[0, 1.42, 0.5]} castShadow>
              <boxGeometry args={[3.2, 0.14, 3.5]} />
              <meshPhysicalMaterial color="#3b82f6" roughness={0.18} metalness={0.48} clearcoat={1.0} />
            </mesh>
            <mesh position={[0, 1.36, 0.5]} scale={[3.1, 0.3, 3.3]} castShadow>
              <sphereGeometry args={[0.52, 16, 10]} />
              <meshPhysicalMaterial color="#60a5fa" roughness={0.18} metalness={0.45} clearcoat={1.0} />
            </mesh>

            {/* Rear Deck & Back Panel */}
            <mesh position={[0, 1.05, 2.85]} rotation={[-30 * DEG_TO_RAD, 0, 0]} castShadow>
              <boxGeometry args={[3.2, 0.12, 1.4]} />
              <meshPhysicalMaterial color="#2563eb" roughness={0.2} metalness={0.5} clearcoat={1.0} />
            </mesh>
            <mesh position={[0, 0.7, 3.5]} castShadow>
              <boxGeometry args={[3.2, 0.7, 0.18]} />
              <meshPhysicalMaterial color="#1d4ed8" roughness={0.24} metalness={0.55} clearcoat={0.9} />
            </mesh>

            {/* Front & Rear Bumpers + Splitter */}
            <mesh position={[0, -0.05, -3.9]} castShadow>
              <boxGeometry args={[3.5, 0.3, 0.2]} />
              <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.35} />
            </mesh>
            <mesh position={[0, -0.25, -3.85]}>
              <boxGeometry args={[3.3, 0.08, 0.3]} />
              <meshStandardMaterial color="#090d16" roughness={0.7} metalness={0.2} />
            </mesh>
            <mesh position={[0, 0.05, 3.75]} castShadow>
              <boxGeometry args={[3.4, 0.55, 0.22]} />
              <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.35} />
            </mesh>

            {/* Front Grille */}
            <mesh position={[0, 0.1, -3.92]}>
              <boxGeometry args={[2.6, 0.5, 0.1]} />
              <meshStandardMaterial color="#0b0f19" roughness={0.7} metalness={0.3} />
            </mesh>
            <mesh position={[0, 0.18, -3.95]}>
              <boxGeometry args={[0.38, 0.22, 0.08]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.2} metalness={0.9} />
            </mesh>

            {/* Headlights (Left & Right) */}
            <mesh position={[-1.15, 0.42, -3.82]}>
              <boxGeometry args={[0.9, 0.38, 0.14]} />
              <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.5} />
            </mesh>
            <mesh position={[-1.15, 0.42, -3.87]}>
              <boxGeometry args={[0.82, 0.3, 0.08]} />
              <meshStandardMaterial
                ref={leftLensMatRef}
                color="#e0f2fe"
                emissive="#bae6fd"
                emissiveIntensity={0.05}
                roughness={0.1}
              />
            </mesh>
            <mesh position={[1.15, 0.42, -3.82]}>
              <boxGeometry args={[0.9, 0.38, 0.14]} />
              <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.5} />
            </mesh>
            <mesh position={[1.15, 0.42, -3.87]}>
              <boxGeometry args={[0.82, 0.3, 0.08]} />
              <meshStandardMaterial
                ref={rightLensMatRef}
                color="#e0f2fe"
                emissive="#bae6fd"
                emissiveIntensity={0.05}
                roughness={0.1}
              />
            </mesh>

            {/* Taillights (Left & Right — glow brighter when braking) */}
            <mesh position={[-1.1, 0.8, 3.76]}>
              <boxGeometry args={[0.9, 0.4, 0.14]} />
              <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.5} />
            </mesh>
            <mesh position={[-1.1, 0.8, 3.8]}>
              <boxGeometry args={[0.82, 0.32, 0.08]} />
              <meshStandardMaterial
                ref={tailLeftMatRef}
                color="#dc2626"
                emissive="#ef4444"
                emissiveIntensity={0.35}
                roughness={0.2}
              />
            </mesh>
            <mesh position={[1.1, 0.8, 3.76]}>
              <boxGeometry args={[0.9, 0.4, 0.14]} />
              <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.5} />
            </mesh>
            <mesh position={[1.1, 0.8, 3.8]}>
              <boxGeometry args={[0.82, 0.32, 0.08]} />
              <meshStandardMaterial
                ref={tailRightMatRef}
                color="#dc2626"
                emissive="#ef4444"
                emissiveIntensity={0.35}
                roughness={0.2}
              />
            </mesh>

            {/* Tinted Windows + A-Pillars */}
            <mesh position={[0, 1.08, -1.28]} rotation={[55 * DEG_TO_RAD, 0, 0]}>
              <boxGeometry args={[3.0, 0.08, 1.6]} />
              <meshPhysicalMaterial
                color="#0c192c"
                roughness={0.08}
                metalness={0.15}
                transparent
                opacity={0.72}
              />
            </mesh>
            <mesh position={[0, 1.05, 2.4]} rotation={[-38 * DEG_TO_RAD, 0, 0]}>
              <boxGeometry args={[3.0, 0.08, 1.3]} />
              <meshPhysicalMaterial
                color="#0c192c"
                roughness={0.08}
                metalness={0.15}
                transparent
                opacity={0.78}
              />
            </mesh>
            <mesh position={[-1.76, 1.05, 0.45]}>
              <boxGeometry args={[0.08, 0.58, 3.1]} />
              <meshPhysicalMaterial
                color="#0f2138"
                roughness={0.1}
                metalness={0.15}
                transparent
                opacity={0.68}
              />
            </mesh>
            <mesh position={[1.76, 1.05, 0.45]}>
              <boxGeometry args={[0.08, 0.58, 3.1]} />
              <meshPhysicalMaterial
                color="#0f2138"
                roughness={0.1}
                metalness={0.15}
                transparent
                opacity={0.68}
              />
            </mesh>
            {/* A-pillars */}
            <mesh position={[-1.62, 0.98, -1.18]} rotation={[-52 * DEG_TO_RAD, 0, 0]}>
              <boxGeometry args={[0.1, 0.1, 1.35]} />
              <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.5} />
            </mesh>
            <mesh position={[1.62, 0.98, -1.18]} rotation={[-52 * DEG_TO_RAD, 0, 0]}>
              <boxGeometry args={[0.1, 0.1, 1.35]} />
              <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.5} />
            </mesh>

            {/* Rear Spoiler */}
            <mesh position={[-1.0, 1.55, 2.85]} castShadow>
              <boxGeometry args={[0.12, 0.28, 0.12]} />
              <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.6} />
            </mesh>
            <mesh position={[1.0, 1.55, 2.85]} castShadow>
              <boxGeometry args={[0.12, 0.28, 0.12]} />
              <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.6} />
            </mesh>
            <mesh position={[0, 1.7, 2.85]} rotation={[-8 * DEG_TO_RAD, 0, 0]} castShadow>
              <boxGeometry args={[3.1, 0.14, 0.56]} />
              <meshPhysicalMaterial color="#1d4ed8" roughness={0.22} metalness={0.55} clearcoat={1.0} />
            </mesh>
            <mesh position={[-1.52, 1.7, 2.88]}>
              <boxGeometry args={[0.1, 0.22, 0.6]} />
              <meshStandardMaterial color="#0f172a" roughness={0.45} metalness={0.5} />
            </mesh>
            <mesh position={[1.52, 1.7, 2.88]}>
              <boxGeometry args={[0.1, 0.22, 0.6]} />
              <meshStandardMaterial color="#0f172a" roughness={0.45} metalness={0.5} />
            </mesh>

            {/* Side Mirrors & Door Handles */}
            <mesh position={[-1.84, 1.12, -1.55]} castShadow>
              <boxGeometry args={[0.35, 0.12, 0.22]} />
              <meshPhysicalMaterial color="#2563eb" roughness={0.2} metalness={0.5} clearcoat={1.0} />
            </mesh>
            <mesh position={[1.84, 1.12, -1.55]} castShadow>
              <boxGeometry args={[0.35, 0.12, 0.22]} />
              <meshPhysicalMaterial color="#2563eb" roughness={0.2} metalness={0.5} clearcoat={1.0} />
            </mesh>
            <mesh position={[-1.83, 0.6, -0.35]}>
              <boxGeometry args={[0.08, 0.08, 0.35]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.25} metalness={0.85} />
            </mesh>
            <mesh position={[1.83, 0.6, -0.35]}>
              <boxGeometry args={[0.08, 0.08, 0.35]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.25} metalness={0.85} />
            </mesh>

            {/* Driver silhouette (hidden in FPV to match car.cpp) */}
            {!isFpv ? (
              <group>
                <mesh position={[0, 0.5, 0]} scale={[0.6, 1.0, 0.6]}>
                  <sphereGeometry args={[0.5, 12, 10]} />
                  <meshStandardMaterial color="#1e3a8a" roughness={0.6} />
                </mesh>
                <mesh position={[0, 1.18, 0]} scale={[0.5, 0.5, 0.5]}>
                  <sphereGeometry args={[0.5, 12, 10]} />
                  <meshStandardMaterial color="#e2e8f0" roughness={0.3} metalness={0.2} />
                </mesh>
              </group>
            ) : null}
          </group>

          {/* 4 Wheels: front wheels steer, all 4 spin */}
          <RaceWheel position={[-1.88, -0.18, -2.3]} steerRef={flSteerRef} spinRef={flSpinRef} />
          <RaceWheel position={[1.88, -0.18, -2.3]} steerRef={frSteerRef} spinRef={frSpinRef} />
          <RaceWheel position={[-1.88, -0.18, 2.35]} spinRef={rlSpinRef} />
          <RaceWheel position={[1.88, -0.18, 2.35]} spinRef={rrSpinRef} />
        </group>
      </group>
    </group>
  );
}
