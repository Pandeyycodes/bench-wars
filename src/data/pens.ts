// Indian stationery pen roster. Each pen is described as a series of physical
// parts (back → tip) modelled on product photos: shape, taper, colours,
// materials, clip and printed name. Logos are not reproduced.

export type Material = 'plastic' | 'matte' | 'clear' | 'metal' | 'brushed' | 'rubber' | 'gel';
export type Pattern = 'stripes' | 'swirl' | 'wave' | 'facets' | 'lines' | 'triangles';

export interface PenPrint { text: string; color: string; size?: number; weight?: number; italic?: boolean; at?: number; font?: 'sans' | 'script' }

export interface PenPart {
  len: number; // fraction of total length
  w0: number; // diameter at the back end (fraction of pen width)
  w1?: number; // diameter at the front end (defaults to w0)
  color: string;
  mat: Material;
  round?: 'back' | 'front' | 'both';
  ribs?: number; // grip ribs spacing in px
  print?: PenPrint;
  prints?: PenPrint[]; // several texts along the part, each centred at `at` (0..1)
  feed?: string; // ribbed ink feed visible through a clear tip section
  pattern?: { kind: Pattern; color: string };
  ink?: string; // visible ink column for clear/ink-window parts
  refill?: boolean; // show refill tube inside a clear part
}

export interface PenSpec {
  id: string;
  name: string;
  tagline: string;
  length: number; // world px
  width: number; // world px (max diameter)
  parts: PenPart[];
  clip?: { from: number; to: number; style: 'plastic' | 'chrome' | 'arrow' | 'wire'; color?: string };
  stats: { weight: number; power: number; stability: number; accuracy: number };
}

