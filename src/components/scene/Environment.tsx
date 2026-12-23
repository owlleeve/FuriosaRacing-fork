import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DEFAULT_TREES, ENVIRONMENT_POSITIONS } from '../../game/constants';
import type { LoadedTextures, TimeOfDay, TreeDefinition } from '../../game/types';
import { createBezierHillGeometry } from './geometry';

interface EnvironmentProps {
  textures: LoadedTextures;
  timeOfDay: TimeOfDay;
}

const INITIAL_CLOUDS: readonly [number, number, number][] = [
  [5.0, 5.0, 10.0],
  [-15.0, 7.0, 5.0],
  [10.0, 6.0, -10.0],
  [-20.0, 8.0, -5.0],
  [15.0, 5.0, 15.0],
  [-25.0, 7.0, 20.0],
];

const CLOUD_PARTS: readonly [number, number, number, number][] = [
  [0.0, 0.0, 0.0, 0.5],
  [0.6, 0.0, 0.3, 0.3],
  [-0.6, 0.0, 0.3, 0.4],
  [1.2, 0.0, -0.3, 0.3],
  [-1.2, 0.0, -0.3, 0.35],
  [0.0, 0.0, -0.6, 0.4],
  [0.6, 0.0, -0.9, 0.25],
  [-0.6, 0.0, -0.9, 0.3],
];

/** Deterministic PRNG so the 50 procedural outer trees are stable across reloads */
function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Full 3D environment reconstructed from environment.cpp:
 * - Grass ground plane (migrated smallgrass.webp)
 * - Trackside Billboard at (325, 0, -60) (migrated billboard.webp)
 * - Cubic Bezier Hill at (-200, 0, 450)
 * - Instanced Trees (13 default + 50 outer procedural = 63 trees in 4 draw calls)
 * - 6 drifting multi-sphere clouds
 * - Rotating Gold Trophy at (0, 0, 0) in the center of the roundabout
 */
