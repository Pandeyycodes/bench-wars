import Phaser from 'phaser';
import { penPhysics, type PenSpec } from '../data/pens';
import { DESK } from '../art/deskArt';

// Phaser bundles Matter.js 0.20; its bundled typings lag behind, so keep this loosely typed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const M: any = (Phaser.Physics.Matter as unknown as { Matter: unknown }).Matter;
export const PHYS_FPS = 120;
export const MIN_BODY_W = 14;

export interface Vec { x: number; y: number }

export function bodyOptions(spec: PenSpec): MatterJS.IChamferableBodyDefinition {
  const ph = penPhysics(spec);
  const w = Math.max(spec.width, MIN_BODY_W);
  return {
    chamfer: { radius: w / 2 - 0.5 },
    density: ph.density,
    frictionAir: ph.frictionAir,
    restitution: ph.restitution,
    friction: ph.friction,
    frictionStatic: 0.1,
    slop: 0.02,
  };
}

/** Max pull power → launch speed (px per 16.7 ms) and spin from where the pen was struck. */
export function computeShot(spec: PenSpec, com: Vec, angle: number, contact: Vec, dir: Vec, power: number, boost = 1) {
  const ph = penPhysics(spec);
  const speed = Math.min(36 * boost, (3.5 + 29 * Math.pow(power, 1.15)) * ph.powerMul * boost);
  // lever arm along the pen axis only (you flick the pen, not empty air)
  const ax = Math.cos(angle), ay = Math.sin(angle);
  const t = (contact.x - com.x) * ax + (contact.y - com.y) * ay;
  const rx = ax * t, ry = ay * t;
  const cross = rx * dir.y - ry * dir.x;
  let w = ((12 * cross * speed) / (spec.length * spec.length)) * 0.55 * ph.spinMul;
  w = Math.max(-0.42, Math.min(0.42, w));
  // more spin = a little less translation
  const lin = speed * (1 - Math.min(0.35, Math.abs(t) / spec.length) * 0.6);
  return { vx: dir.x * lin, vy: dir.y * lin, w };
}

export function closestPointOnPen(com: Vec, angle: number, length: number, p: Vec): Vec {
  const ax = Math.cos(angle), ay = Math.sin(angle);
  let t = (p.x - com.x) * ax + (p.y - com.y) * ay;
  t = Math.max(-length / 2 + 4, Math.min(length / 2 - 4, t));
  return { x: com.x + ax * t, y: com.y + ay * t };
}

export function distToPen(com: Vec, angle: number, length: number, p: Vec) {
  const c = closestPointOnPen(com, angle, length, p);
  return Math.hypot(p.x - c.x, p.y - c.y);
}

export const offDesk = (p: Vec) => p.x < DESK.x || p.x > DESK.x + DESK.w || p.y < DESK.y || p.y > DESK.y + DESK.h;
export const edgeDist = (p: Vec) => Math.min(p.x - DESK.x, DESK.x + DESK.w - p.x, p.y - DESK.y, DESK.y + DESK.h - p.y);

/* ───────────────────────── AI ───────────────────────── */

export interface AIPen { x: number; y: number; angle: number; spec: PenSpec; boost?: number }
export interface AIShot { contact: Vec; dir: Vec; power: number; score: number }

function candidates(self: AIPen, target: AIPen, n: number): Omit<AIShot, 'score'>[] {
  const out: Omit<AIShot, 'score'>[] = [];
  const base = Math.atan2(target.y - self.y, target.x - self.x);
  const ax = Math.cos(self.angle), ay = Math.sin(self.angle);
  for (let i = 0; i < n; i++) {
    const t = (Math.random() - 0.5) * 0.8 * self.spec.length;
    const contact = { x: self.x + ax * t, y: self.y + ay * t };
    // aim from the contact point at a random spot on the target pen
    const tt = (Math.random() - 0.5) * 0.9 * target.spec.length;
    const tx = target.x + Math.cos(target.angle) * tt, ty = target.y + Math.sin(target.angle) * tt;
    let a = Math.atan2(ty - contact.y, tx - contact.x);
    if (Math.random() < 0.15) a = base + (Math.random() - 0.5) * 0.6;
    const power = 0.45 + Math.random() * 0.55;
    out.push({ contact, dir: { x: Math.cos(a), y: Math.sin(a) }, power });
  }
  return out;
}

