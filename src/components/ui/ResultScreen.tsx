import type { CheckpointState } from '../../game/types';
import { formatLapTime } from './format';

interface ResultScreenProps {
  visible: boolean;
  checkpoints: CheckpointState;
  onRaceAgain: () => void;
  onMainMenu: () => void;
}

export function ResultScreen({
  visible,
  checkpoints,
  onRaceAgain,
  onMainMenu,
}: ResultScreenProps) {
  if (!visible) return null;

  return (
    <div className="modal-overlay result-overlay" role="dialog" aria-modal="true" aria-label="Race Result Screen">
      <div className="modal-card result-card menu-animate-in">
        {checkpoints.isNewBestLap ? (
          <div className="result-record-badge">★ NEW BEST LAP RECORD ★</div>
        ) : (
          <div className="menu-kicker">
            <span className="racing-stripe" />
            <span>CHECKERED FLAG</span>
          </div>
        )}

        <h2 className="modal-title">LAP COMPLETE!</h2>

        <div className="result-time-hero">
          <span className="hud-label">FINISH TIME</span>
          <div className="result-time-big">{formatLapTime(checkpoints.lastLapTimeSec)}</div>
        </div>

        <div className="modal-stats-grid">
          <div className="modal-stat-box">
            <span className="hud-label">BEST LAP</span>
            <strong className="text-gold">{formatLapTime(checkpoints.bestLapTimeSec)}</strong>
          </div>
          <div className="modal-stat-box">
            <span className="hud-label">CHECKPOINTS</span>
            <strong>6 / 6 VALID</strong>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-primary-play" onClick={onRaceAgain}>
            RACE AGAIN
          </button>
          <button type="button" className="btn-secondary-glass" onClick={onMainMenu}>
            MAIN MENU
          </button>
        </div>
      </div>
    </div>
  );
}
