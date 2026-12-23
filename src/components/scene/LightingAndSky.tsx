import { useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sky, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { ENVIRONMENT_POSITIONS } from '../../game/constants';
import type { RaceSnapshot, TimeOfDay } from '../../game/types';

interface LightingAndSkyProps {
  timeOfDay: TimeOfDay;
  snapshotRef: MutableRefObject<RaceSnapshot>;
}

/**
 * Day / Night lighting rig, atmospheric sky/stars, Sun/Moon meshes,
 * and a shadow-casting directional light that tracks the car across the 800x800 circuit.
 */
export function LightingAndSky({ timeOfDay, snapshotRef }: LightingAndSkyProps) {
  const isDay = timeOfDay === 'day';
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const targetObj = useRef<THREE.Object3D>(new THREE.Object3D());

  useFrame(() => {
    const light = dirLightRef.current;
    if (!light) return;
    const { renderCar, phase } = snapshotRef.current;
    const focusX = phase === 'menu' ? 0 : renderCar.x;
    const focusZ = phase === 'menu' ? -40 : renderCar.z;

    if (isDay) {
      light.position.set(focusX + 140, 220, focusZ + 140);
    } else {
      light.position.set(focusX - 120, 180, focusZ - 120);
    }
    targetObj.current.position.set(focusX, 0, focusZ);
    targetObj.current.updateMatrixWorld();
    light.target = targetObj.current;
  });

  return (
    <>
      <primitive object={targetObj.current} />
      <color attach="background" args={[isDay ? '#87ceeb' : '#070d20']} />
      <fog attach="fog" args={[isDay ? '#b8dcf0' : '#0c152e', isDay ? 280 : 360, isDay ? 1500 : 1750]} />

      {isDay ? (
        <Sky
          sunPosition={ENVIRONMENT_POSITIONS.sun}
          turbidity={4.5}
          rayleigh={1.1}
          mieCoefficient={0.004}
          mieDirectionalG={0.8}
        />
      ) : (
        <Stars radius={900} depth={140} count={3200} factor={5} saturation={0.2} fade speed={0.4} />
      )}

      {/* Ambient & Hemisphere fill — balanced moonlight fill in Night Mode without washing out night atmosphere */}
      <ambientLight intensity={isDay ? 0.42 : 0.45} color={isDay ? '#f8fafc' : '#7c93b8'} />
      <hemisphereLight
        args={[isDay ? '#bae6fd' : '#6082b6', isDay ? '#365314' : '#1e293b', isDay ? 0.65 : 0.65]}
      />

      {/* Main Sunlight / Moonlight with crisp car-tracking shadow frustum */}
      <directionalLight
        ref={dirLightRef}
        position={isDay ? [250, 350, 250] : [-250, 250, -250]}
        intensity={isDay ? 2.1 : 1.15}
        color={isDay ? '#fff8e6' : '#bfd9ff'}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0005}
        shadow-camera-near={20}
        shadow-camera-far={700}
        shadow-camera-left={-220}
        shadow-camera-right={220}
        shadow-camera-top={220}
        shadow-camera-bottom={-220}
      />

      {/* Sun (Day) or Moon (Night) at exact environment.cpp coordinates */}
      {isDay ? (
        <mesh position={ENVIRONMENT_POSITIONS.sun}>
          <sphereGeometry args={[28, 28, 28]} />
          <meshStandardMaterial
            color="#fff7cc"
            emissive="#facc15"
            emissiveIntensity={2.2}
            roughness={0.2}
          />
        </mesh>
      ) : (
        <mesh position={ENVIRONMENT_POSITIONS.moon}>
          <sphereGeometry args={[18, 28, 28]} />
          <meshStandardMaterial
            color="#f1f5f9"
            emissive="#cbd5e1"
            emissiveIntensity={1.6}
            roughness={0.6}
          />
        </mesh>
      )}
    </>
  );
}