const RAW_PENS: PenSpec[] = [
  {
    id: 'reynolds-045', name: 'Reynolds 045', tagline: 'The OG of every school bag.', length: 160, width: 11,
    parts: [
      { len: 0.025, w0: 0.62, w1: 0.74, color: '#1747b5', mat: 'plastic', round: 'back' },
      { len: 0.555, w0: 0.82, w1: 0.86, color: '#f7f6f1', mat: 'plastic', pattern: { kind: 'facets', color: 'rgba(0,0,0,.10)' }, print: { text: 'Reynolds  045  FINE CARBURE', color: '#1747b5', size: 0.52, weight: 700 } },
      { len: 0.05, w0: 0.92, w1: 0.96, color: '#1747b5', mat: 'plastic' },
      { len: 0.37, w0: 0.96, w1: 0.82, color: '#1747b5', mat: 'plastic', round: 'front' },
    ],
    clip: { from: 0.66, to: 0.965, style: 'plastic', color: '#1340a3' },
    stats: { weight: 4, power: 6, stability: 5, accuracy: 8 },
  },
  {
    // uncapped, with the cap posted on the back — the way it sits in a schoolkid's hand
    id: 'reynolds-trimax', name: 'Reynolds Trimax', tagline: 'Needle tip, fluid ink, pure swagger.', length: 172, width: 12,
    parts: [
      { len: 0.022, w0: 0.66, w1: 0.84, color: '#2f86e6', mat: 'plastic', round: 'back' },
      { len: 0.27, w0: 1, w1: 0.98, color: '#151a36', mat: 'plastic' },
      { len: 0.012, w0: 0.97, color: '#0b0e1f', mat: 'plastic' },
      { len: 0.441, w0: 0.92, w1: 0.9, color: '#161c3d', mat: 'plastic', pattern: { kind: 'triangles', color: '#2f8de8' },
        prints: [
          { text: 'Reynolds', color: '#e3342b', size: 0.5, weight: 800, italic: true, at: 0.36, font: 'script' },
          { text: 'TRIMAX', color: '#ffffff', size: 0.4, weight: 800, italic: true, at: 0.7 },
        ] },
      { len: 0.155, w0: 0.86, w1: 0.78, color: '#bfe0ff', mat: 'clear', feed: '#2f8de8' },
      { len: 0.06, w0: 0.6, w1: 0.32, color: '#3a92f0', mat: 'plastic', ribs: 1.6 },
      { len: 0.04, w0: 0.14, w1: 0.08, color: '#d8dde4', mat: 'metal', round: 'front' },
    ],
    clip: { from: 0.03, to: 0.26, style: 'chrome' },
    stats: { weight: 5, power: 8, stability: 5, accuracy: 8 },
  },
  {
    id: 'cello-gripper', name: 'Cello Gripper', tagline: 'Rubber grip, zero slip.', length: 160, width: 12,
    parts: [
      // clear cap posted on the back, see-through barrel with the blue refill, blue rubber grip, blue cone
      { len: 0.02, w0: 0.72, w1: 0.86, color: '#c6d8f6', mat: 'clear', round: 'back' },
      { len: 0.26, w0: 1, w1: 0.98, color: '#e4eeff', mat: 'clear' },
      { len: 0.012, w0: 0.96, color: '#b9cdee', mat: 'clear' },
      { len: 0.388, w0: 0.84, w1: 0.86, color: '#eef4ff', mat: 'clear', refill: true, ink: '#1b3a9e',
        print: { text: 'cello  GRIPPER', color: '#1d43a8', size: 0.42, weight: 800, at: 0.45 } },
      { len: 0.19, w0: 0.97, w1: 0.9, color: '#1d3f9e', mat: 'rubber', ribs: 2.2 },
      { len: 0.1, w0: 0.78, w1: 0.34, color: '#2a56c8', mat: 'plastic' },
      { len: 0.03, w0: 0.16, w1: 0.1, color: '#d8dde4', mat: 'metal', round: 'front' },
    ],
    clip: { from: 0.04, to: 0.25, style: 'plastic', color: '#b8cdf0' },
    stats: { weight: 5, power: 6, stability: 7, accuracy: 6 },
  },
  {
    id: 'cello-butterflow', name: 'Cello Butterflow', tagline: 'Glides like butter, hits like a brick.', length: 160, width: 12,
    parts: [
      { len: 0.03, w0: 0.72, w1: 0.82, color: '#1d5fc0', mat: 'plastic', round: 'back' },
      { len: 0.45, w0: 0.88, color: '#47aef0', mat: 'plastic', pattern: { kind: 'wave', color: 'rgba(255,255,255,.75)' }, print: { text: 'Butterflow', color: '#0f3d8a', size: 0.55, weight: 800, italic: true } },
      { len: 0.15, w0: 0.94, color: '#7cc8f5', mat: 'gel', ribs: 3 },
      { len: 0.37, w0: 1, w1: 0.84, color: '#1d5fc0', mat: 'plastic', round: 'front' },
    ],
    clip: { from: 0.67, to: 0.97, style: 'plastic', color: '#174fa3' },
    stats: { weight: 4, power: 7, stability: 4, accuracy: 8 },
  },
  {
    id: 'cello-finegrip', name: 'Cello Finegrip', tagline: 'The board-exam favourite.', length: 158, width: 12,
    parts: [
      { len: 0.03, w0: 0.7, w1: 0.8, color: '#1b2a55', mat: 'plastic', round: 'back' },
      { len: 0.42, w0: 0.88, color: '#dfe3e8', mat: 'brushed', print: { text: 'cello  Finegrip', color: '#1b2a55', size: 0.5, weight: 800 } },
      { len: 0.19, w0: 0.95, w1: 0.97, color: '#1b2550', mat: 'rubber', ribs: 2.2 },
      { len: 0.36, w0: 1, w1: 0.85, color: '#18234c', mat: 'plastic', round: 'front' },
    ],
    clip: { from: 0.68, to: 0.97, style: 'chrome' },
    stats: { weight: 4, power: 5, stability: 6, accuracy: 9 },
  },
  {
    id: 'parker-jotter', name: 'Parker Jotter', tagline: 'Gift from Mama. Heavy artillery.', length: 146, width: 13,
    parts: [
      { len: 0.045, w0: 0.6, w1: 0.62, color: '#d6d9de', mat: 'metal', round: 'back' },
      { len: 0.02, w0: 0.75, color: '#8d939b', mat: 'metal' },
      { len: 0.29, w0: 0.97, color: '#c7cbd1', mat: 'metal' },
      { len: 0.025, w0: 1, color: '#eef0f3', mat: 'metal' },
      { len: 0.5, w0: 0.97, w1: 0.95, color: '#b9bec5', mat: 'brushed', print: { text: 'PARKER', color: 'rgba(60,64,70,.55)', size: 0.42, weight: 700 } },
      { len: 0.12, w0: 0.95, w1: 0.32, color: '#c7cbd1', mat: 'metal' },
    ],
    clip: { from: 0.07, to: 0.32, style: 'arrow' },
    stats: { weight: 9, power: 6, stability: 9, accuracy: 6 },
  },
  {
    id: 'hauser-xo', name: 'Hauser XO', tagline: 'Pastel, slim and sneaky.', length: 162, width: 11.5,
    parts: [
      { len: 0.03, w0: 0.78, w1: 0.86, color: '#66c4c2', mat: 'matte', round: 'back' },
      { len: 0.6, w0: 0.9, color: '#6fcac8', mat: 'matte', print: { text: 'HAUSER   XO', color: '#24504f', size: 0.55, weight: 800 } },
      { len: 0.37, w0: 1, w1: 0.8, color: '#62bfbd', mat: 'matte', round: 'front' },
    ],
    clip: { from: 0.69, to: 0.97, style: 'plastic', color: '#57b3b1' },
    stats: { weight: 4, power: 7, stability: 5, accuracy: 7 },
  },
  {
    id: 'flair-writometer', name: 'Flair Writo-meter', tagline: 'Writes 10 km. Slides forever.', length: 176, width: 12.5,
    parts: [
      { len: 0.03, w0: 0.7, w1: 0.8, color: '#22409a', mat: 'plastic', round: 'back' },
      { len: 0.56, w0: 0.86, w1: 0.9, color: '#dfe8f5', mat: 'clear', refill: true, ink: '#2240b8', print: { text: 'Flair  Writo-meter  10 km', color: '#22409a', size: 0.46, weight: 800 } },
      { len: 0.035, w0: 0.96, color: '#c5ccd6', mat: 'metal' },
      { len: 0.375, w0: 0.99, w1: 0.82, color: '#22409a', mat: 'plastic', round: 'front' },
    ],
    clip: { from: 0.69, to: 0.97, style: 'chrome' },
    stats: { weight: 3, power: 8, stability: 3, accuracy: 7 },
  },
  {
    id: 'linc-pentonic', name: 'Linc Pentonic', tagline: 'Matte black. Exam-hall icon.', length: 162, width: 10.5,
    parts: [
      { len: 0.025, w0: 0.72, w1: 0.82, color: '#141518', mat: 'matte', round: 'back' },
      { len: 0.6, w0: 0.88, color: '#17181b', mat: 'matte', print: { text: 'pentonic', color: '#f2f2f2', size: 0.62, weight: 700 } },
      { len: 0.375, w0: 1, w1: 0.8, color: '#121316', mat: 'matte', round: 'front' },
    ],
    clip: { from: 0.67, to: 0.975, style: 'plastic', color: '#0b0b0d' },
    stats: { weight: 4, power: 7, stability: 5, accuracy: 8 },
  },
  {
    id: 'luxor-pilot', name: 'Luxor Pilot V5', tagline: 'Liquid ink, liquid moves.', length: 152, width: 12,
    parts: [
      { len: 0.03, w0: 0.72, w1: 0.82, color: '#1e3b86', mat: 'plastic', round: 'back' },
      { len: 0.38, w0: 0.88, color: '#21418f', mat: 'plastic', print: { text: 'V5', color: '#ffffff', size: 0.85, weight: 800, italic: true } },
      { len: 0.2, w0: 0.88, color: '#d8e3f2', mat: 'clear', ink: '#3a4c7a' },
      { len: 0.39, w0: 1, w1: 0.84, color: '#21418f', mat: 'plastic', round: 'front' },
    ],
    clip: { from: 0.66, to: 0.97, style: 'chrome' },
    stats: { weight: 5, power: 6, stability: 6, accuracy: 7 },
  },
  {
    id: 'montex-megatop', name: 'Montex Mega Top', tagline: 'That giant cap means business.', length: 160, width: 13,
    parts: [
      { len: 0.03, w0: 0.66, w1: 0.76, color: '#2a4fbf', mat: 'plastic', round: 'back' },
      { len: 0.42, w0: 0.8, color: '#eef3fb', mat: 'clear', refill: true, ink: '#1f3fae', print: { text: 'MONTEX  Mega Top', color: '#2349b8', size: 0.5, weight: 800 } },
      { len: 0.14, w0: 0.86, color: '#2a52c9', mat: 'rubber', ribs: 2.4 },
      { len: 0.24, w0: 0.92, w1: 0.9, color: '#2a4fbf', mat: 'plastic' },
      { len: 0.17, w0: 1, w1: 0.98, color: '#1f44b0', mat: 'plastic', round: 'front' },
    ],
    clip: { from: 0.62, to: 0.84, style: 'chrome' },
    stats: { weight: 6, power: 5, stability: 8, accuracy: 5 },
  },
  {
    id: 'nataraj', name: 'Nataraj', tagline: 'Red-black stripes. Respect.', length: 158, width: 11.5,
    parts: [
      { len: 0.03, w0: 0.72, w1: 0.82, color: '#121212', mat: 'plastic', round: 'back' },
      { len: 0.62, w0: 0.88, color: '#c4161c', mat: 'plastic', pattern: { kind: 'stripes', color: '#141414' }, print: { text: 'NATARAJ', color: '#f3d36b', size: 0.5, weight: 800 } },
      { len: 0.35, w0: 1, w1: 0.84, color: '#121212', mat: 'plastic', round: 'front' },
    ],
    clip: { from: 0.68, to: 0.97, style: 'plastic', color: '#0a0a0a' },
    stats: { weight: 5, power: 6, stability: 6, accuracy: 7 },
  },
  {
    id: 'classmate-octane', name: 'Classmate Octane', tagline: 'Octagonal body. Neon attitude.', length: 164, width: 12.5,
    parts: [
      { len: 0.03, w0: 0.74, w1: 0.84, color: '#1d7fe6', mat: 'plastic', round: 'back' },
      { len: 0.6, w0: 0.9, color: '#1b1c20', mat: 'plastic', pattern: { kind: 'facets', color: 'rgba(255,255,255,.12)' }, print: { text: 'classmate  OCTANE  gel', color: '#4fb3ff', size: 0.5, weight: 800 } },
      { len: 0.37, w0: 1, w1: 0.86, color: '#1d7fe6', mat: 'plastic', round: 'front' },
    ],
    clip: { from: 0.68, to: 0.97, style: 'plastic', color: '#141518' },
    stats: { weight: 6, power: 8, stability: 5, accuracy: 6 },
  },
  {
    id: 'linc-glycer', name: 'Linc Glycer', tagline: 'Squishy glycerine grip.', length: 160, width: 12.5,
    parts: [
      { len: 0.03, w0: 0.72, w1: 0.82, color: '#1b2244', mat: 'plastic', round: 'back' },
      { len: 0.44, w0: 0.88, color: '#1e2650', mat: 'plastic', print: { text: 'LINC  glycer', color: '#ffffff', size: 0.56, weight: 700, italic: true } },
      { len: 0.17, w0: 0.96, w1: 0.98, color: '#6f8ff0', mat: 'gel', ribs: 4 },
      { len: 0.025, w0: 1, color: '#d6dae1', mat: 'metal' },
      { len: 0.335, w0: 1, w1: 0.84, color: '#1b2244', mat: 'plastic', round: 'front' },
    ],
    clip: { from: 0.7, to: 0.97, style: 'chrome' },
    stats: { weight: 5, power: 5, stability: 7, accuracy: 8 },
  },
  {
    id: 'add-gel-achiever', name: 'Add Gel Achiever', tagline: 'Topper energy.', length: 156, width: 14,
    parts: [
      { len: 0.035, w0: 0.8, w1: 0.9, color: '#2846b8', mat: 'plastic', round: 'back' },
      { len: 0.3, w0: 0.94, color: '#cbbf9f', mat: 'metal', print: { text: 'ADD GEL', color: '#3b3424', size: 0.46, weight: 800 } },
      { len: 0.24, w0: 0.94, color: '#d8dde4', mat: 'clear', ink: '#25262b', print: { text: 'Achiever', color: '#f4f4f4', size: 0.5, weight: 700, italic: true } },
      { len: 0.025, w0: 0.97, color: '#9ea4ad', mat: 'metal' },
      { len: 0.33, w0: 1, w1: 0.96, color: '#d2c6a6', mat: 'metal' },
      { len: 0.07, w0: 0.96, w1: 0.9, color: '#2846b8', mat: 'plastic', round: 'front' },
    ],
    clip: { from: 0.7, to: 0.92, style: 'chrome' },
    stats: { weight: 7, power: 6, stability: 7, accuracy: 6 },
  },
  {
    id: 'rorito-fantaflo', name: 'Rorito Fanta Flo', tagline: 'Blue swirl on the bench.', length: 156, width: 12,
    parts: [
      { len: 0.03, w0: 0.72, w1: 0.82, color: '#d9dde3', mat: 'metal', round: 'back' },
      { len: 0.6, w0: 0.9, color: '#1d47b8', mat: 'plastic', pattern: { kind: 'swirl', color: 'rgba(255,255,255,.85)' }, print: { text: 'Rorito  FANTA FLO', color: '#ffe066', size: 0.5, weight: 800, italic: true } },
      { len: 0.37, w0: 1, w1: 0.86, color: '#c6cbd2', mat: 'metal', round: 'front' },
    ],
    clip: { from: 0.68, to: 0.97, style: 'chrome' },
    stats: { weight: 4, power: 8, stability: 4, accuracy: 7 },
  },
  {
    id: 'cello-maxriter', name: 'Cello Maxriter', tagline: 'Chunky. Built for long exams.', length: 160, width: 14,
    parts: [
      { len: 0.03, w0: 0.7, w1: 0.8, color: '#1c1d22', mat: 'plastic', round: 'back' },
      { len: 0.42, w0: 0.84, color: '#e2e6ec', mat: 'clear', refill: true, ink: '#1f3fae', print: { text: 'cello  MAXRITER', color: '#1c1d22', size: 0.46, weight: 800 } },
      { len: 0.19, w0: 0.97, w1: 1, color: '#1d1e22', mat: 'rubber', ribs: 2.6 },
      { len: 0.36, w0: 1, w1: 0.86, color: '#1c1d22', mat: 'plastic', round: 'front' },
    ],
    clip: { from: 0.68, to: 0.97, style: 'chrome' },
    stats: { weight: 7, power: 5, stability: 8, accuracy: 5 },
  },
  {
    id: 'pentonic-brt', name: 'Pentonic B-RT', tagline: 'Click. Aim. Flick.', length: 154, width: 11.5,
    parts: [
      { len: 0.06, w0: 0.5, w1: 0.55, color: '#2f6df0', mat: 'plastic', round: 'back' },
      { len: 0.56, w0: 0.9, w1: 0.96, color: '#17181b', mat: 'matte', round: 'back', print: { text: 'pentonic  B-RT', color: '#f2f2f2', size: 0.46, weight: 700, at: 0.77 } },
      { len: 0.24, w0: 1, w1: 0.96, color: '#24262b', mat: 'rubber', ribs: 2.6 },
      { len: 0.12, w0: 0.96, w1: 0.34, color: '#17181b', mat: 'matte' },
      { len: 0.02, w0: 0.2, w1: 0.14, color: '#d8dbe0', mat: 'metal', round: 'front' },
    ],
    clip: { from: 0.05, to: 0.34, style: 'plastic', color: '#0e0f11' },
    stats: { weight: 5, power: 7, stability: 6, accuracy: 7 },
  },
];

