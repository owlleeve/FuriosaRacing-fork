import type { AssetLoadProgress } from '../../game/types';

interface LoadingScreenProps {
  progress: AssetLoadProgress;
  visible: boolean;
}

export function LoadingScreen({ progress, visible }: LoadingScreenProps) {
  return (
    <div className={`loading-overlay ${visible ? '' : 'is-hidden'}`} aria-hidden={!visible}>
      <div className="loading-card">
        <div className="loading-kicker">3D Browser Motorsport Engine</div>
        <h1 className="loading-title">Furiosa Racing</h1>
        <p className="loading-subtitle">Preparing WebGL renderer, PBR lighting &amp; migrated assets</p>

        <div className="loading-bar-track" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="loading-bar-fill" style={{ width: `${progress.percent}%` }} />
        </div>

        <div className="loading-meta">
          <span>{progress.currentLabel}</span>
          <span>
            {progress.loaded}/{progress.total} ({progress.percent}%)
          </span>
        </div>

        {progress.error ? <div className="loading-error">{progress.error}</div> : null}
      </div>
    </div>
  );
}
