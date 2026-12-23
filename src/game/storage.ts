import { BEST_LAP_STORAGE_KEY } from './constants';
import type { BestLapRecord, TimeOfDay } from './types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StorageSaveResult {
  ok: boolean;
  saved: boolean;
  record: BestLapRecord | null;
  error?: string;
}

const MIN_VALID_LAP_SEC = 0.05;
const MAX_VALID_LAP_SEC = 86_400; // 24 hours sanity upper bound

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function isValidLapTime(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_VALID_LAP_SEC &&
    value <= MAX_VALID_LAP_SEC
  );
}

function parseBestLapRecord(raw: string | null): BestLapRecord | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    const candidate = parsed as Record<string, unknown>;
    if (!isValidLapTime(candidate.bestLapTimeSec)) {
      return null;
    }

    const updatedAt =
      typeof candidate.updatedAt === 'string' && candidate.updatedAt.length > 0
        ? candidate.updatedAt
        : new Date().toISOString();

    const mode: TimeOfDay | undefined =
      candidate.mode === 'day' || candidate.mode === 'night' ? candidate.mode : undefined;

    return {
      bestLapTimeSec: candidate.bestLapTimeSec,
      updatedAt,
      ...(mode ? { mode } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Loads and validates Best Lap from LocalStorage.
 * Returns null safely if storage is unavailable or data is corrupted.
 */
export function loadBestLapRecord(
  storage: StorageLike | null = getDefaultStorage(),
  key: string = BEST_LAP_STORAGE_KEY,
): BestLapRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    return parseBestLapRecord(raw);
  } catch {
    return null;
  }
}

/**
 * Saves a validated Best Lap record to LocalStorage.
 */
export function saveBestLapRecord(
  lapTimeSec: number,
  mode?: TimeOfDay,
  storage: StorageLike | null = getDefaultStorage(),
  key: string = BEST_LAP_STORAGE_KEY,
): StorageSaveResult {
  if (!isValidLapTime(lapTimeSec)) {
    return {
      ok: false,
      saved: false,
      record: null,
      error: 'Invalid lap time value',
    };
  }

  const record: BestLapRecord = {
    bestLapTimeSec: Number(lapTimeSec.toFixed(3)),
    updatedAt: new Date().toISOString(),
    ...(mode ? { mode } : {}),
  };

  if (!storage) {
    return {
      ok: false,
      saved: false,
      record,
      error: 'LocalStorage is not available',
    };
  }

  try {
    storage.setItem(key, JSON.stringify(record));
    return { ok: true, saved: true, record };
  } catch (err: unknown) {
    return {
      ok: false,
      saved: false,
      record,
      error: err instanceof Error ? err.message : 'Failed to write to LocalStorage',
    };
  }
}

/**
 * Saves lapTimeSec only if no valid Best Lap exists yet or if lapTimeSec is faster.
 */
export function saveBestLapIfFaster(
  lapTimeSec: number,
  mode?: TimeOfDay,
  storage: StorageLike | null = getDefaultStorage(),
  key: string = BEST_LAP_STORAGE_KEY,
): StorageSaveResult {
  if (!isValidLapTime(lapTimeSec)) {
    return {
      ok: false,
      saved: false,
      record: null,
      error: 'Invalid lap time value',
    };
  }

  const existing = loadBestLapRecord(storage, key);
  if (existing && lapTimeSec >= existing.bestLapTimeSec) {
    return { ok: true, saved: false, record: existing };
  }

  return saveBestLapRecord(lapTimeSec, mode, storage, key);
}

/**
 * Clears stored Best Lap record safely.
 */
export function clearBestLapRecord(
  storage: StorageLike | null = getDefaultStorage(),
  key: string = BEST_LAP_STORAGE_KEY,
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