export function Environment({ textures, timeOfDay }: EnvironmentProps) {
  const isDay = timeOfDay === 'day';

  const trunkInstRef = useRef<THREE.InstancedMesh>(null);
  const foliage0InstRef = useRef<THREE.InstancedMesh>(null);
  const foliage1InstRef = useRef<THREE.InstancedMesh>(null);
  const foliage2InstRef = useRef<THREE.InstancedMesh>(null);
  const trophyRef = useRef<THREE.Group>(null);
  const cloudRefs = useRef<(THREE.Group | null)[]>([]);
  const cloudZRef = useRef<number[]>(INITIAL_CLOUDS.map((c) => c[2]));

  const hillGeometry = useMemo(() => createBezierHillGeometry(24), []);

  useEffect(() => {
    return () => {
      hillGeometry.dispose();
    };
  }, [hillGeometry]);

  // Combine 13 handcrafted trees + 50 procedural outer trees (matching environment.cpp::drawTrees)
  const allTrees = useMemo<TreeDefinition[]>(() => {
    const rand = createSeededRandom(202604);
    const list: TreeDefinition[] = [...DEFAULT_TREES];

    for (let i = 0; i < 50; i += 1) {
      let x = 0;
      let z = 0;
      do {
        x = Math.floor(rand() * 1220) - 610;
        z = Math.floor(rand() * 1640) - 820;
      } while (x > -290 && x < 330 && z > -420 && z < 420);

      const trunkHeight = Math.floor(rand() * 4) + 6;
      const treeHeight = trunkHeight + Math.floor(rand() * 5) + 5;
      list.push({ x, y: 0, z, trunkHeight, treeHeight });
    }
    return list;
  }, []);

  // Populate instanced tree matrices once
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const foliageHeight = 20.0;

    allTrees.forEach((tree, i) => {
      // Trunk cylinder (unit height 1, radius 3)
      if (trunkInstRef.current) {
        dummy.position.set(tree.x, tree.y + tree.trunkHeight * 0.5, tree.z);
        dummy.scale.set(1, tree.trunkHeight, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        trunkInstRef.current.setMatrixAt(i, dummy.matrix);
      }

      // 3 foliage cone tiers matching environment.cpp::drawTree
      const refs = [foliage0InstRef.current, foliage1InstRef.current, foliage2InstRef.current];
      refs.forEach((mesh, tier) => {
        if (!mesh) return;
        const r = Math.max(2, tree.treeHeight - tier * 2.5);
        const h = foliageHeight - tier * 2.5;
        dummy.position.set(tree.x, tree.y + tree.trunkHeight * (tier + 1) + h * 0.5, tree.z);
        dummy.scale.set(r, h, r);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
    });

    [trunkInstRef.current, foliage0InstRef.current, foliage1InstRef.current, foliage2InstRef.current].forEach(
      (mesh) => {
        if (mesh) mesh.instanceMatrix.needsUpdate = true;
      },
    );
  }, [allTrees]);

  // Animate clouds & rotating trophy
  useFrame((_, delta) => {
    const dt60 = Math.min(delta, 0.05) * 60;

    if (trophyRef.current) {
      trophyRef.current.rotation.y += 2.0 * (Math.PI / 180) * dt60;
    }

    for (let i = 0; i < INITIAL_CLOUDS.length; i += 1) {
      cloudZRef.current[i] += 0.05 * dt60;
      if (cloudZRef.current[i] > 25.0) {
        cloudZRef.current[i] = -25.0;
      }
      const group = cloudRefs.current[i];
      if (group) {
        group.position.z = cloudZRef.current[i] * 40;
      }
    }
  });

  const bb = ENVIRONMENT_POSITIONS.billboard;
  const hill = ENVIRONMENT_POSITIONS.hill;

  return (
    <group name="furiosa-environment">
      {/* Grass Ground Plane using migrated smallgrass.webp */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]} receiveShadow>
        <planeGeometry args={[6000, 6000]} />
        <meshStandardMaterial
          map={textures.grass}
          roughness={0.94}
          metalness={0.02}
          color={isDay ? '#ffffff' : '#94a3b8'}
        />
      </mesh>

      {/* Cubic Bezier Hill at (-200, 0, 450), scale 90 */}
      <mesh
        geometry={hillGeometry}
        position={[hill.x, hill.y, hill.z]}
        scale={[hill.scale, hill.scale, hill.scale]}
        receiveShadow
        castShadow
      >
        <meshStandardMaterial
          map={textures.grass}
          roughness={0.92}
          metalness={0.02}
          color={isDay ? '#e2f5d8' : '#7c8ea6'}
        />
      </mesh>

      {/* Trackside Billboard at (325, 0, -60) using migrated billboard.webp */}
      <group position={[bb.x, 0, bb.z]}>
        {/* Two Steel Support Poles */}
        <mesh position={[2.0, (bb.poleHeight + bb.height + 1.5) * 0.5, -bb.width * 0.275]} castShadow>
          <cylinderGeometry args={[1.8, 1.8, bb.poleHeight + bb.height + 1.5, 16]} />
          <meshStandardMaterial color="#64748b" metalness={0.72} roughness={0.32} />
        </mesh>
        <mesh position={[2.0, (bb.poleHeight + bb.height + 1.5) * 0.5, bb.width * 0.275]} castShadow>
          <cylinderGeometry args={[1.8, 1.8, bb.poleHeight + bb.height + 1.5, 16]} />
          <meshStandardMaterial color="#64748b" metalness={0.72} roughness={0.32} />
        </mesh>

        {/* Backing Frame */}
        <mesh position={[0.7, bb.poleHeight + bb.height * 0.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.2, bb.height + 2.4, bb.width + 2.4]} />
          <meshStandardMaterial color="#1e293b" metalness={0.45} roughness={0.5} />
        </mesh>

        {/* Original Migrated Billboard Texture facing -X toward the track */}
        <mesh position={[0.0, bb.poleHeight + bb.height * 0.5, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[bb.width, bb.height]} />
          <meshStandardMaterial
            map={textures.billboard}
            roughness={0.45}
            metalness={0.05}
            emissive={isDay ? '#000000' : '#ffffff'}
            emissiveMap={textures.billboard}
            emissiveIntensity={isDay ? 0 : 0.45}
          />
        </mesh>
      </group>

      {/* Instanced Trees (63 trees rendered in 4 GPU draw calls) */}
      <instancedMesh
        ref={trunkInstRef}
        args={[undefined, undefined, allTrees.length]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[3, 3, 1, 10]} />
        <meshStandardMaterial color="#78350f" roughness={0.9} />
      </instancedMesh>
      <instancedMesh
        ref={foliage0InstRef}
        args={[undefined, undefined, allTrees.length]}
        castShadow
        receiveShadow
      >
        <coneGeometry args={[1, 1, 12]} />
        <meshStandardMaterial color={isDay ? '#166534' : '#1c5c34'} roughness={0.85} />
      </instancedMesh>
      <instancedMesh
        ref={foliage1InstRef}
        args={[undefined, undefined, allTrees.length]}
        castShadow
        receiveShadow
      >
        <coneGeometry args={[1, 1, 12]} />
        <meshStandardMaterial color={isDay ? '#15803d' : '#22703f'} roughness={0.85} />
      </instancedMesh>
      <instancedMesh
        ref={foliage2InstRef}
        args={[undefined, undefined, allTrees.length]}
        castShadow
        receiveShadow
      >
        <coneGeometry args={[1, 1, 12]} />
        <meshStandardMaterial color={isDay ? '#16a34a' : '#29854b'} roughness={0.85} />
      </instancedMesh>

      {/* 6 Animated Multi-Sphere Clouds */}
      {INITIAL_CLOUDS.map((pos, idx) => (
        <group
          key={`cloud-${idx}`}
          ref={(el) => {
            cloudRefs.current[idx] = el;
          }}
          position={[pos[0] * 40, pos[1] * 40, pos[2] * 40]}
          scale={[40, 40, 40]}
        >
          {CLOUD_PARTS.map((part, pIdx) => (
            <mesh key={pIdx} position={[part[0], part[1], part[2]]}>
              <sphereGeometry args={[part[3], 14, 12]} />
              <meshStandardMaterial
                color={isDay ? '#f1f5f9' : '#1e293b'}
                roughness={0.95}
                metalness={0}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Rotating Gold Trophy at Center Roundabout (0, 0, 0) */}
      <group ref={trophyRef} position={ENVIRONMENT_POSITIONS.trophy}>
        {/* Warm golden accent light so metallic gold stays vibrant in both Day and Night */}
        <pointLight
          position={[0, 88, 22]}
          color="#fde047"
          intensity={isDay ? 90 : 180}
          distance={170}
          decay={1.4}
        />
        {/* Base */}
        <mesh position={[0, 5, 0]} castShadow>
          <cylinderGeometry args={[16, 20, 10, 28]} />
          <meshStandardMaterial
            color="#d99a00"
            emissive="#8a5200"
            emissiveIntensity={isDay ? 0.16 : 0.34}
            metalness={0.58}
            roughness={0.32}
          />
        </mesh>
        {/* Neck */}
        <mesh position={[0, 22.5, 0]} castShadow>
          <cylinderGeometry args={[5, 12, 25, 28]} />
          <meshStandardMaterial
            color="#f5b800"
            emissive="#a16207"
            emissiveIntensity={isDay ? 0.18 : 0.38}
            metalness={0.62}
            roughness={0.28}
          />
        </mesh>
        {/* Lower Cup */}
        <mesh position={[0, 45, 0]} castShadow>
          <cylinderGeometry args={[30, 5, 20, 28]} />
          <meshStandardMaterial
            color="#facc15"
            emissive="#b45309"
            emissiveIntensity={isDay ? 0.18 : 0.38}
            metalness={0.6}
            roughness={0.28}
          />
        </mesh>
        {/* Upper Cup */}
        <mesh position={[0, 67.5, 0]} castShadow>
          <cylinderGeometry args={[32, 30, 25, 28]} />
          <meshStandardMaterial
            color="#ffd43b"
            emissive="#b45309"
            emissiveIntensity={isDay ? 0.2 : 0.42}
            metalness={0.62}
            roughness={0.26}
          />
        </mesh>
        {/* Decorative Rings */}
        <mesh position={[0, 65, 0]} rotation={[Math.PI / 4, Math.PI / 6, 0]}>
          <torusGeometry args={[31, 1.5, 12, 28]} />
          <meshStandardMaterial
            color="#f5b800"
            emissive="#a16207"
            emissiveIntensity={isDay ? 0.18 : 0.38}
            metalness={0.62}
            roughness={0.28}
          />
        </mesh>
        <mesh position={[0, 65, 0]} rotation={[-Math.PI / 4, Math.PI / 3, 0]}>
          <torusGeometry args={[31, 1.5, 12, 28]} />
          <meshStandardMaterial
            color="#f5b800"
            emissive="#a16207"
            emissiveIntensity={isDay ? 0.18 : 0.38}
            metalness={0.62}
            roughness={0.28}
          />
        </mesh>
      </group>
    </group>
  );
}
