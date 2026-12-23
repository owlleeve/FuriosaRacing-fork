import { useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { racingAudio } from '../../game/audio';
import type { RaceEngine } from '../../game/engine';
import { getNormalizedSpeed } from '../../game/physics';
import type { LoadedTextures, RaceSnapshot } from '../../game/types';
import { CameraRig } from './CameraRig';
import { Environment } from './Environment';
import { LightingAndSky } from './LightingAndSky';
import { RaceCar } from './RaceCar';
import { StartGantry } from './StartGantry';
import { Track } from './Track';
import { VictoryConfetti } from './VictoryConfetti';

interface RaceWorldProps {
  engine: RaceEngine;
  textures: LoadedTextures;
  uiSnapshot: RaceSnapshot;
  snapshotRef: MutableRefObject<RaceSnapshot>;
  onUiSync: (snap: RaceSnapshot) => void;
}

/**
 * Single authoritative 3D simulation + rendering root.
 * Calls engine.step() EXACTLY ONCE per animation frame and feeds all 3D meshes.
 */
export function RaceWorld({
  engine,
  textures,
  uiSnapshot,
  snapshotRef,
  onUiSync,
}: RaceWorldProps) {
  const uiSyncAccumRef = useRef(0);

  useFrame((_, delta) => {
    // Advance single RaceEngine instance exactly once per frame
    const next = engine.step(delta, performance.now());
    const prev = snapshotRef.current;
    snapshotRef.current = next;

    // Modulate procedural engine synth from live car velocity
    const input = engine.input.getState();
    racingAudio.updateEngine(
      next.phase === 'racing' ? getNormalizedSpeed(next.car.velocity) : 0,
      next.phase === 'racing' && input.accelerate,
    );

    // Sync React UI immediately on discrete changes, or at ~15Hz for smooth HUD numbers
    uiSyncAccumRef.current += delta;
    const discreteChanged =
      prev.phase !== next.phase ||
      prev.timeOfDay !== next.timeOfDay ||
      prev.cameraMode !== next.cameraMode ||
      prev.headlightMode !== next.headlightMode ||
      prev.countdown.lightRow !== next.countdown.lightRow ||
      prev.checkpoints.currentCheckpoint !== next.checkpoints.currentCheckpoint;

    if (discreteChanged || uiSyncAccumRef.current >= 0.065) {
      uiSyncAccumRef.current = 0;
      onUiSync(next);
    }
  });

  return (
    <>
      <LightingAndSky timeOfDay={uiSnapshot.timeOfDay} snapshotRef={snapshotRef} />
      <Track timeOfDay={uiSnapshot.timeOfDay} />
      <StartGantry lightRow={uiSnapshot.countdown.lightRow} />
      <Environment textures={textures} timeOfDay={uiSnapshot.timeOfDay} />
      <RaceCar
        snapshotRef={snapshotRef}
        getInputState={() => engine.input.getState()}
        timeOfDay={uiSnapshot.timeOfDay}
        headlightMode={uiSnapshot.headlightMode}
        isFpv={uiSnapshot.cameraMode === 'fpv'}
      />
      <VictoryConfetti active={uiSnapshot.phase === 'finished'} />
      <CameraRig snapshotRef={snapshotRef} getInputState={() => engine.input.getState()} />
    </>
  );
}
