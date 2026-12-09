import { useSyncExternalStore } from 'react';
import { LEVELS, STARTER_PENS, type Level } from '../data/levels';

/** Level-ladder progress, saved in the browser. */
interface Progress {
  stars: Record<string, number>; // level id → best stars (0 = not beaten)
}

const KEY = 'bench-wars:progress:v1';

function load(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { stars: {}, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { stars: {} };
}

let state = load();
const listeners = new Set<() => void>();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export const progress = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  beaten: (id: string) => (state.stars[id] ?? 0) > 0,
  /** A level is open once the one before it is beaten. */
  levelOpen(i: number) {
    return i === 0 || this.beaten(LEVELS[i - 1].id);
  },
  penUnlocked(id: string) {
    return STARTER_PENS.includes(id) || LEVELS.some((l) => l.pen === id && this.beaten(l.id));
  },
  /** Which level awards this pen (for "Beat X to unlock"). */
  unlockedBy: (pen: string): Level | undefined => LEVELS.find((l) => l.pen === pen),
  /** Record a win; returns whether the level's pen is newly unlocked. */
  recordWin(levelId: string, stars: number) {
    const first = !this.beaten(levelId);
    state = { ...state, stars: { ...state.stars, [levelId]: Math.max(stars, state.stars[levelId] ?? 0) } };
    save();
    return { newPen: first };
  },
  totalStars: () => Object.values(state.stars).reduce((a, b) => a + b, 0),
  reset() {
    state = { stars: {} };
    save();
  },
};

export function useProgress() {
  return useSyncExternalStore(progress.subscribe, progress.get, progress.get);
}
