/**
 * Procedural classroom art, modelled on photos of Indian school classrooms:
 * long narrow varnished wooden bench tops with a pen groove and inkwell hole,
 * iron frames, kota-stone floors, whitewashed walls with a painted dado,
 * black-green chalkboard, tall barred windows and long-rod ceiling fans.
 * Everything is drawn with Canvas 2D at load time — no image assets.
 */

export const WORLD = { w: 1600, h: 900 };
// a real bench top is long and narrow (≈ 150 × 50 cm)
export const DESK = { x: 110, y: 215, w: 1380, h: 470 };

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

const HAND = '"Kalam", "Comic Sans MS", cursive';

/* ───────────────────────── noise ───────────────────────── */

function hash(x: number, y: number, s: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number, s: number, oct = 4) {
  let t = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    t += vnoise(x * f, y * f, s + i * 17) * amp;
    f *= 2.03;
    amp *= 0.5;
  }
  return t;
}

/**
 * Realistic plank wood: long straight grain along x, figure from fbm,
 * pores, and a slightly different tone per plank.
 * `tone` darkens (<1) or lightens (>1) the whole thing.
 */
export function drawWood(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, tone = 1, plankH = 0) {
  // compute large boards at reduced resolution (the grain is smooth) to keep low-end phones fast
  const q = Math.min(1, Math.sqrt(450000 / Math.max(1, w * h)));
  if (q < 0.98) {
    const tmp = canvas(w * q, h * q);
    drawWoodRaw(tmp.getContext('2d')!, tmp.width, tmp.height, seed, tone, plankH * q);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tmp, 0, 0, w, h);
    return;
  }
  drawWoodRaw(ctx, w, h, seed, tone, plankH);
}

