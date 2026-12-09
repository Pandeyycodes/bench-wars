/** Local multiplayer: up to four friends sharing one device. */
export const PLAYER_COLORS = ['#ffd34d', '#6ec6ff', '#ff8a6a', '#8be07e'];
/** Darker versions of the same colours, readable on the paper panels. */
export const PLAYER_INK = ['#a86f00', '#1f6fb2', '#c4452a', '#2e8b3a'];
export const PLAYER_HEX = [0xffd34d, 0x6ec6ff, 0xff8a6a, 0x8be07e];
export const defaultName = (i: number) => `Player ${i + 1}`;

/** Fisher–Yates shuffle (returns a new array). */
export function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * How common each pen was in Indian classrooms (1 = rare, 10 = every bag had one).
 * The shuffle draws mostly from the top of this list.
 */
export const PEN_POPULARITY: Record<string, number> = {
  'reynolds-045': 10,
  'cello-gripper': 9,
  'reynolds-trimax': 10,
  'cello-butterflow': 8,
  'linc-pentonic': 8,
  'cello-finegrip': 7,
  'flair-writometer': 7,
  'hauser-xo': 6,
  'classmate-octane': 6,
  'linc-glycer': 5,
  'cello-maxriter': 5,
  'montex-megatop': 4,
  'add-gel-achiever': 4,
  'luxor-pilot': 3,
  'pentonic-brt': 3,
  'parker-jotter': 8,
  'nataraj': 2,
  'rorito-fantaflo': 2,
};

/** Overall fighting strength; weight counts extra because it dominates the physics. */
export function penRating(s: { weight: number; power: number; stability: number; accuracy: number }) {
  return s.weight + s.power + s.stability + s.accuracy + (s.weight - 5) * 0.5;
}

/**
 * Multiplayer handicap: every stat is pulled towards the class average, more for
 * outliers, so each pen ends up within about ±1.5 of average overall strength.
 * Pens keep their character (heavy Parker, light Flair) but nobody gets a big edge.
 */
export function fairStats<T extends { weight: number; power: number; stability: number; accuracy: number }>(s: T, avg: T): T {
  const d = Math.abs(penRating(s) - penRating(avg));
  const k = Math.min(0.6, 1.5 / Math.max(0.01, d));
  return {
    ...s,
    weight: avg.weight + (s.weight - avg.weight) * k,
    power: avg.power + (s.power - avg.power) * k,
    stability: avg.stability + (s.stability - avg.stability) * k,
    accuracy: avg.accuracy + (s.accuracy - avg.accuracy) * k,
  };
}

/**
 * Deal one pen per player: weighted towards popular pens (a player's own pick
 * counts double), all different. Fairness comes from fairStats in play.
 */
export function dealPens(count: number, picks: string[]): string[] {
  const ids = Object.keys(PEN_POPULARITY);
  const weight = (id: string) => (PEN_POPULARITY[id] ?? 1) ** 1.6 * (picks.includes(id) ? 2 : 1);
  const pool = [...ids];
  const out: string[] = [];
  while (out.length < count && pool.length) {
    const total = pool.reduce((a, id) => a + weight(id), 0);
    let r = Math.random() * total;
    let k = 0;
    while (k < pool.length - 1 && (r -= weight(pool[k])) > 0) k++;
    out.push(pool.splice(k, 1)[0]);
  }
  return shuffle(out);
}
