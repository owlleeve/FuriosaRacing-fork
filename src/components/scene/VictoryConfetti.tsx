import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ENVIRONMENT_POSITIONS } from '../../game/constants';

interface VictoryConfettiProps {
  active: boolean;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  active: boolean;
}

const TOTAL_PARTICLES = ENVIRONMENT_POSITIONS.maxConfettiPerCannon * 2;

/**
 * Dual victory confetti cannons at (200, 0, 100) and (280, 10, 100)
 * reconstructed from environment.cpp::initConfetti & updateAndDrawConfetti.
 */
export function VictoryConfetti({ active }: VictoryConfettiProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const particlesRef = useRef<Particle[]>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || !active) return;

    const perCannon = ENVIRONMENT_POSITIONS.maxConfettiPerCannon;
    const c1 = ENVIRONMENT_POSITIONS.confettiCannon1;
    const c2 = ENVIRONMENT_POSITIONS.confettiCannon2;
    const list: Particle[] = [];
    const color = new THREE.Color();

    for (let i = 0; i < TOTAL_PARTICLES; i += 1) {
      const origin = i < perCannon ? c1 : c2;
      list.push({
        x: origin[0],
        y: origin[1],
        z: origin[2],
        vx: (Math.random() * 20 - 10) * 0.12,
        vy: (Math.random() * 30 + 12) * 0.25,
        vz: (Math.random() * 20 - 10) * 0.12,
        rx: Math.random() * Math.PI,
        ry: Math.random() * Math.PI,
        active: true,
      });
      color.setHSL(Math.random(), 0.9, 0.58);
      mesh.setColorAt(i, color);
    }

    particlesRef.current = list;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [active]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh || !active) return;

    const dt60 = Math.min(delta, 0.05) * 60;
    const particles = particlesRef.current;

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (p.active) {
        p.x += p.vx * dt60;
        p.y += p.vy * dt60;
        p.z += p.vz * dt60;
        p.vy -= 0.1 * dt60;
        p.rx += 0.12 * dt60;
        p.ry += 0.09 * dt60;

        if (p.y < -1) {
          p.active = false;
        }
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rx, p.ry, 0);
        dummy.scale.set(1.8, 0.9, 0.25);
      } else {
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0, 0, 0);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, TOTAL_PARTICLES]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.35} metalness={0.1} />
    </instancedMesh>
  );
}
