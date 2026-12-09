/** Minimal typed event bus — the only bridge between the Phaser engine and React. */

export type Phase = 'intro' | 'aim' | 'ai' | 'moving' | 'round-over' | 'match-over';
export type Mode = 'vs-ai' | 'practice' | 'local';

export interface MatchState {
  mode: Mode;
  phase: Phase;
  turn: number;
  scores: number[];
  pointsToWin: number;
  round: number;
  pens: string[];
  names: string[]; // local multiplayer player names
  out: boolean[]; // pens knocked off in the current round
  message: string | null;
  winner: number | null;
  shots: number; // practice
  knockouts: number; // practice
}

export interface MatchConfig {
  mode: Mode;
  playerPen: string;
  opponentPen: string;
  difficulty: 'easy' | 'normal' | 'hard';
  pointsToWin: number;
  aiSkill?: number; // 0..1, overrides difficulty (level ladder)
  levelId?: string;
  aiPower?: number; // flick-speed multiplier for the CPU (boss levels)
  pens?: string[]; // local multiplayer: pen for each player, in turn order
  names?: string[];
}

type Events = {
  match: MatchState;
  power: number; // 0..1 while aiming, -1 when not aiming
  ready: void;
};

type Handler<T> = (payload: T) => void;

class Bus {
  private map = new Map<keyof Events, Set<Handler<unknown>>>();
  on<K extends keyof Events>(k: K, h: Handler<Events[K]>) {
    if (!this.map.has(k)) this.map.set(k, new Set());
    this.map.get(k)!.add(h as Handler<unknown>);
    return () => this.off(k, h);
  }
  off<K extends keyof Events>(k: K, h: Handler<Events[K]>) {
    this.map.get(k)?.delete(h as Handler<unknown>);
  }
  emit<K extends keyof Events>(k: K, payload: Events[K]) {
    this.map.get(k)?.forEach((h) => h(payload));
  }
}

export const bus = new Bus();
