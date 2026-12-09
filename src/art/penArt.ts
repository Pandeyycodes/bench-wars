import type { PenPart, PenSpec } from '../data/pens';

/**
 * Procedural pen illustrations, modelled part-by-part on product photos.
 * Top-down view of a pen lying on its side: back end on the left, tip/cap on
 * the right. Each part is a (possibly tapered) cylinder with its own material.
 * The canvas is padded so the pen's centre is the canvas centre.
 */

export const PEN_PAD = 4;

export function penCanvasSize(p: PenSpec, scale: number) {
  return {
    w: Math.ceil((p.length + PEN_PAD * 2) * scale),
    h: Math.ceil((p.width * 1.6 + PEN_PAD * 2) * scale),
  };
}

function hexToRgb(hex: string): [number, number, number] {
  if (hex.startsWith('rgb')) {
    const m = hex.match(/[\d.]+/g)!.map(Number);
    return [m[0], m[1], m[2]];
  }
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgb = (c: [number, number, number], k = 1, a = 1) =>
  `rgba(${Math.min(255, Math.round(c[0] * k))},${Math.min(255, Math.round(c[1] * k))},${Math.min(255, Math.round(c[2] * k))},${a})`;
const mix = (c: [number, number, number], t: [number, number, number], f: number): [number, number, number] => [
  c[0] + (t[0] - c[0]) * f, c[1] + (t[1] - c[1]) * f, c[2] + (t[2] - c[2]) * f,
];

/** Path of a tapered cylinder segment with optional rounded ends. */
function segPath(ctx: CanvasRenderingContext2D, x0: number, x1: number, r0: number, r1: number, round?: PenPart['round']) {
  const rb = round === 'back' || round === 'both';
  const rf = round === 'front' || round === 'both';
  ctx.beginPath();
  if (rb) {
    const k = Math.min(r0 * 0.9, (x1 - x0) * 0.6);
    ctx.moveTo(x0 + k, -r0);
  } else ctx.moveTo(x0, -r0);
  if (rf) {
    const k = Math.min(r1 * 1.1, (x1 - x0) * 0.5);
    ctx.lineTo(x1 - k, -r1);
    ctx.bezierCurveTo(x1 - k * 0.2, -r1, x1, -r1 * 0.55, x1, 0);
    ctx.bezierCurveTo(x1, r1 * 0.55, x1 - k * 0.2, r1, x1 - k, r1);
  } else {
    ctx.lineTo(x1, -r1);
    ctx.lineTo(x1, r1);
  }
  if (rb) {
    const k = Math.min(r0 * 0.9, (x1 - x0) * 0.6);
    ctx.lineTo(x0 + k, r0);
    ctx.bezierCurveTo(x0 + k * 0.2, r0, x0, r0 * 0.55, x0, 0);
    ctx.bezierCurveTo(x0, -r0 * 0.55, x0 + k * 0.2, -r0, x0 + k, -r0);
  } else ctx.lineTo(x0, r0);
  ctx.closePath();
}

/** Cylinder lighting across the pen's diameter for each material. */
function bodyGradient(ctx: CanvasRenderingContext2D, R: number, base: [number, number, number], mat: PenPart['mat']) {
  const g = ctx.createLinearGradient(0, -R, 0, R);
  const W: [number, number, number] = [255, 255, 255];
  const K: [number, number, number] = [0, 0, 0];
  switch (mat) {
    case 'metal':
    case 'brushed':
      g.addColorStop(0, rgb(mix(base, K, 0.55)));
      g.addColorStop(0.12, rgb(mix(base, K, 0.15)));
      g.addColorStop(0.27, rgb(mix(base, W, 0.92)));
      g.addColorStop(0.36, rgb(mix(base, W, 0.35)));
      g.addColorStop(0.55, rgb(mix(base, K, 0.25)));
      g.addColorStop(0.72, rgb(mix(base, W, 0.45)));
      g.addColorStop(0.88, rgb(mix(base, K, 0.35)));
      g.addColorStop(1, rgb(mix(base, K, 0.6)));
      break;
    case 'matte':
      g.addColorStop(0, rgb(mix(base, K, 0.45)));
      g.addColorStop(0.25, rgb(mix(base, W, 0.16)));
      g.addColorStop(0.4, rgb(mix(base, W, 0.1)));
      g.addColorStop(0.75, rgb(base));
      g.addColorStop(1, rgb(mix(base, K, 0.5)));
      break;
    case 'rubber':
      g.addColorStop(0, rgb(mix(base, K, 0.55)));
      g.addColorStop(0.3, rgb(mix(base, W, 0.18)));
      g.addColorStop(0.6, rgb(base));
      g.addColorStop(1, rgb(mix(base, K, 0.55)));
      break;
    case 'gel':
      g.addColorStop(0, rgb(mix(base, K, 0.3), 1, 0.85));
      g.addColorStop(0.28, rgb(mix(base, W, 0.65), 1, 0.85));
      g.addColorStop(0.5, rgb(base, 1, 0.7));
      g.addColorStop(1, rgb(mix(base, K, 0.4), 1, 0.9));
      break;
    case 'clear':
      g.addColorStop(0, rgb(mix(base, K, 0.4), 1, 0.85));
      g.addColorStop(0.1, rgb(base, 1, 0.25));
      g.addColorStop(0.24, rgb(W, 1, 0.75));
      g.addColorStop(0.34, rgb(base, 1, 0.15));
      g.addColorStop(0.8, rgb(base, 1, 0.2));
      g.addColorStop(0.92, rgb(W, 1, 0.35));
      g.addColorStop(1, rgb(mix(base, K, 0.45), 1, 0.85));
      break;
    default: // glossy plastic
      g.addColorStop(0, rgb(mix(base, K, 0.5)));
      g.addColorStop(0.14, rgb(mix(base, K, 0.08)));
      g.addColorStop(0.26, rgb(mix(base, W, 0.7)));
      g.addColorStop(0.33, rgb(mix(base, W, 0.18)));
      g.addColorStop(0.62, rgb(base));
      g.addColorStop(0.86, rgb(mix(base, K, 0.22)));
      g.addColorStop(1, rgb(mix(base, K, 0.55)));
  }
  return g;
}

function drawPattern(ctx: CanvasRenderingContext2D, part: PenPart, x0: number, x1: number, r: number) {
  const pt = part.pattern!;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = pt.color;
  ctx.strokeStyle = pt.color;
  if (pt.kind === 'stripes') {
    // Nataraj-style lengthwise bands
    for (const yy of [-0.62, -0.08, 0.46]) ctx.fillRect(x0, yy * r, x1 - x0, r * 0.2);
  } else if (pt.kind === 'facets') {
    ctx.lineWidth = Math.max(0.5, r * 0.07);
    for (const yy of [-0.5, 0, 0.5]) {
      ctx.beginPath(); ctx.moveTo(x0, yy * r); ctx.lineTo(x1, yy * r); ctx.stroke();
    }
  } else if (pt.kind === 'lines') {
    ctx.lineWidth = Math.max(0.4, r * 0.06);
    for (const yy of [-0.35, 0.55]) {
      ctx.beginPath(); ctx.moveTo(x0 + r, yy * r); ctx.lineTo(x1 - r, yy * r); ctx.stroke();
    }
  } else if (pt.kind === 'triangles') {
    // Trimax-style geometric triangles clustered at both ends of the barrel
    const cols = [pt.color, '#ffffff', '#e2552a', '#7cc4ff', '#1b5fc4'];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const span = (x1 - x0) * 0.2;
    for (const [a, b] of [[x0, x0 + span], [x1 - span, x1]] as const) {
      for (let k = 0; k < 16; k++) {
        const cx = a + rnd() * (b - a), cy = (rnd() - 0.5) * r * 1.8;
        const sz = r * (0.35 + rnd() * 0.45);
        const ang = rnd() * Math.PI * 2;
        ctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
        ctx.beginPath();
        for (let v = 0; v < 3; v++) {
          const aa = ang + (v * Math.PI * 2) / 3;
          v ? ctx.lineTo(cx + Math.cos(aa) * sz, cy + Math.sin(aa) * sz) : ctx.moveTo(cx + Math.cos(aa) * sz, cy + Math.sin(aa) * sz);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (pt.kind === 'wave' || pt.kind === 'swirl') {
    ctx.lineWidth = Math.max(0.6, r * (pt.kind === 'swirl' ? 0.16 : 0.1));
    const n = pt.kind === 'swirl' ? 3 : 2;
    for (let k = 0; k < n; k++) {
      ctx.beginPath();
      for (let x = x0; x <= x1; x += 1.5) {
        const y = Math.sin((x - x0) / (r * (pt.kind === 'swirl' ? 2.2 : 3.4)) + k * 2.1) * r * 0.55;
        x === x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawPen(p: PenSpec, scale: number): HTMLCanvasElement {
  const { w: cw, h: ch } = penCanvasSize(p, scale);
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.translate(PEN_PAD, (p.width * 1.6 + PEN_PAD * 2) / 2);

  const L = p.length;
  const D = p.width;
  let x = 0;
  const segs = p.parts.map((part) => {
    const x0 = x;
    const x1 = x + part.len * L;
    x = x1;
    return { part, x0, x1, r0: (part.w0 * D) / 2, r1: ((part.w1 ?? part.w0) * D) / 2 };
  });

  // 1. refills / ink visible inside clear parts (drawn first, the shell goes over)
  for (const s of segs) {
    if (s.part.mat !== 'clear') continue;
    const r = Math.min(s.r0, s.r1);
    if (s.part.refill) {
      ctx.fillStyle = 'rgba(250,250,250,0.9)';
      ctx.fillRect(s.x0, -r * 0.34, s.x1 - s.x0, r * 0.68);
      ctx.fillStyle = s.part.ink ?? '#1f3fae';
      ctx.fillRect(s.x0 + r * 0.3, -r * 0.22, (s.x1 - s.x0) * 0.82, r * 0.44);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(s.x0 + r * 0.3, -r * 0.2, (s.x1 - s.x0) * 0.82, r * 0.1);
    } else if (s.part.feed) {
      // ribbed ink feed (fluid-ink pens like Trimax)
      const len = s.x1 - s.x0;
      ctx.fillStyle = s.part.feed;
      ctx.beginPath();
      ctx.moveTo(s.x0, -r * 0.62);
      ctx.lineTo(s.x1, -r * 0.42);
      ctx.lineTo(s.x1, r * 0.42);
      ctx.lineTo(s.x0, r * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(10,40,110,0.45)';
      for (let xx = s.x0 + len * 0.08; xx < s.x1 - 1; xx += Math.max(1.1, len / 16)) ctx.fillRect(xx, -r * 0.55, Math.max(0.4, len / 60), r * 1.1);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(s.x0, -r * 0.42, len, r * 0.12);
    } else if (s.part.ink) {
      // ink-window (liquid / gel ink tank)
      ctx.fillStyle = s.part.ink;
      ctx.fillRect(s.x0, -r * 0.72, s.x1 - s.x0, r * 1.44);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(s.x0, -r * 0.5, s.x1 - s.x0, r * 0.2);
    }
  }

  // 2. each part's shell
  for (const s of segs) {
    const base = hexToRgb(s.part.color);
    const R = Math.max(s.r0, s.r1);
    ctx.save();
    segPath(ctx, s.x0 - 0.15, s.x1 + 0.15, s.r0, s.r1, s.part.round);
    ctx.clip();
    ctx.fillStyle = bodyGradient(ctx, R, base, s.part.mat);
    ctx.fillRect(s.x0 - 1, -R - 1, s.x1 - s.x0 + 2, R * 2 + 2);
    // brushed metal hairlines
    if (s.part.mat === 'brushed') {
      for (let i = 0; i < 18; i++) {
        const yy = -R + (i / 18) * R * 2;
        ctx.strokeStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},0.08)`;
        ctx.lineWidth = 0.35;
        ctx.beginPath(); ctx.moveTo(s.x0, yy); ctx.lineTo(s.x1, yy); ctx.stroke();
      }
    }
    // grip ribs: vertical rings with highlight
    if (s.part.ribs) {
      const step = s.part.ribs;
      for (let xx = s.x0 + step * 0.6; xx < s.x1 - step * 0.3; xx += step) {
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.fillRect(xx, -R, step * 0.32, R * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(xx + step * 0.32, -R, step * 0.14, R * 2);
      }
    }
    if (s.part.pattern) drawPattern(ctx, s.part, s.x0, s.x1, Math.min(s.r0, s.r1));
    // seam shadow where this part meets the next
    const sg = ctx.createLinearGradient(s.x1 - 1.6, 0, s.x1, 0);
    sg.addColorStop(0, 'rgba(0,0,0,0)');
    sg.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = sg;
    ctx.fillRect(s.x1 - 1.6, -R, 1.6, R * 2);
    // printed text (one or several labels along the part)
    const prints = s.part.prints ?? (s.part.print ? [s.part.print] : []);
    for (const pr of prints) {
      const r = Math.min(s.r0, s.r1);
      let fs = D * (pr.size ?? 0.5);
      const family = pr.font === 'script' ? '"Kalam", cursive' : '"Baloo 2", Arial, sans-serif';
      const font = (f: number) => `${pr.italic ? 'italic ' : ''}${pr.weight ?? 700} ${f}px ${family}`;
      ctx.font = font(fs);
      const clear = s.part.mat === 'clear';
      if (clear) fs *= 0.78;
      ctx.font = font(fs);
      const avail = ((s.x1 - s.x0) - r * 2) / (prints.length > 1 ? prints.length * 1.15 : 1);
      const tw = ctx.measureText(pr.text).width;
      if (tw > avail) {
        fs *= avail / tw;
        ctx.font = font(fs);
      }
      const cx = s.x0 + (s.x1 - s.x0) * (pr.at ?? 0.5);
      ctx.fillStyle = pr.color;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      // print wraps around the cylinder: slightly squashed and faded towards the edges
      ctx.save();
      // on a clear barrel the print sits above the refill so it stays readable
      ctx.translate(cx, clear ? -r * 0.42 : r * 0.08);
      ctx.scale(1, 0.92);
      ctx.globalAlpha = 0.94;
      ctx.fillText(pr.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
    // crisp rim
    ctx.strokeStyle = rgb(mix(base, [0, 0, 0], 0.65), 1, s.part.mat === 'clear' ? 0.55 : 0.4);
    ctx.lineWidth = 0.45;
    segPath(ctx, s.x0, s.x1, s.r0, s.r1, s.part.round);
    ctx.stroke();
  }

  // 2b. whole-pen lighting pass: soft key-light from top-left, contact shade on the desk side
  {
    const lit = ctx.createLinearGradient(0, 0, L, 0);
    lit.addColorStop(0, 'rgba(255,245,225,0.10)');
    lit.addColorStop(0.5, 'rgba(255,245,225,0)');
    lit.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = lit;
    ctx.fillRect(-2, -D, L + 4, D * 2);
    const ao = ctx.createLinearGradient(0, D * 0.2, 0, D * 0.55);
    ao.addColorStop(0, 'rgba(0,0,0,0)');
    ao.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = ao;
    ctx.fillRect(-2, D * 0.2, L + 4, D * 0.4);
    ctx.restore();
  }

  // 3. clip, lying along the top of the pen with its own small shadow
  if (p.clip) {
    const cx0 = p.clip.from * L;
    const cx1 = p.clip.to * L;
    const cw2 = D * 0.3;
    const yOff = -D * 0.06;
    const fill = p.clip.style === 'plastic' ? bodyGradient(ctx, cw2 / 2, hexToRgb(p.clip.color ?? '#222'), 'plastic') : bodyGradient(ctx, cw2 / 2, [205, 210, 218], 'metal');
    ctx.save();
    ctx.translate(0, yOff);
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 1.6 * scale;
    ctx.shadowOffsetY = 0.9 * scale;
    ctx.fillStyle = fill;
    ctx.beginPath();
    if (p.clip.style === 'arrow') {
      // Jotter-style feathered arrow clip, arrow head towards the back
      const h = cw2 * 0.5;
      ctx.moveTo(cx1, -h * 0.8);
      ctx.lineTo(cx0 + D * 0.9, -h * 0.8);
      ctx.lineTo(cx0 + D * 0.55, -h * 2);
      ctx.lineTo(cx0 + D * 0.05, -h * 2);
      ctx.lineTo(cx0 + D * 0.5, -h * 0.35);
      ctx.lineTo(cx0, 0);
      ctx.lineTo(cx0 + D * 0.5, h * 0.35);
      ctx.lineTo(cx0 + D * 0.05, h * 2);
      ctx.lineTo(cx0 + D * 0.55, h * 2);
      ctx.lineTo(cx0 + D * 0.9, h * 0.8);
      ctx.lineTo(cx1, h * 0.8);
    } else {
      // clip: rounded tip, slightly widened head where it joins the cap
      ctx.moveTo(cx1, -cw2 * 0.62);
      ctx.lineTo(cx0 + cw2, -cw2 * 0.45);
      ctx.quadraticCurveTo(cx0, -cw2 * 0.45, cx0, 0);
      ctx.quadraticCurveTo(cx0, cw2 * 0.45, cx0 + cw2, cw2 * 0.45);
      ctx.lineTo(cx1, cw2 * 0.62);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(cx0 + cw2 * 0.8, -cw2 * 0.26, cx1 - cx0 - cw2 * 1.2, cw2 * 0.13);
    ctx.restore();
  }
  return c;
}

const urlCache = new Map<string, string>();
/** Data URL of a pen illustration, cached — for React <img> previews. */
export function penImageURL(p: PenSpec, scale = 3): string {
  const key = `${p.id}@${scale}`;
  let u = urlCache.get(key);
  if (!u) {
    u = drawPen(p, scale).toDataURL('image/png');
    urlCache.set(key, u);
  }
  return u;
}
