import { useEffect, useRef, useState } from 'react';
import { GameCanvas } from './components/scene/GameCanvas';
import { FpvGauge } from './components/ui/FpvGauge';
import { LoadingScreen } from './components/ui/LoadingScreen';
import { MainMenu } from './components/ui/MainMenu';
import { MobileControls } from './components/ui/MobileControls';
import { PauseMenu } from './components/ui/PauseMenu';
import { RacingHUD } from './components/ui/RacingHUD';
import { ResultScreen } from './components/ui/ResultScreen';
import { preloadGameTextures } from './game/assets';
import { racingAudio } from './game/audio';
import { RaceEngine } from './game/engine';
import type { AssetLoadProgress, LoadedTextures, RaceSnapshot, TimeOfDay } from './game/types';

const INITIAL_PROGRESS: AssetLoadProgress = {
  loaded: 0,
  total: 2,
  percent: 0,
  currentLabel: 'Starting asset loader...',
  done: false,
  error: null,
};

function detectTouchViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= 900;
}

export function App() {
  const [progress, setProgress] = useState<AssetLoadProgress>(INITIAL_PROGRESS);
  const [textures, setTextures] = useState<LoadedTextures | null>(null);
  const [loadingVisible, setLoadingVisible] = useState(true);
  const [bgmEnabled, setBgmEnabled] = useState(true);
  const [showMobileControls, setShowMobileControls] = useState<boolean>(() => detectTouchViewport());

  // Single authoritative RaceEngine instance for the entire app lifecycle
  const engineRef = useRef<RaceEngine | null>(null);
  if (engineRef.current === null) {
    engineRef.current = new RaceEngine({
      initialTimeOfDay: 'day',
      callbacks: {
        onCountdownTone: (isGo) => {
          racingAudio.playCountdownTone(isGo);
        },
        onCheckpointPassed: () => {
          racingAudio.playCheckpointChime();
        },
        onCollision: () => {
          racingAudio.playCollisionThud();
        },
        onPhaseChange: (nextPhase) => {
          if (nextPhase === 'paused' || nextPhase === 'menu' || nextPhase === 'finished') {
            racingAudio.stopEngine();
          } else if (nextPhase === 'countdown' || nextPhase === 'racing') {
            void racingAudio.startEngine();
          }
        },
      },
    });
  }
  const engine = engineRef.current;

  const [uiSnapshot, setUiSnapshot] = useState<RaceSnapshot>(() => engine.getSnapshot());
  const snapshotRef = useRef<RaceSnapshot>(uiSnapshot);

  const syncSnapshot = () => {
    const snap = engine.getSnapshot();
    snapshotRef.current = snap;
    setUiSnapshot(snap);
  };

  useEffect(() => {
    let cancelled = false;
    let hideTimer: number | undefined;

    const detachInput = engine.input.attachWindowListeners();

    const onResize = () => {
      setShowMobileControls(window.innerWidth <= 900);
    };
    window.addEventListener('resize', onResize);

    preloadGameTextures((next) => {
      if (!cancelled) setProgress(next);
    })
      .then((loadedTextures) => {
        if (cancelled) return;
        setTextures(loadedTextures);
        hideTimer = window.setTimeout(() => {
          setLoadingVisible(false);
        }, 300);
      })
      .catch(() => {
        // Error reflected in AssetLoadProgress
      });

    return () => {
      cancelled = true;
      if (hideTimer !== undefined) window.clearTimeout(hideTimer);
      window.removeEventListener('resize', onResize);
      detachInput();
      racingAudio.stopBgm();
      racingAudio.stopEngine();
    };
  }, [engine]);

  const handlePlayRace = async () => {
    await racingAudio.unlock();
    await racingAudio.startEngine();
    if (bgmEnabled) {
      await racingAudio.startBgm();
    }
    engine.startRace();
    syncSnapshot();
  };

  const handleSelectTimeOfDay = (mode: TimeOfDay) => {
    engine.setTimeOfDay(mode);
    syncSnapshot();
  };

  const handleToggleDayNight = () => {
    engine.toggleTimeOfDay();
    syncSnapshot();
  };

  const handleToggleCamera = () => {
    engine.handleDiscreteAction('toggleFpv');
    syncSnapshot();
  };

  const handleCycleHeadlight = () => {
    engine.handleDiscreteAction('cycleHeadlight');
    syncSnapshot();
  };

  const handleToggleBgm = async () => {
    const next = !bgmEnabled;
    setBgmEnabled(next);
    if (next) {
      await racingAudio.unlock();
      await racingAudio.startBgm();
    } else {
      racingAudio.stopBgm();
    }
  };

  const handlePause = () => {
    engine.pause();
    syncSnapshot();
  };

  const handleResume = () => {
    engine.resume();
    syncSnapshot();
  };

  const handleRestart = async () => {
    await racingAudio.unlock();
    await racingAudio.startEngine();
    if (bgmEnabled) {
      await racingAudio.startBgm();
    }
    engine.resetLap();
    syncSnapshot();
  };

  const handleBackToMenu = () => {
    racingAudio.stopEngine();
    engine.returnToMenu();
    syncSnapshot();
  };

  const isInActiveRace = uiSnapshot.phase === 'countdown' || uiSnapshot.phase === 'racing';
  const showFpvGauge = !loadingVisible && isInActiveRace && uiSnapshot.cameraMode === 'fpv';

  return (
    <main className="app-shell">
      <GameCanvas
        engine={engine}
        textures={textures}
        uiSnapshot={uiSnapshot}
        snapshotRef={snapshotRef}
        onUiSync={setUiSnapshot}
      />

      <LoadingScreen progress={progress} visible={loadingVisible} />

      <MainMenu
        visible={!loadingVisible && uiSnapshot.phase === 'menu'}
        timeOfDay={uiSnapshot.timeOfDay}
        bestLapTimeSec={uiSnapshot.checkpoints.bestLapTimeSec}
        bgmEnabled={bgmEnabled}
        onSelectTimeOfDay={handleSelectTimeOfDay}
        onToggleBgm={() => void handleToggleBgm()}
        onPlay={() => void handlePlayRace()}
      />

      {!loadingVisible && (
        <RacingHUD
          snapshot={uiSnapshot}
          bgmEnabled={bgmEnabled}
          touchToggleActive={showMobileControls}
          onToggleCamera={handleToggleCamera}
          onCycleHeadlight={handleCycleHeadlight}
          onToggleDayNight={handleToggleDayNight}
          onToggleBgm={() => void handleToggleBgm()}
          onToggleTouchControls={() => setShowMobileControls((prev) => !prev)}
          onPause={handlePause}
        />
      )}

      <FpvGauge
        visible={showFpvGauge}
        speedMph={uiSnapshot.speedMph}
        gear={uiSnapshot.gear}
        rpm={uiSnapshot.rpm}
      />

      <MobileControls
        visible={!loadingVisible && isInActiveRace && showMobileControls}
        input={engine.input}
        cameraMode={uiSnapshot.cameraMode}
        headlightMode={uiSnapshot.headlightMode}
        onToggleCamera={handleToggleCamera}
        onCycleHeadlight={handleCycleHeadlight}
      />

      <PauseMenu
        visible={!loadingVisible && uiSnapshot.phase === 'paused'}
        snapshot={uiSnapshot}
        bgmEnabled={bgmEnabled}
        onResume={handleResume}
        onRestart={() => void handleRestart()}
        onToggleDayNight={handleToggleDayNight}
        onToggleBgm={() => void handleToggleBgm()}
        onMainMenu={handleBackToMenu}
      />

      <ResultScreen
        visible={!loadingVisible && uiSnapshot.phase === 'finished'}
        checkpoints={uiSnapshot.checkpoints}
        onRaceAgain={() => void handlePlayRace()}
        onMainMenu={handleBackToMenu}
      />
    </main>
  );
}

export default App;
