import { useSyncExternalStore } from 'react';

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface Settings {
  ambienceVolume: number;
  sfxVolume: number;
  muted: boolean;
  quality: 'high' | 'low';
  showGuide: boolean;
  vibration: boolean;
  difficulty: Difficulty;
  selectedPen: string;
  opponentPen: string; // 'random' or a pen id
  pointsToWin: number;
}

const KEY = 'bench-wars:settings:v1';

const defaults: Settings = {
  ambienceVolume: 0.6,
  sfxVolume: 0.85,
  muted: false,
  quality: guessQuality(),
  showGuide: true,
  vibration: true,
  difficulty: 'normal',
  selectedPen: 'reynolds-045',
  opponentPen: 'random',
  pointsToWin: 3,
};

function guessQuality(): 'high' | 'low' {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const mem = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4 : 4;
  return cores <= 4 && mem <= 3 ? 'low' : 'high';
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {
    /* private mode / corrupted — fall back to defaults */
  }
  return { ...defaults };
}

let state: Settings = load();
const listeners = new Set<() => void>();

export const settings = {
  get: () => state,
  set(patch: Partial<Settings>) {
    state = { ...state, ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* ignore quota errors */
    }
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function useSettings(): Settings {
  return useSyncExternalStore(settings.subscribe, settings.get, settings.get);
}
