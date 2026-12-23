import type { ControlInputState, DiscreteAction, VirtualControlAction } from './types';

export type DiscreteActionListener = (action: DiscreteAction) => void;

/**
 * Unified keyboard hold mappings:
 * Both WASD and Arrow Keys map to the exact same driving actions.
 * Pressing both simultaneously (e.g. W + ArrowUp) is deduplicated via boolean OR.
 */
const HOLD_KEY_MAP: Record<string, VirtualControlAction> = {
  w: 'accelerate',
  arrowup: 'accelerate',
  s: 'brakeReverse',
  arrowdown: 'brakeReverse',
  a: 'steerLeft',
  arrowleft: 'steerLeft',
  d: 'steerRight',
  arrowright: 'steerRight',
  c: 'lookBehind',
  q: 'lookLeft',
  e: 'lookRight',
};

const DISCRETE_KEY_MAP: Record<string, DiscreteAction> = {
  x: 'toggleFpv',
  h: 'cycleHeadlight',
  r: 'resetLap',
  escape: 'togglePause',
};

const ALL_ACTIONS: readonly VirtualControlAction[] = [
  'accelerate',
  'brakeReverse',
  'steerLeft',
  'steerRight',
  'lookBehind',
  'lookLeft',
  'lookRight',
];

/**
 * Unified keyboard (WASD + Arrow Keys) + multi-touch virtual control manager.
 * Decoupled from React so it can be unit-tested and safely cleared on blur or phase changes.
 */
export class InputManager {
  private readonly heldKeys = new Set<string>();
  private readonly virtualPointers = new Map<VirtualControlAction, Set<string | number>>();
  private readonly discreteListeners = new Set<DiscreteActionListener>();
  private detachListeners: (() => void) | null = null;

  constructor() {
    for (const action of ALL_ACTIONS) {
      this.virtualPointers.set(action, new Set());
    }
  }

  public onDiscreteAction(listener: DiscreteActionListener): () => void {
    this.discreteListeners.add(listener);
    return () => {
      this.discreteListeners.delete(listener);
    };
  }

  private emitDiscrete(action: DiscreteAction): void {
    for (const listener of this.discreteListeners) {
      listener(action);
    }
  }

  public handleKeyDown(key: string, repeat = false): void {
    const normalized = key.toLowerCase();
    if (normalized in HOLD_KEY_MAP) {
      this.heldKeys.add(normalized);
      return;
    }

    if (normalized in DISCRETE_KEY_MAP && !repeat) {
      this.emitDiscrete(DISCRETE_KEY_MAP[normalized]);
    }
  }

  public handleKeyUp(key: string): void {
    const normalized = key.toLowerCase();
    this.heldKeys.delete(normalized);
  }

  /**
   * Multi-touch virtual control setter.
   * Each touch/pointer is tracked by `pointerId`, allowing simultaneous steer + throttle.
   */
  public setVirtualInput(
    action: VirtualControlAction,
    pressed: boolean,
    pointerId: string | number = 'default',
  ): void {
    const set = this.virtualPointers.get(action);
    if (!set) return;
    if (pressed) {
      set.add(pointerId);
    } else {
      set.delete(pointerId);
    }
  }

  /**
   * Releases all virtual actions held by a specific touch/pointer ID.
   */
  public releasePointer(pointerId: string | number): void {
    for (const set of this.virtualPointers.values()) {
      set.delete(pointerId);
    }
  }

  /**
   * Triggers a discrete action from a mobile/UI button (e.g., FPV, Headlight, Reset, Pause).
   */
  public triggerDiscreteAction(action: DiscreteAction): void {
    this.emitDiscrete(action);
  }

  /**
   * Clears all held keyboard and virtual touch inputs.
   * Must be called on window blur, visibility change, and game phase transitions.
   */
  public releaseAll(): void {
    this.heldKeys.clear();
    for (const set of this.virtualPointers.values()) {
      set.clear();
    }
  }

  public getState(): ControlInputState {
    const isActionActive = (keys: readonly string[], action: VirtualControlAction): boolean =>
      keys.some((k) => this.heldKeys.has(k)) || (this.virtualPointers.get(action)?.size ?? 0) > 0;

    return {
      accelerate: isActionActive(['w', 'arrowup'], 'accelerate'),
      brakeReverse: isActionActive(['s', 'arrowdown'], 'brakeReverse'),
      steerLeft: isActionActive(['a', 'arrowleft'], 'steerLeft'),
      steerRight: isActionActive(['d', 'arrowright'], 'steerRight'),
      lookBehind: isActionActive(['c'], 'lookBehind'),
      lookLeft: isActionActive(['q'], 'lookLeft'),
      lookRight: isActionActive(['e'], 'lookRight'),
    };
  }

  /**
   * Attaches browser window keyboard/blur/visibility listeners.
   * Prevents browser page scrolling when Arrow Keys are pressed.
   */
  public attachWindowListeners(win: Window = window, doc: Document = document): () => void {
    this.detachWindowListeners();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
      }
      this.handleKeyDown(e.key, e.repeat);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
      }
      this.handleKeyUp(e.key);
    };

    const onBlur = () => {
      this.releaseAll();
    };

    const onVisibilityChange = () => {
      if (doc.visibilityState !== 'visible') {
        this.releaseAll();
      }
    };

    win.addEventListener('keydown', onKeyDown, { passive: false });
    win.addEventListener('keyup', onKeyUp, { passive: false });
    win.addEventListener('blur', onBlur);
    doc.addEventListener('visibilitychange', onVisibilityChange);

    this.detachListeners = () => {
      win.removeEventListener('keydown', onKeyDown);
      win.removeEventListener('keyup', onKeyUp);
      win.removeEventListener('blur', onBlur);
      doc.removeEventListener('visibilitychange', onVisibilityChange);
      this.detachListeners = null;
    };

    return this.detachListeners;
  }

  public detachWindowListeners(): void {
    if (this.detachListeners) {
      this.detachListeners();
    }
  }
}