function drawWoodRaw(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, tone = 1, plankH = 0) {
  const W = Math.round(w), H = Math.round(h);
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const sc = 1100 / Math.max(W, 1); // keep grain size constant-ish across resolutions
  const planks = plankH > 0 ? Math.max(1, Math.round(H / plankH)) : Math.max(1, Math.round(H / (W / 5.5)));
  const ph = H / planks;
  // dark varnished teak / sheesham palette
  const dark = [62, 34, 18], mid = [112, 66, 36], light = [150, 96, 56];
  for (let y = 0; y < H; y++) {
    const p = Math.min(planks - 1, Math.floor(y / ph));
    const ps = seed + p * 101;
    const plankTone = 0.9 + hash(p, 3, seed) * 0.2;
    const yy = (y - p * ph) * sc;
    for (let x = 0; x < W; x++) {
      const xx = x * sc;
      const warp = fbm(xx * 0.0016, yy * 0.012, ps, 3) * 6;
      const g = yy * 0.085 + warp + Math.sin(xx * 0.0011 + p) * 0.6;
      const ring = 0.5 + 0.5 * Math.sin(g * Math.PI * 2);
      const band = Math.pow(ring, 2.2);
      const fig = fbm(xx * 0.004, yy * 0.03, ps + 7, 3);
      const pore = vnoise(xx * 0.09, yy * 0.9, ps + 3);
      let r = mid[0] + (light[0] - mid[0]) * fig - (mid[0] - dark[0]) * band * 0.75;
      let gg = mid[1] + (light[1] - mid[1]) * fig - (mid[1] - dark[1]) * band * 0.75;
      let b = mid[2] + (light[2] - mid[2]) * fig - (mid[2] - dark[2]) * band * 0.75;
      const pk = pore < 0.16 ? 0.82 : 1;
      const k = tone * plankTone * pk;
      const i = (y * W + x) * 4;
      d[i] = Math.min(255, r * k);
      d[i + 1] = Math.min(255, gg * k);
      d[i + 2] = Math.min(255, b * k);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // plank joints
  for (let p = 1; p < planks; p++) {
    const y0 = p * ph;
    ctx.fillStyle = 'rgba(20,9,3,0.75)';
    ctx.fillRect(0, y0 - 1.2, W, 2.4);
    ctx.fillStyle = 'rgba(255,215,160,0.12)';
    ctx.fillRect(0, y0 + 1.2, W, 1.2);
  }
}

function carve(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, rot: number, alpha = 0.6) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.font = `700 ${size}px ${HAND}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // carved groove: light lower lip, dark cut
  ctx.fillStyle = `rgba(230,180,120,${alpha * 0.35})`;
  ctx.fillText(text, 0.9, 1.5);
  ctx.fillStyle = `rgba(28,12,4,${alpha})`;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function scribble(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, rot: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.font = `400 ${size}px ${HAND}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** The playing surface — one long, worn classroom bench top. */
export function drawDeskTop(scale: number): HTMLCanvasElement {
  const { w, h } = DESK;
  const rim = 14;
  const c = canvas((w + rim * 2) * scale, (h + rim * 2) * scale);
  const ctx = c.getContext('2d')!;
  const r = rng(77);

  // wood at native pixel size, then everything else in world units
  const wood = canvas(c.width, c.height);
  drawWood(wood.getContext('2d')!, wood.width, wood.height, 1234, 0.95, (h * scale) / 2);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, c.width, c.height, 10 * scale);
  ctx.clip();
  ctx.drawImage(wood, 0, 0);
  ctx.restore();
  ctx.scale(scale, scale);

  const W = w + rim * 2, H = h + rim * 2;
  // rounded, worn edges: lighter rim where hands rub, dark grime just inside
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, 10);
  ctx.clip();
  const edge = (x0: number, y0: number, x1: number, y1: number, a: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(255,214,160,${a})`);
    g.addColorStop(0.35, 'rgba(255,214,160,0)');
    g.addColorStop(0.6, 'rgba(20,8,2,0.18)');
    g.addColorStop(1, 'rgba(20,8,2,0)');
    return g;
  };
  ctx.fillStyle = edge(0, H, 0, H - 30, 0.32); ctx.fillRect(0, H - 30, W, 30); // front edge (elbows)
  ctx.fillStyle = edge(0, 0, 0, 26, 0.18); ctx.fillRect(0, 0, W, 26);
  ctx.fillStyle = edge(0, 0, 26, 0, 0.2); ctx.fillRect(0, 0, 26, H);
  ctx.fillStyle = edge(W, 0, W - 26, 0, 0.2); ctx.fillRect(W - 26, 0, 26, H);

  // varnish sheen and wear patches where elbows and notebooks rest
  const sheen = ctx.createLinearGradient(0, 0, W, H);
  sheen.addColorStop(0, 'rgba(255,240,210,0)');
  sheen.addColorStop(0.45, 'rgba(255,240,210,0.07)');
  sheen.addColorStop(0.55, 'rgba(255,240,210,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);
  for (const [cx, cy, rx] of [[W * 0.27, H * 0.7, 260], [W * 0.73, H * 0.68, 240]] as const) {
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, rx);
    g.addColorStop(0, 'rgba(205,150,95,0.2)');
    g.addColorStop(1, 'rgba(205,150,95,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();

  ctx.save();
  ctx.translate(rim, rim);

  // pen groove along the back edge, with an inkwell hole near one end
  const gy = 30;
  ctx.fillStyle = 'rgba(18,7,2,0.72)';
  ctx.beginPath(); ctx.roundRect(90, gy - 7, w - 330, 14, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,205,150,0.16)';
  ctx.fillRect(96, gy + 5, w - 342, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(96, gy - 6, w - 342, 3);
  // inkwell hole with a brass ring
  const ix = w - 160, iy = gy;
  ctx.fillStyle = '#8a6a2f';
  ctx.beginPath(); ctx.arc(ix, iy, 17, 0, Math.PI * 2); ctx.fill();
  const ring = ctx.createLinearGradient(ix - 17, iy - 17, ix + 17, iy + 17);
  ring.addColorStop(0, '#e2c27a'); ring.addColorStop(0.5, '#8d6a2c'); ring.addColorStop(1, '#5a4218');
  ctx.strokeStyle = ring; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(ix, iy, 15, 0, Math.PI * 2); ctx.stroke();
  const hole = ctx.createRadialGradient(ix - 3, iy - 3, 1, ix, iy, 13);
  hole.addColorStop(0, '#0b0603'); hole.addColorStop(1, '#22140a');
  ctx.fillStyle = hole;
  ctx.beginPath(); ctx.arc(ix, iy, 12.5, 0, Math.PI * 2); ctx.fill();
  // old ink spill around the inkwell
  ctx.fillStyle = 'rgba(16,22,70,0.35)';
  ctx.beginPath(); ctx.ellipse(ix - 26, iy + 20, 28, 12, 0.4, 0, Math.PI * 2); ctx.fill();

  // scratches: long knife scrapes and short nicks
  for (let i = 0; i < 220; i++) {
    const x = r() * w, y = 50 + r() * (h - 50);
    const len = r() < 0.85 ? 4 + r() * 26 : 40 + r() * 120;
    const a = (r() - 0.5) * 0.7 + (r() < 0.25 ? Math.PI / 2 : 0);
    const light = r() < 0.65;
    ctx.strokeStyle = light ? `rgba(225,170,110,${0.1 + r() * 0.22})` : `rgba(20,8,2,${0.15 + r() * 0.25})`;
    ctx.lineWidth = 0.5 + r() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }

  // ink blots and blue ball-pen doodles
  const blots: [number, number, number][] = [[920, 140, 13], [180, 390, 8], [640, 410, 5], [1130, 300, 10], [420, 120, 6]];
  for (const [bx, by, br] of blots) {
    ctx.fillStyle = 'rgba(18,28,95,0.45)';
    ctx.beginPath();
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16) * Math.PI * 2;
      const rad = br * (0.65 + r() * 0.7);
      const px = bx + Math.cos(ang) * rad, py = by + Math.sin(ang) * rad * 0.8;
      k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(30,50,150,0.32)';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); // doodled star
  for (let k = 0; k <= 5; k++) {
    const a = -Math.PI / 2 + k * ((Math.PI * 4) / 5);
    const px = 1240 + Math.cos(a) * 20, py = 400 + Math.sin(a) * 20;
    k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.stroke();

  // carvings and graffiti, the way every Indian bench has them
  const INK = 'rgba(30,55,175,0.78)', LEAD = 'rgba(205,200,215,0.55)', SCRATCH = 'rgba(232,180,120,0.5)';

  // FLAMES — two names, common letters struck off, count round F-L-A-M-E-S
  ctx.save();
  ctx.translate(60, 225);
  ctx.rotate(-0.05);
  ctx.scale(1.4, 1.4);
  ctx.font = `400 20px ${HAND}`;
  ctx.fillStyle = INK;
  // common letters I and E struck off → 7 + 4 = 11 left
  const n1 = 'ABHISHEAK', n2 = 'DIMPLE';
  const struck1 = [false, false, false, true, false, false, true, false, false], struck2 = [false, true, false, false, false, true];
  const row = (name: string, st: boolean[], y: number) => {
    let x = 0;
    for (let k = 0; k < name.length; k++) {
      ctx.fillText(name[k], x, y);
      const w = ctx.measureText(name[k]).width;
      if (st[k]) { ctx.fillRect(x - 2, y - 7, w + 4, 1.6); }
      x += w + 6;
    }
  };
  row(n1, struck1, 0);
  row(n2, struck2, 26);
  ctx.font = `400 15px ${HAND}`;
  ctx.fillText('11 letters', 205, 14);
  ctx.font = `700 24px ${HAND}`;
  const fl = 'FLAMES';
  const gone = [true, true, true, false, true, true]; // counting 11 each time leaves M
  let fx = 0;
  for (let k = 0; k < 6; k++) {
    ctx.fillText(fl[k], fx, 62);
    const w = ctx.measureText(fl[k]).width;
    if (gone[k]) ctx.fillRect(fx - 2, 54, w + 4, 2);
    else { ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(fx + w / 2, 54, w * 0.9, 14, 0, 0, Math.PI * 2); ctx.stroke(); }
    fx += w + 9;
  }
  ctx.font = `400 16px ${HAND}`;
  ctx.fillText('= MARRIAGE !!  :D', 6, 88);
  ctx.restore();

  // heart carved with a compass point, initials inside
  ctx.save();
  ctx.translate(610, 120);
  ctx.rotate(0.08);
  ctx.strokeStyle = 'rgba(28,12,4,0.6)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 26);
  ctx.bezierCurveTo(-48, -6, -26, -40, 0, -16);
  ctx.bezierCurveTo(26, -40, 48, -6, 0, 26);
  ctx.stroke();
  ctx.strokeStyle = SCRATCH; ctx.lineWidth = 0.8;
  ctx.translate(0.8, 1.4); ctx.stroke();
  ctx.restore();
  carve(ctx, 'R + P', 610, 112, 18, 0.08);
  // an arrow through it
  ctx.strokeStyle = 'rgba(28,12,4,0.5)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(560, 150); ctx.lineTo(668, 92); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(668, 92); ctx.lineTo(656, 92); ctx.moveTo(668, 92); ctx.lineTo(662, 102); ctx.stroke();

  carve(ctx, 'OM WAS HERE', 1010, 424, 24, -0.04, 0.55);
  carve(ctx, '2019-20', 1010, 448, 16, -0.04, 0.45);
  carve(ctx, 'VARUN  ROLL NO. 23', 220, 100, 22, -0.06, 0.55);
  carve(ctx, '8-B', 1190, 205, 36, 0.07);
  carve(ctx, 'JAI MATA DI', 420, 444, 16, 0.02, 0.4);
  scribble(ctx, 'पास हो जाएंगे', 960, 170, 26, -0.06, INK);
  scribble(ctx, 'BOARDS → 87 days left!!', 760, 222, 22, 0.03, LEAD);

  // book-cricket scorecard in pencil
  ctx.save();
  ctx.translate(660, 320);
  ctx.rotate(-0.03);
  ctx.scale(1.3, 1.3);
  ctx.fillStyle = LEAD;
  ctx.font = `700 15px ${HAND}`;
  ctx.fillText('BOOK CRICKET', 0, 0);
  ctx.font = `400 14px ${HAND}`;
  ctx.fillText('Pranav  4 6 0 2 W 6 4 ... 86/3', 0, 20);
  ctx.fillText('Soham   0 W 2 W 4 W ... 42 all out', 0, 38);
  ctx.strokeStyle = LEAD; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(118, 5); ctx.stroke();
  ctx.restore();

  // dots-and-boxes game, half played, initials in the won boxes
  ctx.save();
  ctx.translate(1150, 270);
  ctx.rotate(0.05);
  const G = 20;
  ctx.fillStyle = 'rgba(40,40,50,0.65)';
  for (let gx = 0; gx < 6; gx++) for (let gy = 0; gy < 5; gy++) { ctx.beginPath(); ctx.arc(gx * G, gy * G, 1.8, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = LEAD; ctx.lineWidth = 1.3;
  const rr = rng(9);
  for (let gx = 0; gx < 5; gx++) for (let gy = 0; gy < 5; gy++) if (rr() < 0.55) { ctx.beginPath(); ctx.moveTo(gx * G, gy * G); ctx.lineTo(gx * G + G, gy * G); ctx.stroke(); }
  for (let gx = 0; gx < 6; gx++) for (let gy = 0; gy < 4; gy++) if (rr() < 0.55) { ctx.beginPath(); ctx.moveTo(gx * G, gy * G); ctx.lineTo(gx * G, gy * G + G); ctx.stroke(); }
  ctx.font = `700 11px ${HAND}`;
  ctx.fillStyle = LEAD;
  ([[0, 0, 'N'], [1, 0, 'N'], [3, 2, 'P'], [4, 3, 'P'], [2, 1, 'N']] as const).forEach(([bx, by, t]) => ctx.fillText(t, bx * G + 6, by * G + 14));
  ctx.restore();

  // stick-figure caricature of the teacher
  ctx.save();
  ctx.translate(1290, 100);
  ctx.scale(1.3, 1.3);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke(); // head
  ctx.beginPath(); ctx.arc(-5, -1, 3.5, 0, Math.PI * 2); ctx.arc(5, -1, 3.5, 0, Math.PI * 2); ctx.stroke(); // glasses
  ctx.beginPath(); ctx.moveTo(-6, 6); ctx.quadraticCurveTo(0, 2, 6, 6); ctx.stroke(); // moustache
  ctx.beginPath(); ctx.moveTo(0, 13); ctx.lineTo(0, 44); ctx.moveTo(0, 22); ctx.lineTo(-16, 32); ctx.moveTo(0, 22); ctx.lineTo(18, 14); ctx.moveTo(0, 44); ctx.lineTo(-10, 62); ctx.moveTo(0, 44); ctx.lineTo(10, 62); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(18, 14); ctx.lineTo(34, 0); ctx.stroke(); // the cane
  ctx.font = `400 15px ${HAND}`;
  ctx.fillStyle = INK;
  ctx.fillText('Sharma Sir', -30, 82);
  ctx.restore();

  // compass-scratched tic-tac-toe
  ctx.save();
  ctx.translate(430, 330);
  ctx.rotate(-0.08);
  ctx.strokeStyle = SCRATCH;
  ctx.lineWidth = 1.6;
  for (let i = 1; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(i * 18, 0); ctx.lineTo(i * 18, 54); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * 18); ctx.lineTo(54, i * 18); ctx.stroke();
  }
  ctx.font = `700 13px ${HAND}`;
  ctx.fillStyle = 'rgba(225,170,110,0.45)';
  ctx.fillText('X', 4, 14); ctx.fillText('O', 22, 32); ctx.fillText('X', 40, 50); ctx.fillText('O', 40, 14);
  ctx.restore();
  // compass holes where someone kept stabbing the wood
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = 'rgba(15,6,1,0.75)';
    ctx.beginPath(); ctx.arc(860 + r() * 60, 400 + r() * 40, 1.2, 0, Math.PI * 2); ctx.fill();
  }
  // a dried chewing-gum blob and a torn sticker
  ctx.fillStyle = 'rgba(210,150,170,0.6)';
  ctx.beginPath(); ctx.ellipse(70, 430, 7, 5, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(245,235,200,0.55)';
  ctx.beginPath(); ctx.moveTo(1300, 420); ctx.lineTo(1334, 414); ctx.lineTo(1338, 440); ctx.lineTo(1310, 446); ctx.closePath(); ctx.fill();
  ctx.restore();

  // outline of the top's edge
  ctx.strokeStyle = 'rgba(12,5,1,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(1, 1, W - 2, H - 2, 10); ctx.stroke();
  return c;
}

/** Bench seat plank (behind the desk top) or the next row's seat. */
export function drawSeat(w: number, h: number, seed: number): HTMLCanvasElement {
  const c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  const wood = canvas(w, h);
  drawWood(wood.getContext('2d')!, w, h, seed, 0.85, h / 2);
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 8);
  ctx.clip();
  ctx.drawImage(wood, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,210,150,0.18)');
  g.addColorStop(0.2, 'rgba(0,0,0,0)');
  g.addColorStop(0.85, 'rgba(0,0,0,0.1)');
  g.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(12,5,1,0.7)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);
  return c;
}

/** Kota-stone floor slab, tileable (greenish-grey limestone). */
export function drawFloorTile(): HTMLCanvasElement {
  const s = 256;
  const c = canvas(s, s);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++) {
      const slab = (x < 128 ? 0 : 1) + (y < 128 ? 0 : 2);
      const n = fbm(x * 0.03, y * 0.03, 5 + slab * 13, 4);
      const v = 104 + n * 34 + slab * 3;
      const i = (y * s + x) * 4;
      img.data[i] = v * 0.98;
      img.data[i + 1] = v * 1.0;
      img.data[i + 2] = v * 0.9;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  ctx.fillStyle = 'rgba(40,38,32,0.6)';
  for (const p of [0, 128]) {
    ctx.fillRect(p, 0, 2, s);
    ctx.fillRect(0, p, s, 2);
  }
  return c;
}

export function drawNotebook(w: number, h: number, open: boolean, seed: number): HTMLCanvasElement {
  const c = canvas(w + 10, h + 10);
  const ctx = c.getContext('2d')!;
  const r = rng(seed);
  ctx.translate(5, 5);
  if (!open) {
    // brown-paper covered notebook with a name label (a school ritual)
    ctx.fillStyle = '#9b6b3c';
    ctx.beginPath(); ctx.roundRect(0, 0, w, h, 4); ctx.fill();
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(${r() < 0.5 ? '255,230,190' : '60,30,10'},${r() * 0.1})`;
      ctx.fillRect(r() * w, r() * h, 2 + r() * 10, 1);
    }
    ctx.fillStyle = '#f6f0de';
    ctx.fillRect(w * 0.18, h * 0.55, w * 0.64, h * 0.26);
    ctx.strokeStyle = '#c33';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(w * 0.18 + 3, h * 0.55 + 3, w * 0.64 - 6, h * 0.26 - 6);
    ctx.fillStyle = '#233a8c';
    ctx.font = `700 ${h * 0.08}px ${HAND}`;
    ctx.textAlign = 'center';
    ctx.fillText('ROUGH', w / 2, h * 0.65);
    ctx.font = `400 ${h * 0.06}px ${HAND}`;
    ctx.fillText('Std. VIII  Div. B', w / 2, h * 0.75);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 0, 6, h);
    return c;
  }
  for (let side = 0; side < 2; side++) {
    const x0 = side * (w / 2);
    ctx.fillStyle = side ? '#fbf8ef' : '#f6f2e6';
    ctx.fillRect(x0, 0, w / 2, h);
    ctx.strokeStyle = 'rgba(70,120,200,0.35)';
    ctx.lineWidth = 1;
    for (let y = h * 0.12; y < h; y += h / 18) {
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + w / 2, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(210,60,60,0.55)';
    ctx.beginPath(); ctx.moveTo(x0 + w * 0.06, 0); ctx.lineTo(x0 + w * 0.06, h); ctx.stroke();
    ctx.fillStyle = 'rgba(25,45,140,0.75)';
    ctx.font = `400 ${h / 24}px ${HAND}`;
    const lines = side ? ['Q3. Define friction.', 'Ans: Friction is the force', 'that opposes motion…', '', '  F = μ N'] : ['Date: 03/12', 'Physics – Ch. 5', 'Force & Pressure', '', 'Newton’s 3rd law:', 'every action has an', 'equal & opposite reaction'];
    lines.forEach((t, i) => ctx.fillText(t, x0 + w * 0.08, h * 0.12 + (i + 1) * (h / 18) - 3));
  }
  const fold = ctx.createLinearGradient(w / 2 - 14, 0, w / 2 + 14, 0);
  fold.addColorStop(0, 'rgba(0,0,0,0)');
  fold.addColorStop(0.5, 'rgba(0,0,0,0.22)');
  fold.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fold;
  ctx.fillRect(w / 2 - 14, 0, 28, h);
  return c;
}

