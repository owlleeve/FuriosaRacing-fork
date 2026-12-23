import { useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DEG_TO_RAD } from '../../game/constants';
import type { ControlInputState, RaceSnapshot } from '../../game/types';

interface CameraRigProps {
  snapshotRef: MutableRefObject<RaceSnapshot>;
  getInputState: () => ControlInputState;
}

/**
 * Smooth modern camera rig anchored to RaceEngine's interpolated `renderCar`:
 * - Menu orbiting overview (matches ui.cpp)
 * - Third Person View (TPV): anchored to interpolated car position with smooth heading lag
 *   (eliminates car-vs-camera translational jitter at 30/60/120/144Hz)
 * - First Person View (FPV) cockpit camera
 * - Rear View (C), Left View (Q), Right View (E)
 */
export function CameraRig({ snapshotRef, getInputState }: CameraRigProps) {
  const menuAngleRef = useRef(0.35);
  const smoothHeadingDegRef = useRef(0);
  const currentOffset = useRef(new THREE.Vector3(0, 25, -66));
  const desiredOffset = useRef(new THREE.Vector3(0, 25, -66));
  const lookTarget = useRef(new THREE.Vector3(240, 8, -40));
  const prevPhaseRef = useRef<string>('');

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const snap = snapshotRef.current;
    const car = snap.renderCar;
    const { cameraMode, phase } = snap;
    const input = getInputState();

    // Orbiting overview camera while in Menu
    if (phase === 'menu') {
      menuAngleRef.current += dt * 0.16;
      const radius = 420;
      const camX = Math.sin(menuAngleRef.current) * radius;
      const camZ = Math.cos(menuAngleRef.current) * radius;
      state.camera.position.set(camX, 175, camZ);
      state.camera.lookAt(0, 12, -40);
      smoothHeadingDegRef.current = car.angleX;
      prevPhaseRef.current = phase;
      return;
    }

    const justLeftMenu = prevPhaseRef.current === 'menu';
    prevPhaseRef.current = phase;

    if (justLeftMenu || phase === 'countdown') {
      smoothHeadingDegRef.current = car.angleX;
    } else {
      // Smooth heading follow without translational lag/jitter
      const headingLerp = 1 - Math.exp(-12.0 * dt);
      smoothHeadingDegRef.current += (car.angleX - smoothHeadingDegRef.current) * headingLerp;
    }

    const isFpv = cameraMode === 'fpv';

    if (isFpv) {
      const rad = car.angleX * DEG_TO_RAD;
      const fwdX = Math.sin(rad);
      const fwdZ = Math.cos(rad);
      const leftX = fwdZ;
      const leftZ = -fwdX;

      const eyeX = car.x + fwdX * 1.2;
      const eyeY = car.y + 8.2;
      const eyeZ = car.z + fwdZ * 1.2;
      state.camera.position.set(eyeX, eyeY, eyeZ);

      if (input.lookBehind) {
        lookTarget.current.set(eyeX - fwdX * 45, eyeY - 1.5, eyeZ - fwdZ * 45);
      } else if (input.lookLeft) {
        lookTarget.current.set(eyeX + leftX * 45, eyeY - 1.0, eyeZ + leftZ * 45);
      } else if (input.lookRight) {
        lookTarget.current.set(eyeX - leftX * 45, eyeY - 1.0, eyeZ - leftZ * 45);
      } else {
        lookTarget.current.set(eyeX + fwdX * 55, eyeY - 1.8, eyeZ + fwdZ * 55);
      }
      state.camera.lookAt(lookTarget.current);
      return;
    }

    // Third Person View (TPV): compute local offset from smooth heading, anchored to interpolated car
    const rad = smoothHeadingDegRef.current * DEG_TO_RAD;
    const fwdX = Math.sin(rad);
    const fwdZ = Math.cos(rad);
    const leftX = fwdZ;
    const leftZ = -fwdX;

    const chaseDist = 66;
    const chaseHeight = 25;
    const sideOffset = 65;

    if (input.lookBehind) {
      desiredOffset.current.set(fwdX * chaseDist, chaseHeight, fwdZ * chaseDist);
      lookTarget.current.set(car.x, car.y + 8, car.z);
    } else if (input.lookLeft) {
      desiredOffset.current.set(leftX * sideOffset, chaseHeight, leftZ * sideOffset);
      lookTarget.current.set(car.x, car.y + 8, car.z);
    } else if (input.lookRight) {
      desiredOffset.current.set(-leftX * sideOffset, chaseHeight, -leftZ * sideOffset);
      lookTarget.current.set(car.x, car.y + 8, car.z);
    } else {
      desiredOffset.current.set(-fwdX * chaseDist, chaseHeight, -fwdZ * chaseDist);
      lookTarget.current.set(car.x + fwdX * 14, car.y + 8.5, car.z + fwdZ * 14);
    }

    if (justLeftMenu || phase === 'countdown') {
      currentOffset.current.copy(desiredOffset.current);
    } else {
      // Smooth offset transitions when switching Rear/Left/Right views
      const offsetLerp = 1 - Math.exp(-16.0 * dt);
      currentOffset.current.lerp(desiredOffset.current, offsetLerp);
    }

    state.camera.position.set(
      car.x + currentOffset.current.x,
      car.y + currentOffset.current.y,
      car.z + currentOffset.current.z,
    );
    state.camera.lookAt(lookTarget.current);
  });

  return null;
}
