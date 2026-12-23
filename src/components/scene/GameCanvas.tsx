import { Suspense, type MutableRefObject } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import type { RaceEngine } from '../../game/engine';
import type { LoadedTextures, RaceSnapshot } from '../../game/types';
import { RaceWorld } from './RaceWorld';

interface GameCanvasProps {
  engine: RaceEngine;
  textures: LoadedTextures | null;
  uiSnapshot: RaceSnapshot;
  snapshotRef: MutableRefObject<RaceSnapshot>;
  onUiSync: (snap: RaceSnapshot) => void;
}

/**
 * Core React Three Fiber canvas with PBR tone mapping, shadows, and single RaceWorld loop.
 */
export function GameCanvas({
  engine,
  textures,
  uiSnapshot,
  snapshotRef,
  onUiSync,
}: GameCanvasProps) {
  return (
    <div className="canvas-container">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 65, near: 0.5, far: 2600, position: [0, 175, 420] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
      >
        <Suspense fallback={null}>
          {textures ? (
            <RaceWorld
              engine={engine}
              textures={textures}
              uiSnapshot={uiSnapshot}
              snapshotRef={snapshotRef}
              onUiSync={onUiSync}
            />
          ) : null}
        </Suspense>
      </Canvas>
    </div>
  );
}