export function drawEraser(): HTMLCanvasElement {
  const c = canvas(64, 34);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f5efe6';
  ctx.beginPath(); ctx.roundRect(2, 2, 60, 30, 5); ctx.fill();
  ctx.fillStyle = '#c4161c';
  ctx.fillRect(22, 2, 22, 30);
  ctx.fillStyle = '#fff';
  ctx.font = `700 9px ${HAND}`;
  ctx.fillText('NON', 24, 15);
  ctx.fillText('DUST', 23, 25);
  ctx.fillStyle = 'rgba(80,80,80,0.35)';
  ctx.fillRect(4, 26, 16, 4);
  return c;
}

export function drawSharpener(): HTMLCanvasElement {
  const c = canvas(40, 30);
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 2, 0, 28);
  g.addColorStop(0, '#9aa3ad'); g.addColorStop(0.35, '#eef1f4'); g.addColorStop(1, '#6e7680');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(2, 3, 36, 24, 3); ctx.fill();
  ctx.fillStyle = '#2b2f36';
  ctx.beginPath(); ctx.arc(12, 15, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9ced4';
  ctx.fillRect(20, 6, 15, 4);
  return c;
}

export function drawGeometryBox(): HTMLCanvasElement {
  const c = canvas(230, 92);
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 92);
  g.addColorStop(0, '#2f6fd0'); g.addColorStop(1, '#1d4a99');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(3, 3, 224, 86, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(8, 8, 214, 76, 6); ctx.stroke();
  ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(60, 66, 34, Math.PI, 0); ctx.closePath(); ctx.stroke();
  for (let a = 0; a <= 180; a += 20) {
    const rr = (a * Math.PI) / 180;
    ctx.beginPath(); ctx.moveTo(60 - Math.cos(rr) * 34, 66 - Math.sin(rr) * 34); ctx.lineTo(60 - Math.cos(rr) * 27, 66 - Math.sin(rr) * 27); ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.font = `700 22px ${HAND}`;
  ctx.fillText('GEOMETRY', 104, 46);
  ctx.font = `400 13px ${HAND}`;
  ctx.fillText('mathematical instruments', 104, 66);
  return c;
}

export function drawBag(color = '#7a1f2b'): HTMLCanvasElement {
  const c = canvas(300, 230);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(10, 30, 280, 190, 40); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath(); ctx.roundRect(40, 110, 220, 100, 28); ctx.fill();
  ctx.strokeStyle = '#e8c34a'; ctx.lineWidth = 4; ctx.setLineDash([10, 6]);
  ctx.beginPath(); ctx.moveTo(52, 124); ctx.lineTo(248, 124); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.moveTo(90, 40); ctx.bezierCurveTo(90, -10, 210, -10, 210, 40); ctx.stroke();
  const sh = ctx.createRadialGradient(150, 100, 20, 150, 120, 170);
  sh.addColorStop(0, 'rgba(255,255,255,0.12)'); sh.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = sh;
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillRect(0, 0, 300, 230);
  return c;
}

/** Steel water bottle lying on the seat (top-down). */
export function drawBottle(): HTMLCanvasElement {
  const c = canvas(210, 64);
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 4, 0, 60);
  g.addColorStop(0, '#5d636b'); g.addColorStop(0.25, '#f4f6f8'); g.addColorStop(0.45, '#aab1ba'); g.addColorStop(0.75, '#dfe3e8'); g.addColorStop(1, '#4f555c');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(6, 6, 160, 52, 20); ctx.fill();
  ctx.beginPath(); ctx.moveTo(160, 12); ctx.lineTo(178, 20); ctx.lineTo(178, 44); ctx.lineTo(160, 52); ctx.fill();
  ctx.fillStyle = '#2d5bd0';
  ctx.beginPath(); ctx.roundRect(176, 16, 28, 32, 6); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(180, 20, 20, 5);
  return c;
}