/** Pens are drawn a little larger than life so they read clearly on phones. */
const PEN_SCALE = 1.35;
export const PENS: PenSpec[] = RAW_PENS.map((p) => ({ ...p, length: Math.round(p.length * PEN_SCALE), width: Math.round(p.width * PEN_SCALE * 10) / 10 }));

export const penById = (id: string): PenSpec => PENS.find((p) => p.id === id) ?? PENS[0];

/** Physics parameters derived from the pen's stats and size. */
export function penPhysics(p: PenSpec) {
  const s = p.stats;
  const w = s.weight;
  return {
    // heavy pens carry much more momentum into a hit (≈2.3x from weight 3 to 9)
    density: 0.0008 + w * 0.00036,
    // light pens lose speed sooner on the wood; heavy ones keep gliding
    frictionAir: 0.026 + s.stability * 0.0022 - w * 0.0011,
    restitution: 0.68 - w * 0.03,
    friction: 0.06,
    // a light pen leaves the finger faster than a heavy steel one
    powerMul: (0.72 + s.power * 0.055) * (1.2 - w * 0.042),
    spinMul: (1.25 - s.stability * 0.06) * (1.2 - w * 0.04),
    aimJitter: (10 - s.accuracy) * 0.0055, // radians of random error
    hop: 1.35 - w * 0.1, // how high it jumps off the desk on a flick or hit (visual)
    pitch: 1.18 - w * 0.035, // sound pitch: light plastic clicks, heavy metal thuds
  };
}

/** Rough real-world weight in grams, for the UI. */
export const penGrams = (p: PenSpec) => Math.round(5 + p.stats.weight * 2.1);
