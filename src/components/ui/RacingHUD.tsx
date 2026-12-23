import { useEffect, useState } from 'react';
import { PHYSICS, TOTAL_CHECKPOINTS } from '../../game/constants';
import type { RaceSnapshot } from '../../game/types';
import { formatLapTime, HEADLIGHT_MODE_LABELS } from './format';

interface RacingHUDProps {
  snapshot: RaceSnapshot;
  bgmEnabled: boolean;
  touchToggleActive: boolean;
  onToggleCamera: () => void;
  onCycleHeadlight: () => void;
  onToggleDayNight: () => void;
  onToggleBgm: () => void;
  onToggleTouchControls: () => void;
  onPause: () => void;
}

const COUNTDOWN_TEXT: Record<number, string> = {
  0: 'READY',
  1: 'READY',
  2: 'SET',
  3: 'GO!',
};

export function RacingHUD({
  snapshot,
  bgmEnabled,
  touchToggleActive,
  onToggleCamera,
  onCycleHeadlight,
  onToggleDayNight,
  onToggleBgm,
  onToggleTouchControls,
  onPause,
}: RacingHUDProps) {
  const { phase, car, countdown, checkpoints, speedMph, rpm, gear, cameraMode, headlightMode, timeOfDay } =
    snapshot;

  // Brief "GO!" flash right after countdown finishes
  const [showGoBanner, setShowGoBanner] = useState(false);

  useEffect(() => {
    if (phase === 'racing' && countdown.lightRow === 3 && !checkpoints.timerRunning && checkpoints.currentCheckpoint === 0) {
      setShowGoBanner(true);
      const timer = window.setTimeout(() => setShowGoBanner(false), 1100);
      return () => window.clearTimeout(timer);
    }
    if (phase !== 'racing') {
      setShowGoBanner(false);
    }
    return undefined;
  }, [phase, countdown.lightRow, checkpoints.timerRunning, checkpoints.currentCheckpoint]);

  if (phase === 'menu' || phase === 'loading') return null;

  const passedCount = Math.min(checkpoints.currentCheckpoint, TOTAL_CHECKPOINTS);
  const rpmPercent = Math.min(100, Math.round((Math.abs(car.velocity) / PHYSICS.maxVelocity) * 100));
  const isFpv = cameraMode === 'fpv';

  // Map world coordinates (X: -300..300, Z: -420..420) to SVG minimap (120x150)
  const mapX = ((car.x + 310) / 640) * 110 + 5;
  const mapY = ((420 - car.z) / 860) * 140 + 5;

  return (
    <div className={`hud-layer ${touchToggleActive ? 'touch-active' : ''}`} aria-label="Racing HUD">
      {/* TOP LEFT: Telemetry — Lap Timer, Best Lap, Checkpoints */}
      <div className="hud-top-left">
        <div className="hud-card hud-timer-card">
          <div className="hud-timer-row">
            <span className="hud-label">LAP TIME</span>
            <span className="hud-time-main">
              {formatLapTime(
                checkpoints.timerRunning || checkpoints.currentCheckpoint >= 7
                  ? checkpoints.currentLapTimeSec
                  : 0,
              )}
            </span>
          </div>
          <div className="hud-timer-row hud-best-row">
            <span className="hud-label">BEST LAP</span>
            <span className="hud-time-best">{formatLapTime(checkpoints.bestLapTimeSec)}</span>
          </div>
        </div>

        <div className="hud-card hud-checkpoint-card">
          <div className="hud-cp-header">
            <span className="hud-label">CHECKPOINTS</span>
            <span className="hud-cp-count">
              {passedCount}/{TOTAL_CHECKPOINTS}
            </span>
          </div>
          <div className="hud-cp-bars" aria-label={`Checkpoints ${passedCount} of ${TOTAL_CHECKPOINTS}`}>
            {Array.from({ length: TOTAL_CHECKPOINTS }, (_, idx) => (
              <span
                key={idx}
                className={`hud-cp-seg ${idx < passedCount ? 'is-passed' : ''} ${
                  idx === passedCount && phase === 'racing' ? 'is-next' : ''
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* TOP RIGHT: Quick Interactive Controls */}
      <div className="hud-top-right">
        <button type="button" className="hud-chip" onClick={onToggleCamera} title="Switch Camera (X)">
          <span className="hud-chip-key">CAM</span>
          <strong>{cameraMode.toUpperCase()}</strong>
        </button>

        <button
          type="button"
          className={`hud-chip ${headlightMode !== 0 ? 'is-lit' : ''}`}
          onClick={onCycleHeadlight}
          title="Cycle Headlights (H)"
        >
          <span className="hud-chip-key">LIGHTS</span>
          <strong>{HEADLIGHT_MODE_LABELS[headlightMode]}</strong>
        </button>

        <button type="button" className="hud-chip" onClick={onToggleDayNight} title="Toggle Day/Night">
          <strong>{timeOfDay === 'day' ? '☀ DAY' : '☾ NIGHT'}</strong>
        </button>

        <button
          type="button"
          className={`hud-chip ${bgmEnabled ? 'is-lit' : ''}`}
          onClick={onToggleBgm}
          title="Toggle Synthwave BGM"
        >
          <strong>{bgmEnabled ? '♫ ON' : '♫ OFF'}</strong>
        </button>

        <button
          type="button"
          className={`hud-chip hud-touch-toggle ${touchToggleActive ? 'is-lit' : ''}`}
          onClick={onToggleTouchControls}
          title="Toggle On-Screen Touch Controls"
        >
          <strong>TOUCH</strong>
        </button>

        <button type="button" className="hud-chip hud-pause-btn" onClick={onPause} title="Pause (ESC)">
          <strong>❚❚</strong>
        </button>
      </div>

      {/* CENTER: Countdown Lights Overlay (Red, Red, Yellow, Green) */}
      {(phase === 'countdown' || showGoBanner) && (
        <div className="hud-countdown-banner" role="status" aria-live="polite">
          <div className="countdown-lights">
            <span className={`cd-bulb cd-red ${countdown.lightRow >= 0 ? 'is-on' : ''}`} />
            <span className={`cd-bulb cd-red ${countdown.lightRow >= 1 ? 'is-on' : ''}`} />
            <span className={`cd-bulb cd-yellow ${countdown.lightRow >= 2 ? 'is-on' : ''}`} />
            <span className={`cd-bulb cd-green ${countdown.lightRow >= 3 ? 'is-on' : ''}`} />
          </div>
          <div className={`countdown-label ${countdown.lightRow >= 3 ? 'is-go' : ''}`}>
            {COUNTDOWN_TEXT[countdown.lightRow] ?? 'READY'}
          </div>
        </div>
      )}

      {/* BOTTOM LEFT: Compact Circuit Minimap (hidden on narrow mobile screens via CSS) */}
      <div className="hud-bottom-left">
        <div className="hud-card hud-minimap-card" aria-label="Circuit Minimap">
          <svg viewBox="0 0 120 150" className="hud-minimap-svg">
            {/* Simplified circuit trace matching Furiosa Racing coordinates */}
            <path
              d="M 94 78 L 94 52 C 94 34 74 26 56 28 L 28 32 L 22 44 L 22 132 L 90 132 C 102 132 102 114 90 114 L 58 114 L 58 96 A 18 18 0 1 1 58 60 L 94 78 Z"
              fill="none"
              stroke="rgba(148, 163, 184, 0.45)"
              strokeWidth="6"
              strokeLinejoin="round"
            />
            {/* Start/Finish marker */}
            <line x1="88" y1="78" x2="100" y2="78" stroke="#f8fafc" strokeWidth="2.5" />
            {/* Live car dot */}
            <circle cx={mapX} cy={mapY} r="4.2" fill="#3b82f6" stroke="#ffffff" strokeWidth="1.5" />
          </svg>
        </div>
      </div>

      {/* BOTTOM RIGHT: Speedometer, Gear & RPM (TPV mode — FPV uses centered FpvGauge) */}
      {!isFpv && (
        <div className="hud-bottom-right">
          <div className="hud-card hud-speed-card">
            <div className="hud-speed-top">
              <div className="hud-gear-badge" aria-label={`Gear ${gear}`}>
                <span className="hud-label">GEAR</span>
                <span className="hud-gear-val">{gear}</span>
              </div>
              <div className="hud-speed-readout">
                <span className="hud-speed-num">{String(speedMph).padStart(3, '0')}</span>
                <span className="hud-speed-unit">MPH</span>
              </div>
            </div>

            <div className="hud-rpm-section">
              <div className="hud-rpm-meta">
                <span className="hud-label">RPM</span>
                <span className="hud-rpm-val">{String(rpm).padStart(3, '0')}</span>
              </div>
              <div className="hud-rpm-track">
                <div
                  className={`hud-rpm-fill ${rpmPercent > 82 ? 'is-redline' : ''}`}
                  style={{ width: `${rpmPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
