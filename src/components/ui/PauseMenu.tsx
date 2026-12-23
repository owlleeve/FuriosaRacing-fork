import type { RaceSnapshot } from '../../game/types';
import { formatLapTime } from './format';

interface PauseMenuProps {
  visible: boolean;
  snapshot: RaceSnapshot;
  bgmEnabled: boolean;
  onResume: () => void;
  onRestart: () => void;
  onToggleDayNight: () => void;
  onToggleBgm: () => void;
  onMainMenu: () => void;
}

export function PauseMenu({
  visible,
  snapshot,
  bgmEnabled,
  onResume,
  onRestart,
  onToggleDayNight,
  onToggleBgm,
  onMainMenu,
}: PauseMenuProps) {
  if (!visible) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Pause Menu">
      <div className="modal-card menu-animate-in">
        <div className="menu-kicker">
          <span className="racing-stripe" />
          <span>RACE PAUSED</span>
        </div>
        <h2 className="modal-title">PAUSED</h2>

        <div className="modal-stats-grid">
          <div className="modal-stat-box">
            <span className="hud-label">CURRENT LAP</span>
            <strong>{formatLapTime(snapshot.checkpoints.currentLapTimeSec)}</strong>
          </div>
          <div className="modal-stat-box">
            <span className="hud-label">BEST LAP</span>
            <strong>{formatLapTime(snapshot.checkpoints.bestLapTimeSec)}</strong>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-primary-play" onClick={onResume}>
            RESUME RACE (ESC)
          </button>
          <button type="button" className="btn-secondary-glass" onClick={onRestart}>
            RESTART LAP (R)
          </button>
          <div className="modal-row-actions">
            <button type="button" className="btn-secondary-glass" onClick={onToggleDayNight}>
              {snapshot.timeOfDay === 'day' ? '☀ DAY' : '☾ NIGHT'}
            </button>
            <button type="button" className="btn-secondary-glass" onClick={onToggleBgm}>
              {bgmEnabled ? '♫ BGM ON' : '♫ BGM OFF'}
            </button>
          </div>
          <button type="button" className="btn-danger-ghost" onClick={onMainMenu}>
            BACK TO MAIN MENU
          </button>
        </div>
      </div>
    </div>
  );
}
