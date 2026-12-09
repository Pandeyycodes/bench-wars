/** The school-year ladder: beat each classmate to win their pen. */
export interface Level {
  id: string;
  name: string; // opponent
  title: string; // their reputation
  pen: string; // the pen they fight with — and the one you win
  skill: number; // CPU skill: 0..1, above 1 = boss (extra search). Tuned per level from measured knock-out rates.
  pointsToWin: number;
  taunt: string;
  power?: number; // flick-speed multiplier (the top classmates flick harder)
}

export const STARTER_PENS = ['reynolds-045', 'reynolds-trimax'];

// a tribute ladder: the school friends, weakest to strongest — Om is the final boss
export const LEVELS: Level[] = [
  { id: 'l1', name: 'Rahul', title: 'First-bench newcomer', pen: 'nataraj', skill: 0.04, pointsToWin: 1, taunt: 'Even a Nataraj can beat you. Watch.' },
  { id: 'l2', name: 'Soham', title: 'Tiffin sharer', pen: 'flair-writometer', skill: 0.0, pointsToWin: 1, taunt: 'Win and you get half my tiffin.' },
  { id: 'l3', name: 'Khushi', title: 'Always smiling', pen: 'cello-gripper', skill: 0.2, pointsToWin: 1, taunt: 'My Gripper never slips. Never!' },
  { id: 'l4', name: 'Hemant', title: 'Bench drummer', pen: 'cello-butterflow', skill: 0.23, pointsToWin: 1, taunt: 'Dhik-chik dhik-chik… your pen is going down.' },
  { id: 'l5', name: 'Siddhi', title: 'Neat handwriting', pen: 'hauser-xo', skill: 0.26, pointsToWin: 2, taunt: 'Pastel pens are not weak, okay?' },
  { id: 'l6', name: 'Varun', title: 'Cricket captain', pen: 'linc-pentonic', skill: 0.4, pointsToWin: 2, taunt: 'Black pen. Clean bowled.' },
  { id: 'l7', name: 'Prachi', title: 'Gel pen collector', pen: 'cello-finegrip', skill: 0.44, pointsToWin: 2, taunt: 'I have a pen for every subject.' },
  { id: 'l8', name: 'Arya', title: 'Science-fair champ', pen: 'linc-glycer', skill: 0.5, pointsToWin: 2, taunt: 'I calculated this flick. You didn’t.' },
  { id: 'l9', name: 'Tanaya', title: 'Debate queen', pen: 'classmate-octane', skill: 0.42, pointsToWin: 2, taunt: 'Point of order: you’re losing.' },
  { id: 'l10', name: 'Nidhi', title: 'Class monitor', pen: 'montex-megatop', skill: 0.56, pointsToWin: 2, taunt: 'Lose and your name goes on the board.' },
  { id: 'l11', name: 'Dimple', title: 'Board-exam warrior', pen: 'rorito-fantaflo', skill: 0.6, pointsToWin: 2, taunt: 'Revision done. Your pen is next.' },
  { id: 'l12', name: 'Pranav', title: 'Back-bench strategist', pen: 'luxor-pilot', skill: 0.64, pointsToWin: 2, taunt: 'I’ve been practising under the desk all year.' },
  { id: 'l13', name: 'Prathamesh', title: 'Physics wizard', pen: 'cello-maxriter', skill: 0.74, pointsToWin: 2, taunt: 'F = ma. My m is bigger.' },
  { id: 'l14', name: 'Abhisheak', title: 'Click-click legend', pen: 'pentonic-brt', skill: 0.74, pointsToWin: 3, taunt: '*click* *click* …your turn. Good luck.' },
  { id: 'l15', name: 'Himanshu', title: 'Rank 1, every year', pen: 'add-gel-achiever', skill: 0.84, power: 1.06, pointsToWin: 3, taunt: 'I don’t lose. Not in exams, not here.' },
  { id: 'l16', name: 'Om', title: 'The undefeated bench king', pen: 'parker-jotter', skill: 1.05, power: 1.2, pointsToWin: 3, taunt: 'Nobody has knocked this Parker off. Nobody.' },
];

export const levelById = (id: string) => LEVELS.find((l) => l.id === id);

/** Stars for a win, from how many flicks it took. */
export function starsFor(level: Level, flicks: number) {
  if (flicks <= level.pointsToWin + 1) return 3;
  if (flicks <= level.pointsToWin * 2 + 2) return 2;
  return 1;
}
