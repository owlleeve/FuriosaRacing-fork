import type { HeadlightMode } from '../../game/types';

export function formatLapTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return '--:--.--';
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const hundredths = Math.floor((seconds - Math.floor(seconds)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(
    hundredths,
  ).padStart(2, '0')}`;
}

export const HEADLIGHT_MODE_LABELS: Record<HeadlightMode, string> = {
  0: 'OFF',
  1: 'LOW',
  2: 'HIGH',
  3: 'AUTO',
};