/** Simulate a shot on a headless Matter engine and score the outcome for the shooter. */
export function simulate(self: AIPen, target: AIPen, shot: Omit<AIShot, 'score'>): number {
  const engine = M.Engine.create({ gravity: { x: 0, y: 0, scale: 0 } });
  const mk = (p: AIPen) => {
    const b = M.Bodies.rectangle(p.x, p.y, p.spec.length, Math.max(p.spec.width, MIN_BODY_W), { ...bodyOptions(p.spec), angle: p.angle });
    M.Composite.add(engine.world, b);
    return b;
  };
  const a = mk(self), b = mk(target);
  const s = computeShot(self.spec, self, self.angle, shot.contact, shot.dir, shot.power, self.boost ?? 1);
  M.Body.setVelocity(a, { x: s.vx, y: s.vy });
  M.Body.setAngularVelocity(a, s.w);
  let aOut = false, bOut = false;
  const dt = 1000 / PHYS_FPS; // same step as the real match, so planned shots play out the same
  for (let i = 0; i < PHYS_FPS * 3.5; i++) {
    M.Engine.update(engine, dt);
    if (!aOut && offDesk(a.position)) { aOut = true; M.Composite.remove(engine.world, a); }
    if (!bOut && offDesk(b.position)) { bOut = true; M.Composite.remove(engine.world, b); }
    if (i > 40 && a.speed < 0.05 && b.speed < 0.05) break;
  }
  M.Engine.clear(engine);
  if (bOut && !aOut) return 1000 + edgeDist(self) * 0.1;
  if (aOut && !bOut) return -1000;
  if (aOut && bOut) return -300;
  // no knock-out: push the target towards an edge, keep yourself safe
  return 300 - edgeDist(b.position) + Math.min(edgeDist(a.position), 160) * 0.6;
}

/**
 * Incremental planner so the "thinking" never blocks a frame for long.
 * `skill` (0..1) sets everything that makes a classmate dangerous:
 *  - how many shots it tries (10 → 100),
 *  - whether it fine-tunes its best ideas (from skill 0.45 up),
 *  - how often it settles for a worse shot, and
 *  - how shaky its finger is (≈11° of error at 0, under 1° at the top).
 */
export class AIPlanner {
  private queue: Omit<AIShot, 'score'>[];
  private best: AIShot[] = [];
  private refined = false;
  constructor(private self: AIPen, private target: AIPen, private skill: number) {
    this.queue = candidates(self, target, Math.round(10 + skill * 90));
  }
  get done() {
    return this.queue.length === 0 && (this.refined || this.skill < 0.45);
  }
  step(budgetMs = 6) {
    const t0 = performance.now();
    while (performance.now() - t0 < budgetMs) {
      if (!this.queue.length) {
        if (this.refined || this.skill < 0.45) return;
        // second pass: small tweaks around the three best shots
        this.refined = true;
        this.best.sort((a, b) => b.score - a.score);
        const k = Math.round((this.skill - 0.45) * 70);
        for (const b of this.best.slice(0, 3))
          for (let i = 0; i < k; i++) {
            const a = Math.atan2(b.dir.y, b.dir.x) + (Math.random() - 0.5) * 0.12;
            this.queue.push({
              contact: { x: b.contact.x + (Math.random() - 0.5) * 14, y: b.contact.y + (Math.random() - 0.5) * 14 },
              dir: { x: Math.cos(a), y: Math.sin(a) },
              power: Math.max(0.3, Math.min(1, b.power + (Math.random() - 0.5) * 0.16)),
            });
          }
        if (!this.queue.length) return;
      }
      const c = this.queue.pop()!;
      this.best.push({ ...c, score: simulate(this.self, this.target, c) });
    }
  }
  result(): AIShot {
    const sk = Math.min(1, this.skill);
    this.best.sort((a, b) => b.score - a.score);
    // weaker classmates often don't spot the best shot
    const pickFrom = Math.max(1, Math.round(this.best.length * 0.85 * Math.pow(1 - sk, 1.4)));
    const s = { ...this.best[Math.floor(Math.random() * Math.min(pickFrom, this.best.length))] };
    // human-ish error: shaky aim, and sometimes a timid flick
    const err = 0.2 * Math.pow(1 - sk, 1.5) + 0.005;
    const a = Math.atan2(s.dir.y, s.dir.x) + (Math.random() - 0.5) * 2 * err;
    s.dir = { x: Math.cos(a), y: Math.sin(a) };
    let power = s.power + (Math.random() - 0.5) * err * 1.6;
    if (Math.random() < (1 - sk) * 0.35) power *= 0.5 + Math.random() * 0.3;
    s.power = Math.max(0.2, Math.min(1, power));
    return s;
  }
}

export const skillFor = (d: 'easy' | 'normal' | 'hard') => (d === 'easy' ? 0.15 : d === 'normal' ? 0.5 : 0.95);
