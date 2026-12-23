import type { TimeOfDay } from '../../game/types';
import { formatLapTime } from './format';

interface MainMenuProps {
  visible: boolean;
  timeOfDay: TimeOfDay;
  bestLapTimeSec: number | null;
  bgmEnabled: boolean;
  onSelectTimeOfDay: (mode: TimeOfDay) => void;
  onToggleBgm: () => void;
  onPlay: () => void;
}

export function MainMenu({
  visible,
  timeOfDay,
  bestLapTimeSec,
  bgmEnabled,
  onSelectTimeOfDay,
  onToggleBgm,
  onPlay,
}: MainMenuProps) {
  if (!visible) return null;

  return (
    <div className="menu-overlay" role="dialog" aria-label="Furiosa Racing Main Menu">
      <div className="menu-backdrop-vignette" />

      <div className="menu-panel menu-animate-in">
        <div className="menu-brand">
          <div className="menu-kicker">
            <span className="racing-stripe" />
            <span>3D CIRCUIT TIME TRIAL</span>
          </div>
          <h1 className="menu-title">
            FURIOSA<span>RACING</span>
          </h1>
          <p className="menu-tagline">
            Master all 6 checkpoints, conquer the roundabout, and beat your Best Lap.
          </p>
        </div>

        <div className="menu-stats-card">
          <div className="menu-stat-label">PERSONAL BEST LAP</div>
          <div className="menu-stat-value">{formatLapTime(bestLapTimeSec)}</div>
        </div>

        <div className="menu-section">
          <div className="menu-section-label">CIRCUIT CONDITION</div>
          <div className="mode-toggle-group" role="group" aria-label="Day or Night Mode">
            <button
              type="button"
              className={`mode-btn ${timeOfDay === 'day' ? 'is-active' : ''}`}
              onClick={() => onSelectTimeOfDay('day')}
            >
              ☀ DAY MODE
            </button>
            <button
              type="button"
              className={`mode-btn ${timeOfDay === 'night' ? 'is-active' : ''}`}
              onClick={() => onSelectTimeOfDay('night')}
            >
              ☾ NIGHT MODE
            </button>
          </div>
        </div>

        <div className="menu-actions">
          <button type="button" className="btn-primary-play" onClick={onPlay}>
            PLAY RACE
          </button>

          <button
            type="button"
            className={`btn-secondary-glass ${bgmEnabled ? 'is-on' : ''}`}
            onClick={onToggleBgm}
          >
            {bgmEnabled ? '♫ SYNTH BGM: ON' : '♫ SYNTH BGM: OFF'}
          </button>
        </div>

        <div className="menu-controls-hint" aria-label="Keyboard Controls">
          <span>
            <kbd>W</kbd>
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> Drive
          </span>
          <span>
            <kbd>X</kbd> Camera
          </span>
          <span>
            <kbd>C</kbd>
            <kbd>Q</kbd>
            <kbd>E</kbd> Look
          </span>
          <span>
            <kbd>H</kbd> Lights
          </span>
          <span>
            <kbd>R</kbd> Reset
          </span>
          <span>
            <kbd>ESC</kbd> Pause
          </span>
        </div>
      </div>
    </div>
  );
}
