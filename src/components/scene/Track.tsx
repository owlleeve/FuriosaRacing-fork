import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  AXIS_BARRIERS,
  CURVE_BARRIERS,
  TRACK_CURVES,
  TRACK_QUADS,
} from '../../game/constants';
import type { TimeOfDay } from '../../game/types';
import { createCurvedWallGeometry, createRingSectorGeometry } from './geometry';

interface TrackProps {
  timeOfDay: TimeOfDay;
}

/**
 * Full Furiosa Racing circuit reconstructed 1:1 from track.cpp constants:
 * - 8 straight asphalt quads + 9 curved ring/sector segments
 * - 17 straight axis-aligned barriers + 13 curved barrier walls
 * - Checkered start/finish line at X in [200, 280], Z in [-5, +5]
 */
export function Track({ timeOfDay }: TrackProps) {
  const isDay = timeOfDay === 'day';

  // Straight road quad boxes computed from TRACK_QUADS
  const straightSegments = useMemo(
    () =>
      TRACK_QUADS.map((quad) => {
        const xs = [quad[0][0], quad[1][0], quad[2][0], quad[3][0]];
        const zs = [quad[0][2], quad[1][2], quad[2][2], quad[3][2]];
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minZ = Math.min(...zs);
        const maxZ = Math.max(...zs);
        return {
          cx: (minX + maxX) * 0.5,
          cz: (minZ + maxZ) * 0.5,
          w: maxX - minX,
          d: maxZ - minZ,
        };
      }),
    [],
  );

  // Curved road geometries from TRACK_CURVES
  const curveRoadGeos = useMemo(
    () =>
      TRACK_CURVES.map((c) => ({
        pos: [c[0], c[1] + 0.02, c[2]] as [number, number, number],
        geo: createRingSectorGeometry(c[4], c[3], c[5], c[6], 56),
      })),
    [],
  );

  // Straight barrier transforms from AXIS_BARRIERS
  const straightBarriers = useMemo(
    () =>
      AXIS_BARRIERS.map((b, i) => {
        const minX = Math.min(b[0], b[3]);
        const maxX = Math.max(b[0], b[3]);
        const minY = Math.min(b[1], b[4]);
        const maxY = Math.max(b[1], b[4]);
        const minZ = Math.min(b[2], b[5]);
        const maxZ = Math.max(b[2], b[5]);
        return {
          pos: [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5] as [
            number,
            number,
            number,
          ],
          size: [maxX - minX, maxY - minY, maxZ - minZ] as [number, number, number],
          isRed: i % 2 === 0,
        };
      }),
    [],
  );

  // Curved barrier geometries from CURVE_BARRIERS
  const curvedBarriers = useMemo(
    () =>
      CURVE_BARRIERS.map((c, i) => ({
        pos: [c[0], 0, c[2]] as [number, number, number],
        geo: createCurvedWallGeometry(c[4], c[3], c[1], c[5], c[6], 56),
        isRed: i % 2 === 0,
      })),
    [],
  );

  // Start/Finish checkered canvas texture (2 rows x 20 squares, X in [200,280], Z in [-5,5])
  const startFinishTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const cols = 20;
      const rows = 2;
      const cw = canvas.width / cols;
      const rh = canvas.height / rows;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#e8edf3' : '#1c212b';
          ctx.fillRect(c * cw, r * rh, cw + 0.5, rh + 0.5);
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      curveRoadGeos.forEach((item) => item.geo.dispose());
      curvedBarriers.forEach((item) => item.geo.dispose());
      startFinishTexture.dispose();
    };
  }, [curveRoadGeos, curvedBarriers, startFinishTexture]);

  const asphaltProps = {
    color: isDay ? '#62666d' : '#484e59',
    roughness: isDay ? 0.88 : 0.68,
    metalness: isDay ? 0.02 : 0.06,
  };

  return (
    <group name="furiosa-track">
      {/* Straight Road Surfaces */}
      {straightSegments.map((seg, idx) => (
        <mesh
          key={`road-q-${idx}`}
          position={[seg.cx, 0.04, seg.cz]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[seg.w, seg.d]} />
          <meshStandardMaterial {...asphaltProps} />
        </mesh>
      ))}

      {/* Curved Road Surfaces */}
      {curveRoadGeos.map((item, idx) => (
        <mesh
          key={`road-c-${idx}`}
          geometry={item.geo}
          position={item.pos}
          receiveShadow
        >
          <meshStandardMaterial {...asphaltProps} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {/* Start / Finish Checkered Line (X: 200..280, Z: -5..5) */}
      <mesh position={[240, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[80, 10]} />
        <meshStandardMaterial
          map={startFinishTexture}
          roughness={0.65}
          metalness={0.03}
        />
      </mesh>

      {/* Straight Axis-Aligned Barriers */}
      {straightBarriers.map((b, idx) => (
        <mesh
          key={`bar-a-${idx}`}
          position={b.pos}
          castShadow
          receiveShadow
        >
          <boxGeometry args={b.size} />
          <meshStandardMaterial
            color={b.isRed ? '#d62828' : '#232730'}
            roughness={0.6}
            metalness={0.12}
          />
        </mesh>
      ))}

      {/* Curved Barriers */}
      {curvedBarriers.map((b, idx) => (
        <mesh
          key={`bar-c-${idx}`}
          geometry={b.geo}
          position={b.pos}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={b.isRed ? '#d62828' : '#232730'}
            roughness={0.6}
            metalness={0.12}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}
