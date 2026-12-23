import type { PointerEvent as ReactPointerEvent } from 'react';
import type { InputManager } from '../../game/input';
import type { CameraMode, HeadlightMode, VirtualControlAction } from '../../game/types';
import { HEADLIGHT_MODE_LABELS } from './format';

interface MobileControlsProps {
  visible: boolean;
  input: InputManager;
  cameraMode: CameraMode;
  headlightMode: HeadlightMode;
  onToggleCamera: () => void;
  onCycleHeadlight: () => void;
}

/**
 * Multi-touch virtual controls for mobile/tablet screens.
 * Tracks independent pointer IDs via InputManager so steering + throttle work simultaneously.
 */
export function MobileControls({
  visible,
  input,
  cameraMode,
  headlightMode,
  onToggleCamera,
  onCycleHeadlight,
}: MobileControlsProps) {
  if (!visible) return null;

  const bindHold = (action: VirtualControlAction) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
      input.setVirtualInput(action, true, e.pointerId);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      input.setVirtualInput(action, false, e.pointerId);
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLButtonElement>) => {
      input.releasePointer(e.pointerId);
    },
    onLostPointerCapture: (e: ReactPointerEvent<HTMLButtonElement>) => {
      input.releasePointer(e.pointerId);
    },
  });

  return (
    <div className="mobile-controls-layer" aria-label="Mobile Touch Controls">
      {/* Compact quick actions above right pedals */}
      <div className="mobile-quick-row">
        <button type="button" className="touch-mini-btn" onClick={onToggleCamera}>
          CAM {cameraMode.toUpperCase()}
        </button>
        <button
          type="button"
          className="touch-mini-btn"
          {...bindHold('lookBehind')}
          aria-label="Hold Rear View"
        >
          REAR
        </button>
        <button type="button" className="touch-mini-btn" onClick={onCycleHeadlight}>
          {HEADLIGHT_MODE_LABELS[headlightMode]}
        </button>
      </div>

      {/* Left thumb zone: Steering */}
      <div className="mobile-steer-cluster">
        <button
          type="button"
          className="touch-steer-btn"
          {...bindHold('steerLeft')}
          aria-label="Steer Left"
        >
          ◀
        </button>
        <button
          type="button"
          className="touch-steer-btn"
          {...bindHold('steerRight')}
          aria-label="Steer Right"
        >
          ▶
        </button>
      </div>

      {/* Right thumb zone: Brake / Gas pedals */}
      <div className="mobile-pedal-cluster">
        <button
          type="button"
          className="touch-pedal-btn touch-brake"
          {...bindHold('brakeReverse')}
          aria-label="Brake or Reverse"
        >
          BRAKE
        </button>
        <button
          type="button"
          className="touch-pedal-btn touch-gas"
          {...bindHold('accelerate')}
          aria-label="Accelerate Gas"
        >
          GAS
        </button>
      </div>
    </div>
  );
}