export function drawPaperBall(): HTMLCanvasElement {
  const c = canvas(48, 48);
  const ctx = c.getContext('2d')!;
  const r = rng(3);
  ctx.fillStyle = '#efe9d8';
  ctx.beginPath();
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, rad = 16 + r() * 6;
    k ? ctx.lineTo(24 + Math.cos(a) * rad, 24 + Math.sin(a) * rad) : ctx.moveTo(24 + Math.cos(a) * rad, 24 + Math.sin(a) * rad);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1;
  for (let k = 0; k < 7; k++) {
    ctx.beginPath(); ctx.moveTo(24 + (r() - 0.5) * 26, 24 + (r() - 0.5) * 26); ctx.lineTo(24 + (r() - 0.5) * 26, 24 + (r() - 0.5) * 26); ctx.stroke();
  }
  return c;
}

export function drawSoftDot(size: number, color = '255,240,210'): HTMLCanvasElement {
  const c = canvas(size, size);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(${color},1)`);
  g.addColorStop(0.4, `rgba(${color},0.5)`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** Sunlight patch through a barred window (falls across the bench). */
export function drawWindowLight(w: number, h: number): HTMLCanvasElement {
  const c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  ctx.filter = 'blur(6px)';
  const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, Math.max(w, h) * 0.55);
  g.addColorStop(0, 'rgba(255,214,140,0.95)');
  g.addColorStop(0.7, 'rgba(255,200,120,0.5)');
  g.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0,0,0,0.9)';
  const bars = 8;
  for (let i = 1; i < bars; i++) ctx.fillRect((w / bars) * i - 4, 0, 8, h);
  ctx.fillRect(0, h * 0.5 - 7, w, 14);
  return c;
}

/* ───────────────────────── menu classroom (3-D projected) ───────────────────────── */

export const CAM = { vx: 800, vy: 300, f: 900, h: 1.25 };
/** Project a room point (metres; X right, Y up, Z forward) to menu-canvas px. */
export function project(X: number, Y: number, Z: number) {
  return { x: CAM.vx + (X * CAM.f) / Z, y: CAM.vy + ((CAM.h - Y) * CAM.f) / Z, s: CAM.f / Z };
}
const ROOM = { halfW: 3.4, ceil: 3.3, back: 6.6 };

function quad(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], fill: string | CanvasGradient) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
}

/** Window on the right wall, as (z0,z1,y0,y1) in metres. */
const WINDOWS: [number, number, number, number][] = [[2.6, 3.7, 1.0, 2.6], [4.4, 5.5, 1.0, 2.6]];

function drawBenchRow(ctx: CanvasRenderingContext2D, x0: number, x1: number, z: number, r: () => number) {
  const P = project;
  const topY = 0.74, seatY = 0.43;
  const dz = 0.42, sz0 = z - 0.42, sz1 = z - 0.14;
  const dark = '#2c180c';
  // iron frame legs (painted dark green-grey)
  ctx.strokeStyle = '#263029';
  for (const lx of [x0 + 0.08, x1 - 0.08]) {
    const a = P(lx, 0, z + dz * 0.8), b = P(lx, topY, z + dz * 0.8);
    const c2 = P(lx, 0, sz0 + 0.04), d = P(lx, seatY, sz0 + 0.04);
    ctx.lineWidth = Math.max(1, 0.035 * a.s);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(c2.x, c2.y); ctx.lineTo(d.x, d.y); ctx.stroke();
    const e = P(lx, 0.12, z + dz * 0.8), f = P(lx, 0.12, sz0 + 0.04);
    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(f.x, f.y); ctx.stroke();
  }
  // desk: shelf box under the top (dark opening facing us)
  quad(ctx, [P(x0, topY, z), P(x1, topY, z), P(x1, topY - 0.2, z), P(x0, topY - 0.2, z)], '#1a0e06');
  quad(ctx, [P(x0, topY - 0.2, z), P(x1, topY - 0.2, z), P(x1, topY - 0.23, z), P(x0, topY - 0.23, z)], '#4a2c17');
  // desk top
  const tl = P(x0, topY, z + dz), tr = P(x1, topY, z + dz), br = P(x1, topY, z), bl = P(x0, topY, z);
  const g = ctx.createLinearGradient(0, tl.y, 0, bl.y);
  g.addColorStop(0, '#5b361c');
  g.addColorStop(1, '#7a4a27');
  quad(ctx, [tl, tr, br, bl], g);
  ctx.strokeStyle = 'rgba(30,14,4,0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const t = 0.2 + r() * 0.6;
    const a = P(x0, topY, z + dz * t), b = P(x1, topY, z + dz * t);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  quad(ctx, [bl, br, P(x1, topY - 0.035, z), P(x0, topY - 0.035, z)], '#3b2112');
  // seat
  const s1 = P(x0, seatY, sz1), s2 = P(x1, seatY, sz1), s3 = P(x1, seatY, sz0), s4 = P(x0, seatY, sz0);
  const sg = ctx.createLinearGradient(0, s1.y, 0, s4.y);
  sg.addColorStop(0, '#5f3a1f');
  sg.addColorStop(1, '#6e4425');
  quad(ctx, [s1, s2, s3, s4], sg);
  quad(ctx, [s4, s3, P(x1, seatY - 0.04, sz0), P(x0, seatY - 0.04, sz0)], dark);
  // the odd school bag left on the seat
  if (r() < 0.45) {
    const bx = x0 + 0.2 + r() * (x1 - x0 - 0.6);
    const cols = ['#7a1f2b', '#1f3f7a', '#2f5a2a', '#5a2f6b', '#a05a12'];
    const a = P(bx, seatY + 0.32, sz0 + 0.16), b = P(bx + 0.34, seatY, sz0 + 0.16);
    ctx.fillStyle = cols[Math.floor(r() * cols.length)];
    ctx.beginPath(); ctx.roundRect(a.x, a.y, b.x - a.x, b.y - a.y, (b.x - a.x) * 0.25); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(a.x, a.y + (b.y - a.y) * 0.45, b.x - a.x, (b.y - a.y) * 0.08);
  }
}

/** Static parts of the main-menu classroom (1600 x 900). */
export function drawClassroom(): HTMLCanvasElement {
  const Wc = 1600, Hc = 900;
  const c = canvas(Wc, Hc);
  const ctx = c.getContext('2d')!;
  const r = rng(42);
  const P = project;
  const { halfW: X, ceil: Y, back: Z } = ROOM;
  const near = 0.6;

  // ceiling
  quad(ctx, [P(-X, Y, near), P(X, Y, near), P(X, Y, Z), P(-X, Y, Z)], '#d8d1bf');
  // back wall: whitewash above, oil-paint dado below
  const bwTop = P(-X, Y, Z), bwBot = P(X, 0, Z);
  const wall = ctx.createLinearGradient(0, bwTop.y, 0, bwBot.y);
  wall.addColorStop(0, '#d9d2bf');
  wall.addColorStop(1, '#e6dfcc');
  ctx.fillStyle = wall;
  ctx.fillRect(bwTop.x, bwTop.y, bwBot.x - bwTop.x, bwBot.y - bwTop.y);
  const dado = P(-X, 1.1, Z);
  ctx.fillStyle = '#6f8f86';
  ctx.fillRect(bwTop.x, dado.y, bwBot.x - bwTop.x, bwBot.y - dado.y);
  ctx.fillStyle = '#4f6d64';
  ctx.fillRect(bwTop.x, dado.y - 2, bwBot.x - bwTop.x, 4);
  // left wall
  const lw = ctx.createLinearGradient(0, 0, bwTop.x, 0);
  lw.addColorStop(0, '#bdb59f');
  lw.addColorStop(1, '#d3cbb6');
  quad(ctx, [P(-X, Y, near), P(-X, Y, Z), P(-X, 1.1, Z), P(-X, 1.1, near)], lw);
  quad(ctx, [P(-X, 1.1, near), P(-X, 1.1, Z), P(-X, 0, Z), P(-X, 0, near)], '#5e7c73');
  // right wall (sunlit side)
  quad(ctx, [P(X, Y, Z), P(X, Y, near), P(X, 1.1, near), P(X, 1.1, Z)], '#e2d9c0');
  quad(ctx, [P(X, 1.1, Z), P(X, 1.1, near), P(X, 0, near), P(X, 0, Z)], '#6c8b81');
  // age: damp patches and grime on the whitewash
  for (let i = 0; i < 10; i++) {
    const sx = r() * Wc, sy = r() * 420;
    const g = ctx.createRadialGradient(sx, sy, 5, sx, sy, 60 + r() * 120);
    g.addColorStop(0, `rgba(120,100,60,${0.08 + r() * 0.1})`);
    g.addColorStop(1, 'rgba(120,100,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, Wc, 520);
  }

  // floor: kota stone slabs in perspective
  const fl = ctx.createLinearGradient(0, bwBot.y, 0, Hc);
  fl.addColorStop(0, '#77746a');
  fl.addColorStop(1, '#5a574e');
  quad(ctx, [P(-X, 0, Z), P(X, 0, Z), P(X, 0, near), P(-X, 0, near)], fl);
  ctx.strokeStyle = 'rgba(30,28,24,0.35)';
  ctx.lineWidth = 1;
  for (let xx = -X; xx <= X; xx += 0.6) {
    const a = P(xx, 0, Z), b = P(xx, 0, near);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (let zz = 1; zz <= Z; zz += 0.6) {
    const a = P(-X, 0, zz), b = P(X, 0, zz);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  // chalkboard on the back wall with wooden frame and ledge
  const b0 = P(-2.0, 2.35, Z), b1 = P(2.0, 0.95, Z);
  const fr = 0.07 * b0.s;
  ctx.fillStyle = '#4b3018';
  ctx.fillRect(b0.x - fr, b0.y - fr, b1.x - b0.x + fr * 2, b1.y - b0.y + fr * 2);
  const board = ctx.createLinearGradient(b0.x, b0.y, b1.x, b1.y);
  board.addColorStop(0, '#22362f');
  board.addColorStop(1, '#1a2b25');
  ctx.fillStyle = board;
  ctx.fillRect(b0.x, b0.y, b1.x - b0.x, b1.y - b0.y);
  for (let i = 0; i < 30; i++) {
    const sx = b0.x + r() * (b1.x - b0.x), sy = b0.y + r() * (b1.y - b0.y);
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, 20 + r() * 60);
    g.addColorStop(0, 'rgba(230,240,230,0.07)');
    g.addColorStop(1, 'rgba(230,240,230,0)');
    ctx.fillStyle = g;
    ctx.fillRect(b0.x, b0.y, b1.x - b0.x, b1.y - b0.y);
  }
  ctx.save();
  ctx.beginPath(); ctx.rect(b0.x, b0.y, b1.x - b0.x, b1.y - b0.y); ctx.clip();
  // the classic Indian board layout: date/day/strength box top-right (drawn live by the menu),
  // "Thought for the day" top-left, today's chapter in the middle
  ctx.fillStyle = 'rgba(240,245,240,0.8)';
  ctx.font = `700 17px ${HAND}`;
  ctx.textAlign = 'left';
  ctx.fillText('Thought for the day:', b0.x + 120, b0.y + 28);
  ctx.font = `400 16px ${HAND}`;
  ctx.fillText('"Practice makes a man perfect."', b0.x + 120, b0.y + 50);
  ctx.strokeStyle = 'rgba(240,245,240,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(b0.x + 120, b0.y + 33); ctx.lineTo(b0.x + 276, b0.y + 33); ctx.stroke();
  ctx.font = `700 20px ${HAND}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(240,245,240,0.75)';
  ctx.fillText('Ch-5  Force and Pressure', (b0.x + b1.x) / 2 - 20, b0.y + 104);
  ctx.beginPath(); ctx.moveTo((b0.x + b1.x) / 2 - 130, b0.y + 110); ctx.lineTo((b0.x + b1.x) / 2 + 90, b0.y + 110); ctx.stroke();
  // box frame for the live date
  ctx.strokeRect(b1.x - 170, b0.y + 8, 160, 82);
  ctx.fillStyle = 'rgba(255,230,140,0.55)';
  ctx.font = `400 15px ${HAND}`;
  ctx.textAlign = 'left';
  ctx.fillText('Silence please!', b0.x + 150, b1.y - 14);
  ctx.restore();
  ctx.fillStyle = '#3b2412';
  ctx.fillRect(b0.x - fr, b1.y + fr, b1.x - b0.x + fr * 2, fr * 0.8);
  ctx.fillStyle = '#f2f0ea';
  ctx.fillRect(b0.x + (b1.x - b0.x) * 0.7, b1.y + fr - 4, 14, 4);
  ctx.fillStyle = '#6b4a2c';
  ctx.fillRect(b0.x + (b1.x - b0.x) * 0.78, b1.y + fr - 7, 34, 8);
  // wall clock above the board
  const ck = P(0, 2.85, Z);
  ctx.fillStyle = '#7a5a34';
  ctx.beginPath(); ctx.arc(ck.x, ck.y, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4efe2';
  ctx.beginPath(); ctx.arc(ck.x, ck.y, 18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#333';
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    ctx.fillRect(ck.x + Math.cos(a) * 15 - 1, ck.y + Math.sin(a) * 15 - 1, 2, 2);
  }
  // charts pinned on the wall
  const chart = (x0: number, x1: number, y0: number, y1: number, col: string, title: string) => {
    const a = P(x0, y1, Z), b = P(x1, y0, Z);
    ctx.fillStyle = '#f3ecd6';
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.fillStyle = col;
    ctx.fillRect(a.x, a.y, b.x - a.x, (b.y - a.y) * 0.18);
    ctx.fillStyle = '#fff';
    ctx.font = `700 9px ${HAND}`;
    ctx.fillText(title, a.x + 4, a.y + (b.y - a.y) * 0.14);
    ctx.strokeStyle = 'rgba(60,60,60,0.45)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.arc(a.x + (b.x - a.x) * (0.25 + (k % 2) * 0.5), a.y + (b.y - a.y) * (0.42 + Math.floor(k / 2) * 0.32), (b.x - a.x) * 0.13, 0, Math.PI * 2);
      ctx.stroke();
    }
  };
  chart(-3.2, -2.4, 1.5, 2.4, '#c4382c', 'PARTS OF A PLANT');
  chart(2.4, 3.2, 1.5, 2.4, '#2c6ac4', 'SOLAR SYSTEM');

  // left wall: tube light and a notice board
  const t0 = P(-X, 2.75, 3.2), t1 = P(-X, 2.75, 4.6);
  ctx.strokeStyle = '#fbfbf2';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(t0.x, t0.y); ctx.lineTo(t1.x, t1.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,240,0.25)';
  ctx.lineWidth = 16;
  ctx.beginPath(); ctx.moveTo(t0.x, t0.y); ctx.lineTo(t1.x, t1.y); ctx.stroke();
  quad(ctx, [P(-X, 2.2, 2.2), P(-X, 2.2, 3.4), P(-X, 1.4, 3.4), P(-X, 1.4, 2.2)], '#8a6a46');
  quad(ctx, [P(-X, 2.15, 2.3), P(-X, 2.15, 3.3), P(-X, 1.45, 3.3), P(-X, 1.45, 2.3)], '#c9b28a');

  // right-wall windows: green-painted frames, iron bars, neem tree outside
  for (const [z0, z1, y0, y1] of WINDOWS) {
    const outer = [P(X, y1 + 0.08, z0 - 0.08), P(X, y1 + 0.08, z1 + 0.08), P(X, y0 - 0.08, z1 + 0.08), P(X, y0 - 0.08, z0 - 0.08)];
    quad(ctx, outer, '#2f5a46');
    const inner = [P(X, y1, z0), P(X, y1, z1), P(X, y0, z1), P(X, y0, z0)];
    const minX = Math.min(...inner.map((p) => p.x)), maxX = Math.max(...inner.map((p) => p.x));
    const minY = Math.min(...inner.map((p) => p.y)), maxY = Math.max(...inner.map((p) => p.y));
    const sky = ctx.createLinearGradient(0, minY, 0, maxY);
    sky.addColorStop(0, '#fff2cc');
    sky.addColorStop(0.6, '#ffd98f');
    sky.addColorStop(1, '#e6bb70');
    quad(ctx, inner, sky);
    ctx.save();
    ctx.beginPath();
    inner.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.clip();
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${50 + r() * 40},${95 + r() * 50},${40 + r() * 20},${0.35 + r() * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(minX + r() * (maxX - minX), minY + r() * (maxY - minY) * 0.8, 10 + r() * 24, 8 + r() * 16, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // vertical iron bars
    ctx.strokeStyle = '#1e2a25';
    for (let k = 1; k < 7; k++) {
      const zz = z0 + ((z1 - z0) * k) / 7;
      const a = P(X, y1, zz), b = P(X, y0, zz);
      ctx.lineWidth = Math.max(1.5, 0.025 * a.s);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    quad(ctx, [P(X, (y0 + y1) / 2 + 0.03, z0), P(X, (y0 + y1) / 2 + 0.03, z1), P(X, (y0 + y1) / 2 - 0.03, z1), P(X, (y0 + y1) / 2 - 0.03, z0)], '#2f5a46');
  }

  // door on the back wall (right)
  const d0 = P(2.5, 2.2, Z), d1 = P(3.2, 0, Z);
  ctx.fillStyle = '#3d5a4a';
  ctx.fillRect(d0.x, d0.y, d1.x - d0.x, d1.y - d0.y);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(d0.x + 4, d0.y + 4, (d1.x - d0.x) / 2 - 6, d1.y - d0.y - 8);

  // teacher's table near the board
  {
    const x0 = -0.9, x1 = 0.9, z0 = 5.6, z1 = 6.1, y = 0.78;
    ctx.strokeStyle = '#2a1a0e';
    ctx.lineWidth = 3;
    for (const [lx, lz] of [[x0 + 0.05, z0 + 0.05], [x1 - 0.05, z0 + 0.05]] as const) {
      const a = P(lx, 0, lz), b = P(lx, y, lz);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    quad(ctx, [P(x0, y, z1), P(x1, y, z1), P(x1, y, z0), P(x0, y, z0)], '#6a4122');
    quad(ctx, [P(x0, y, z0), P(x1, y, z0), P(x1, y - 0.05, z0), P(x0, y - 0.05, z0)], '#3b2112');
    const att = P(0.4, y + 0.02, 5.8);
    ctx.fillStyle = '#b33';
    ctx.fillRect(att.x - 12, att.y - 6, 24, 7);
  }

  // rows of benches, far to near, both sides of the centre aisle
  for (const z of [5.0, 4.0, 3.0, 2.0]) {
    drawBenchRow(ctx, -3.1, -0.55, z, r);
    drawBenchRow(ctx, 0.55, 3.1, z, r);
  }

  // our bench in the foreground (real wood texture in perspective)
  const deskTex = canvas(1400, 600);
  drawWood(deskTex.getContext('2d')!, 1400, 600, 1234, 0.95, 300);
  const dg = deskTex.getContext('2d')!;
  carve(dg, 'BENCH WARS', 260, 420, 46, -0.04);
  carve(dg, 'HIMANSHU WAS HERE', 700, 520, 34, 0.03);
  carve(dg, '8-B', 1150, 180, 52, 0.08);
  dg.fillStyle = 'rgba(18,7,2,0.7)';
  dg.beginPath(); dg.roundRect(120, 40, 900, 16, 8); dg.fill();
  const zN = 0.78, zF = 1.32, yT = 0.74;
  const tl = P(-2.2, yT, zF);
  const rows = Hc - Math.round(tl.y);
  for (let i = 0; i < rows; i++) {
    const sy = tl.y + i;
    // invert projection: Z for this screen row
    const zz = ((CAM.h - yT) * CAM.f) / (sy - CAM.vy);
    if (zz < zN - 0.4) break;
    const t = Math.max(0, Math.min(1, (zF - zz) / (zF - zN)));
    const srcY = Math.min(deskTex.height - 1, Math.floor(t * deskTex.height));
    const l = P(-2.2, yT, zz).x, rr = P(2.2, yT, zz).x;
    ctx.drawImage(deskTex, 0, srcY, deskTex.width, 1, l, sy, rr - l, 1.5);
  }
  // back edge of our desk
  ctx.fillStyle = 'rgba(20,8,2,0.6)';
  ctx.fillRect(0, tl.y - 2, Wc, 4);
  ctx.fillStyle = 'rgba(255,215,160,0.25)';
  ctx.fillRect(0, tl.y + 2, Wc, 2);
  // gentle shading towards the viewer
  const fg = ctx.createLinearGradient(0, tl.y, 0, Hc);
  fg.addColorStop(0, 'rgba(0,0,0,0)');
  fg.addColorStop(1, 'rgba(20,8,2,0.4)');
  ctx.fillStyle = fg;
  ctx.fillRect(0, tl.y, Wc, Hc - tl.y);

  // a ruler and a pencil on our desk, foreshortened onto the desk plane
  const flat = (img: HTMLCanvasElement, X0: number, Z0: number, sizeM: number, rot: number) => {
    const p = P(X0, yT, Z0);
    const k = (CAM.h - yT) / Z0;
    const wpx = sizeM * p.s, hpx = (wpx * img.height) / img.width;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, k * 1.15);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(-wpx / 2 + 5, -hpx / 2 + 7, wpx, hpx);
    ctx.drawImage(img, -wpx / 2, -hpx / 2, wpx, hpx);
    ctx.restore();
  };
  flat(drawRuler(), 1.05, 1.15, 0.3, 0.18);

  return c;
}

/** Sunbeams from the right-wall windows, for the menu (additive layer). */
export function drawMenuBeams(): HTMLCanvasElement {
  const c = canvas(1600, 900);
  const ctx = c.getContext('2d')!;
  ctx.filter = 'blur(12px)';
  const sun = { x: -1.1, y: -0.75, z: -0.25 }; // light travels left, down, slightly towards us
  for (const [z0, z1, y0, y1] of WINDOWS) {
    const corners = [[y1, z0], [y1, z1], [y0, z1], [y0, z0]].map(([y, z]) => ({ X: ROOM.halfW, Y: y, Z: z }));
    const onFloor = corners.map((p) => {
      const t = p.Y / -sun.y;
      return { X: p.X + sun.x * t, Y: 0, Z: p.Z + sun.z * t };
    });
    const a = corners.map((p) => project(p.X, p.Y, p.Z));
    const b = onFloor.map((p) => project(p.X, p.Y, p.Z));
    const g = ctx.createLinearGradient(a[0].x, a[0].y, b[2].x, b[2].y);
    g.addColorStop(0, 'rgba(255,226,160,0.5)');
    g.addColorStop(0.7, 'rgba(255,214,140,0.16)');
    g.addColorStop(1, 'rgba(255,214,140,0.05)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(a[0].x, a[0].y);
    ctx.lineTo(a[1].x, a[1].y);
    ctx.lineTo(b[1].x, b[1].y);
    ctx.lineTo(b[2].x, b[2].y);
    ctx.lineTo(b[3].x, b[3].y);
    ctx.lineTo(a[3].x, a[3].y);
    ctx.closePath();
    ctx.fill();
    // bright patch on the floor
    ctx.fillStyle = 'rgba(255,220,150,0.35)';
    ctx.beginPath();
    b.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
  }
  return c;
}

/** Ceiling fan positions on the menu (room metres). */
export const MENU_FANS = [
  { X: -1.5, Z: 5.4, Y: 2.85, R: 0.62 },
  { X: 1.5, Z: 5.4, Y: 2.85, R: 0.62 },
];

/** Where the menu clock is (hands are animated). */
export const MENU_CLOCK = () => project(0, 2.85, ROOM.back);

/** Centres of the sunlit patches on the menu floor (for dappled leaf light). */
export function menuSunPatches() {
  const sun = { x: -1.1, y: -0.75, z: -0.25 };
  return WINDOWS.map(([z0, z1, y0, y1]) => {
    const pts = [[y1, z0], [y1, z1], [y0, z1], [y0, z0]].map(([y, z]) => {
      const t = y / -sun.y;
      return project(ROOM.halfW + sun.x * t, 0, z + sun.z * t);
    });
    const cx = pts.reduce((a, p) => a + p.x, 0) / 4, cy = pts.reduce((a, p) => a + p.y, 0) / 4;
    const w = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
    const h = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
    return { x: cx, y: cy, w, h };
  });
}

/** Folded paper aeroplane, top view, pointing right. */
export function drawPlane(): HTMLCanvasElement {
  const c = canvas(90, 60);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f7f4ea';
  ctx.beginPath(); ctx.moveTo(86, 30); ctx.lineTo(6, 4); ctx.lineTo(22, 30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e2ddcf';
  ctx.beginPath(); ctx.moveTo(86, 30); ctx.lineTo(6, 56); ctx.lineTo(22, 30); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,80,160,0.5)'; ctx.lineWidth = 1;
  for (let y = 12; y < 50; y += 6) { ctx.beginPath(); ctx.moveTo(16, y); ctx.lineTo(60, 30 + (y - 30) * 0.4); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.moveTo(22, 30); ctx.lineTo(86, 30); ctx.stroke();
  return c;
}

/** Board corners on the menu canvas (for the live date text). */
export function menuBoard() {
  const a = project(-2.0, 2.35, ROOM.back), b = project(2.0, 0.95, ROOM.back);
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
}

/** Current date/time in India, whatever the device's time zone. */
export function istNow() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'long',
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return {
    date: `${get('day')}-${get('month')}-${get('year')}`,
    day: get('weekday'),
    h: Number(get('hour')) % 24, m: Number(get('minute')), s: Number(get('second')),
  };
}

/* ───────────────────────── new bench props ───────────────────────── */


/** 30 cm transparent plastic scale with markings. */
export function drawRuler(): HTMLCanvasElement {
  const L = 480, H = 46;
  const c = canvas(L + 4, H + 4);
  const ctx = c.getContext('2d')!;
  ctx.translate(2, 2);
  ctx.fillStyle = 'rgba(225,240,255,0.55)';
  ctx.beginPath(); ctx.roundRect(0, 0, L, H, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(2, 2, L - 4, 6);
  ctx.fillStyle = '#1b2b5a';
  ctx.font = `700 10px Arial, sans-serif`;
  ctx.textAlign = 'center';
  const px = (L - 20) / 300;
  for (let mm = 0; mm <= 300; mm++) {
    const x = 10 + mm * px;
    const h = mm % 10 === 0 ? 14 : mm % 5 === 0 ? 10 : 6;
    ctx.fillRect(x - 0.4, 0, 0.8, h);
    if (mm % 10 === 0) ctx.fillText(String(mm / 10), x, 26);
  }
  ctx.font = `700 9px Arial, sans-serif`;
  ctx.fillText('30 cm  ·  STUDENT SCALE', L / 2, 40);
  return c;
}



/** Taped tennis ball for gully cricket in the break. */
export function drawTapeBall(): HTMLCanvasElement {
  const c = canvas(64, 64);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(24, 22, 3, 32, 32, 30);
  g.addColorStop(0, '#fff3c4'); g.addColorStop(0.5, '#e9e2b8'); g.addColorStop(1, '#a89f78');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(32, 32, 28, 0, Math.PI * 2); ctx.fill();
  // insulation tape wrapped round it
  ctx.save();
  ctx.beginPath(); ctx.arc(32, 32, 28, 0, Math.PI * 2); ctx.clip();
  ctx.strokeStyle = '#1e3fa8'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.ellipse(32, 32, 30, 12, 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(32, 30, 30, 12, 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  return c;
}

/** A few broken pieces of white chalk. */
export function drawChalk(): HTMLCanvasElement {
  const c = canvas(90, 40);
  const ctx = c.getContext('2d')!;
  const piece = (x: number, y: number, l: number, a: number) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    const g = ctx.createLinearGradient(0, -5, 0, 5);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#cfcfc8');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(-l / 2, -5, l, 10, 4); ctx.fill();
    ctx.restore();
  };
  piece(30, 16, 40, 0.2);
  piece(64, 26, 22, -0.5);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  for (let k = 0; k < 14; k++) ctx.fillRect(10 + Math.random() * 70, 6 + Math.random() * 30, 1.5, 1.5);
  return c;
}
