import { useMemo } from 'react';
import { COUNTDOWN } from '../../game/constants';

interface StartGantryProps {
  /** Active countdown row from RaceEngine (-1=all off, 0=red1, 1=red2, 2=yellow, 3=green) */
  lightRow: number;
}

const ROW_COLORS = ['#ef4444', '#ef4444', '#facc15', '#22c55e'] as const;

/**
 * Start light gantry reconstructed from track.cpp::drawStartLight:
 * - Overhead steel gantry spanning X = 190..290 at Z = 0, Y = 40
 * - 4 rows x 6 circular lights (Red, Red, Yellow, Green) driven by RaceEngine countdown
 */
export function StartGantry({ lightRow }: StartGantryProps) {
  const lightPositions = useMemo(() => {
    const baseX = 252.5;
    const baseY = 32.0;
    const baseZ = -3.32;
    const yInc = 3.0;
    const xDec = 5.0;

    const list: { row: number; col: number; x: number; y: number; z: number }[] = [];
    for (let row = 0; row < COUNTDOWN.totalRows; row += 1) {
      for (let col = 0; col < COUNTDOWN.lightsPerRow; col += 1) {
        list.push({
          row,
          col,
          x: baseX - col * xDec,
          y: baseY + row * yInc,
          z: baseZ,
        });
      }
    }
    return list;
  }, []);

  return (
    <group name="start-gantry">
      {/* Left & Right Vertical Steel Columns */}
      <mesh position={[190, 20, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2, 2.2, 40, 20]} />
        <meshStandardMaterial color="#64748b" metalness={0.75} roughness={0.3} />
      </mesh>
      <mesh position={[290, 20, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2, 2.2, 40, 20]} />
        <meshStandardMaterial color="#64748b" metalness={0.75} roughness={0.3} />
      </mesh>

      {/* Overhead Crossbar */}
      <mesh position={[240, 40, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[2, 2, 120, 20]} />
        <meshStandardMaterial color="#64748b" metalness={0.75} roughness={0.3} />
      </mesh>

      {/* Signal Housing Box (X: 225..255, Y: 30..43, Z: -3..-2) */}
      <mesh position={[240, 36.5, -2.5]} castShadow>
        <boxGeometry args={[34, 14, 1.5]} />
        <meshStandardMaterial color="#0f172a" metalness={0.5} roughness={0.45} />
      </mesh>

      {/* 4x6 Emissive Countdown Signal Lamps */}
      {lightPositions.map((lamp) => {
        const isLit = lamp.row <= lightRow;
        const color = ROW_COLORS[lamp.row];
        return (
          <group key={`lamp-${lamp.row}-${lamp.col}`} position={[lamp.x, lamp.y, lamp.z]}>
            {/* Sun visor hood */}
            <mesh position={[0, 0.3, -0.6]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[1.55, 1.55, 1.2, 16, 1, true, 0, Math.PI]} />
              <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.5} />
            </mesh>
            {/* Lamp lens */}
            <mesh rotation={[0, Math.PI, 0]}>
              <circleGeometry args={[1.35, 20]} />
              <meshStandardMaterial
                color={isLit ? color : '#1e293b'}
                emissive={isLit ? color : '#000000'}
                emissiveIntensity={isLit ? 2.8 : 0}
                roughness={0.2}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
