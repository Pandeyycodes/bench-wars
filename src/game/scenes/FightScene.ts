import Phaser from 'phaser';
import { DESK } from '../../art/deskArt';
import { audio } from '../../audio/AudioManager';
import { PENS, penById, penPhysics, type PenSpec } from '../../data/pens';
import { settings } from '../../store/settings';
import { bus, type MatchConfig, type MatchState, type Phase } from '../bus';
import { AIPlanner, bodyOptions, closestPointOnPen, computeShot, distToPen, edgeDist, M, MIN_BODY_W, offDesk, PHYS_FPS, skillFor, type AIShot, type Vec } from '../physics';
import { fairStats, PLAYER_COLORS, PLAYER_HEX } from '../../data/players';
import { DESK_TEX_SCALE, ensureFightTextures, ensurePenTexture, PEN_TEX_SCALE } from '../textures';

interface PenActor {
  spec: PenSpec;
  body: MatterJS.BodyType;
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  tag: Phaser.GameObjects.Text;
  gleam: Phaser.GameObjects.Image;
  ghosts: Phaser.GameObjects.Image[];
  ghostAt: number;
  inWorld: boolean;
  falling: boolean;
  fallen: boolean;
  lift: number; // visual height above the desk (px)
  vz: number; // vertical speed (px/ms)
  squash: number; // 0..1 impact squash
  roll: number; // roll phase around the pen's own axis
  fxDirty: boolean;
}

const GRAV = 0.0065; // px/ms² for the visual hop

interface Aim {
  who: number; // which pen is being flicked
  pointerId: number;
  start: Vec; // screen px
  contact: Vec; // world
  dir: Vec;
  power: number;
}

const SHADOW = { x: 7, y: 9 };
const OPENING_CAP = 0.45;
const CX = DESK.x + DESK.w / 2;
const CY = DESK.y + DESK.h / 2;

export class FightScene extends Phaser.Scene {
  private cfg!: MatchConfig;
  private st!: MatchState;
  private pens: PenActor[] = [];
  private aimG!: Phaser.GameObjects.Graphics;
  private fxG!: Phaser.GameObjects.Graphics;
  private fanShadow!: Phaser.GameObjects.Image;
  private aim: Aim | null = null;
  private aiAnim: { shot: AIShot; t: number } | null = null;
  private planner: AIPlanner | null = null;
  private restFrames = 0;
  private movingMs = 0;
  private shooter = 0;
  private roundStarter = 0;
  /** multiplayer: has each player used their capped opening flick this round? */
  private openingUsed: boolean[] = [];
  private outAtShot: boolean[] = [];
  private pendingFalls = 0;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private dustPuff!: Phaser.GameObjects.Particles.ParticleEmitter;
  private pulse = 0;
  private lastHitAt = 0;

  constructor() {
    super({
      key: 'fight',
      physics: {
        default: 'matter',
        matter: {
          gravity: { x: 0, y: 0 },
          enableSleeping: false,
          positionIterations: 8,
          velocityIterations: 6,
          runner: { fps: PHYS_FPS },
        } as Phaser.Types.Physics.Matter.MatterWorldConfig,
      },
    });
  }

  init(cfg: MatchConfig) {
    this.cfg = cfg;
    this.pens = [];
    this.aim = null;
    this.aiAnim = null;
    this.planner = null;
    this.pendingFalls = 0;
    const pens = cfg.mode === 'local' && cfg.pens && cfg.pens.length >= 2 ? cfg.pens : [cfg.playerPen, cfg.opponentPen];
    // multiplayer: a random player starts (no built-in Player 1 advantage)
    this.roundStarter = cfg.mode === 'local' ? Math.floor(Math.random() * pens.length) : 0;
    this.st = {
      mode: cfg.mode,
      phase: 'intro',
      turn: this.roundStarter,
      scores: pens.map(() => 0),
      pointsToWin: cfg.pointsToWin,
      round: 1,
      pens: [...pens],
      names: pens.map((_, i) => cfg.names?.[i] || `Player ${i + 1}`),
      out: pens.map(() => false),
      message: null,
      winner: null,
      shots: 0,
      knockouts: 0,
    };
  }

  create() {
    ensureFightTextures(this);
    const low = settings.get().quality === 'low';
    this.buildEnvironment(low);

    this.fxG = this.add.graphics().setDepth(7);
    this.aimG = this.add.graphics().setDepth(10);

    this.sparks = this.add.particles(0, 0, 'spark', {
      speed: { min: 60, max: 240 },
      lifespan: 280,
      scale: { start: 0.35, end: 0 },
      alpha: { start: 0.9, end: 0 },
      blendMode: 'ADD',
      emitting: false,
    }).setDepth(9);
    this.dustPuff = this.add.particles(0, 0, 'dust', {
      speed: { min: 20, max: 90 },
      lifespan: 700,
      scale: { start: 0.5, end: 1.6 },
      alpha: { start: 0.45, end: 0 },
      emitting: false,
    }).setDepth(2);

    let specs = this.st.pens.map((id) => penById(id));
    if (this.local) {
      // multiplayer handicap: stats pulled halfway to the class average
      const avg = { weight: 0, power: 0, stability: 0, accuracy: 0 };
      for (const p of PENS) for (const k of Object.keys(avg) as (keyof typeof avg)[]) avg[k] += p.stats[k] / PENS.length;
      specs = specs.map((sp) => ({ ...sp, stats: fairStats(sp.stats, avg) }));
    }
    specs.forEach((spec, i) => this.pens.push(this.makePen(spec, i)));
    this.placeForRound(true);

    this.matter.world.on('collisionstart', this.onCollision, this);

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);
    this.input.keyboard?.on('keydown-ESC', () => this.cancelAim());

    this.scale.on('resize', this.layout, this);
    this.layout();
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.layout, this);
      audio.stopMotion();
      audio.setDuck(1);
    });

    audio.setDuck(0.65);
    this.setMessage(
      this.cfg.mode === 'practice' ? 'Practice — knock the pen off the bench!'
        : this.local ? `Round 1 — ${this.st.names[this.roundStarter]} flicks first! (picked at random)` : 'Round 1 — You flick first!',
      1800,
    );
    this.time.delayedCall(900, () => this.beginTurn(this.roundStarter));
    this.emit();
  }

  /* ───────────────────────── setup ───────────────────────── */

  private buildEnvironment(low: boolean) {
    this.add.tileSprite(-1400, -1100, 4400, 3100, 'floor').setOrigin(0).setDepth(0);
    // iron frame bars linking the bench tops and seats (painted dark green-grey)
    const frame = this.add.graphics().setDepth(1);
    for (const fx of [DESK.x + 70, DESK.x + DESK.w - 84]) {
      frame.fillStyle(0x000000, 0.35).fillRect(fx + 6, -40, 16, 1000);
      frame.fillStyle(0x2c3833, 1).fillRect(fx, -40, 14, 1000);
      frame.fillStyle(0x6d7f77, 1).fillRect(fx + 3, -40, 3, 1000);
    }
    // the next row's seat (in front of us) and our own seat behind the desk
    const seatShadow = (y: number) => this.add.rectangle(CX + 8, y + 12, DESK.w + 10, 120, 0x000000, 0.35).setOrigin(0.5, 0).setDepth(1);
    seatShadow(52);
    this.add.image(CX, 52, 'seatFront').setOrigin(0.5, 0).setDepth(1.2);
    seatShadow(DESK.y + DESK.h + 38);
    this.add.image(CX, DESK.y + DESK.h + 38, 'seatOurs').setOrigin(0.5, 0).setDepth(1.2);


    // a few things lying on the seats (kept off the playing surface)
    const prop = (key: string, x: number, y: number, rot: number, scale = 1) => {
      this.add.image(x + 5, y + 7, key).setRotation(rot).setScale(scale).setTintFill(0x000000).setAlpha(0.32).setDepth(1.3);
      return this.add.image(x, y, key).setRotation(rot).setScale(scale).setDepth(1.4);
    };
    prop('ruler', DESK.x + DESK.w - 330, 100, 0.04, 0.8);
    prop('chalk', DESK.x + 620, 118, 0.3);
    prop('tapeball', DESK.x + DESK.w - 200, DESK.y + DESK.h + 98, 0);

    // desk drop shadow
    const sh = this.add.graphics().setDepth(2);
    for (let i = 0; i < 5; i++) {
      sh.fillStyle(0x000000, 0.1);
      sh.fillRoundedRect(DESK.x - 14 + 10 - i * 4, DESK.y - 14 + 14 - i * 3, DESK.w + 28 + i * 8, DESK.h + 28 + i * 8, 14);
    }
    this.add.image(DESK.x - 14, DESK.y - 14, 'desk').setOrigin(0).setScale(1 / DESK_TEX_SCALE()).setDepth(3);

    // warm window light through the grill, drifting with passing clouds
    const light = this.add.image(DESK.x + DESK.w * 0.72, DESK.y + DESK.h * 0.38, 'winlight')
      .setRotation(-0.42).setScale(1.5, 1.25).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.2).setDepth(8);
    this.tweens.add({ targets: light, alpha: { from: 0.12, to: 0.24 }, duration: 7000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    // neem leaves outside the window: the light patch shimmers in the breeze
    const dap: { img: Phaser.GameObjects.Image; bx: number; by: number; ph: number }[] = [];
    for (let k = 0; k < (low ? 6 : 14); k++) {
      const bx = DESK.x + DESK.w * (0.55 + Math.random() * 0.4), by = DESK.y + DESK.h * (0.1 + Math.random() * 0.6);
      const img = this.add.image(bx, by, 'dot').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd68a)
        .setScale(1.5 + Math.random() * 2, 0.8 + Math.random()).setRotation(-0.4).setAlpha(0.1).setDepth(8);
      dap.push({ img, bx, by, ph: Math.random() * 6.28 });
    }
    const shimmer = (t: number) => {
      for (const d of dap) {
        const w = t * 0.0008 + d.ph;
        d.img.setPosition(d.bx + Math.sin(w) * 14, d.by + Math.cos(w * 0.8) * 8).setAlpha(0.06 + 0.08 * (0.5 + 0.5 * Math.sin(w * 1.4)));
      }
    };
    this.events.on('update', shimmer);
    this.events.once('shutdown', () => this.events.off('update', shimmer));

    // now and then: someone walks past the bench, or a paper plane sails overhead
    const passer = () => {
      this.time.delayedCall(14000 + Math.random() * 16000, () => {
        if (!this.scene.isActive()) return;
        if (Math.random() < 0.55) {
          const sh = this.add.image(-300, DESK.y + DESK.h + 120, 'dot').setTintFill(0x000000).setAlpha(0.22).setScale(18, 9).setDepth(9);
          audio.playSteps(-0.6);
          this.tweens.add({ targets: sh, x: 1900, duration: 5200, ease: 'Linear', onComplete: () => sh.destroy() });
          
        } else {
          const y0 = DESK.y + Math.random() * DESK.h, y1 = DESK.y + Math.random() * DESK.h;
          const pl = this.add.image(-120, y0, 'plane').setScale(2.2).setDepth(14).setRotation(Math.atan2(y1 - y0, 1840));
          const sh = this.add.image(-90, y0 + 60, 'plane').setScale(1.8).setTintFill(0x000000).setAlpha(0.18).setDepth(8.5).setRotation(pl.rotation);
          audio.play('whoosh', { volume: 0.4 });
          this.tweens.add({ targets: pl, x: 1720, y: y1, duration: 1700, ease: 'Sine.inOut', onComplete: () => pl.destroy() });
          this.tweens.add({ targets: sh, x: 1750, y: y1 + 60, duration: 1700, ease: 'Sine.inOut', onComplete: () => sh.destroy() });
        }
        passer();
      });
    };
    passer();

    // ceiling fan shadow sweeping softly over the bench
    this.fanShadow = this.add.image(CX - 60, CY - 30, 'fanshadow').setAlpha(0.07).setScale(1.5).setDepth(9);

    this.add.particles(0, 0, 'dot', {
      x: { min: DESK.x - 100, max: DESK.x + DESK.w + 100 },
      y: { min: DESK.y - 60, max: DESK.y + DESK.h + 60 },
      lifespan: 10000,
      speedX: { min: -6, max: 6 },
      speedY: { min: -5, max: 5 },
      scale: { min: 0.05, max: 0.16 },
      alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.55 },
      frequency: low ? 700 : 220,
      blendMode: 'ADD',
      tint: 0xffe6bb,
    }).setDepth(11);
  }

  private makePen(spec: PenSpec, i: number): PenActor {
    const key = ensurePenTexture(this, spec);
    const s = 1 / PEN_TEX_SCALE;
    const shadow = this.add.image(0, 0, key).setScale(s).setTintFill(0x1b0c03).setAlpha(0.38).setDepth(5);
    const img = this.add.image(0, 0, key).setScale(s).setDepth(6);
    const ghosts = [0, 1, 2, 3, 4].map(() => this.add.image(0, 0, key).setScale(s).setAlpha(0).setDepth(5.5));
    // moving glint that sweeps across the barrel as the pen rolls
    const gleam = this.add.image(0, 0, 'spark').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(6.5)
      .setDisplaySize(spec.length * 0.8, spec.width * 0.32);
    const body = this.matter.add.rectangle(0, 0, spec.length, Math.max(spec.width, MIN_BODY_W), { ...bodyOptions(spec), label: `pen${i}` });
    const tag = this.add.text(0, 0, this.tagText(i), {
      fontFamily: '"Baloo 2", sans-serif', fontStyle: '800', fontSize: '20px',
      color: this.local ? PLAYER_COLORS[i] : i === 0 ? '#fff6d6' : '#ffd2c8',
      stroke: '#2a160a', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(12).setAlpha(0);
    return { spec, body, img, shadow, tag, gleam, ghosts, ghostAt: 0, inWorld: true, falling: false, fallen: false, lift: 0, vz: 0, squash: 0, roll: 0, fxDirty: false };
  }

  private get local() {
    return this.cfg.mode === 'local';
  }

  /** Everyone's first flick of a round is capped, so going first is no big advantage. */
  private powerCap(i: number) {
    return this.local && this.pens.length > 2 && !this.openingUsed[i] ? OPENING_CAP : 1;
  }

  private tagText(i: number) {
    if (this.local) return this.st.names[i].length > 12 ? `P${i + 1}` : this.st.names[i].toUpperCase();
    return i === 0 ? 'YOU' : this.cfg.mode === 'practice' ? 'TARGET' : 'CPU';
  }

  private homeFor(i: number, random: boolean): { x: number; y: number; a: number } {
    if (this.local) {
      // fair starting spots: mirror-symmetric, every pen the same distance from
      // the nearest edge, no random jitter (2: side by side, 3: triangle, 4: square-ish)
      // seats also rotate every round, so everyone gets every spot equally often
      const n = this.pens.length;
      const spots: Record<number, [number, number, number][]> = {
        2: [[-0.18, 0, Math.PI / 2], [0.18, 0, Math.PI / 2]],
        // upright and well apart: a side hit pushes along the long bench, not off the near edge
        3: [[-0.3, 0, Math.PI / 2], [0, 0, Math.PI / 2], [0.3, 0, Math.PI / 2]],
        4: [[-0.2, -0.26, 0], [0.2, -0.26, 0], [0.2, 0.26, 0], [-0.2, 0.26, 0]],
      };
      const [fx, fy, a] = (spots[n] ?? spots[4])[(i + this.st.round - 1) % n];
      return { x: CX + fx * DESK.w, y: CY + fy * DESK.h, a };
    }
    if (this.cfg.mode === 'practice' && i === 1 && random) {
      const p = this.pens[0].body.position;
      for (let k = 0; k < 30; k++) {
        const x = DESK.x + 160 + Math.random() * (DESK.w - 320);
        const y = DESK.y + 150 + Math.random() * (DESK.h - 280);
        if (Math.hypot(x - p.x, y - p.y) > 260) return { x, y, a: Math.random() * Math.PI };
      }
    }
    const jitter = () => (Math.random() - 0.5) * 0.5;
    return i === 0
      ? { x: DESK.x + DESK.w * 0.32, y: CY + 10 + (Math.random() - 0.5) * 50, a: Math.PI / 2 + jitter() }
      : { x: DESK.x + DESK.w * 0.68, y: CY + 10 + (Math.random() - 0.5) * 50, a: Math.PI / 2 + jitter() };
  }

  private placePen(i: number, random = false) {
    const p = this.pens[i];
    const h = this.homeFor(i, random);
    if (!p.inWorld) {
      this.matter.world.add(p.body);
      p.inWorld = true;
    }
    M.Body.setPosition(p.body, { x: h.x, y: h.y });
    M.Body.setAngle(p.body, h.a);
    M.Body.setVelocity(p.body, { x: 0, y: 0 });
    M.Body.setAngularVelocity(p.body, 0);
    p.falling = false;
    p.fallen = false;
    p.lift = 0; p.vz = 0; p.squash = 0; p.fxDirty = false;
    p.gleam.setAlpha(0);
    p.ghosts.forEach((g) => g.setAlpha(0));
    this.tweens.killTweensOf([p.img, p.shadow]);
    p.img.clearTint().setAlpha(0).setScale(1.25 / PEN_TEX_SCALE).setDepth(6);
    p.shadow.setAlpha(0).setScale(1 / PEN_TEX_SCALE).setDepth(5);
    this.syncPen(p);
    this.tweens.add({ targets: p.img, alpha: 1, scale: 1 / PEN_TEX_SCALE, duration: 380, ease: 'Bounce.out', onComplete: () => audio.play('tap', { volume: 0.5 }) });
    this.tweens.add({ targets: p.shadow, alpha: 0.38, duration: 380 });
  }

  private placeForRound(first = false) {
    this.openingUsed = this.pens.map(() => false);
    this.pens.forEach((_, i) => this.placePen(i));
    if (!first) audio.play('whoosh');
  }

  /* ───────────────────────── turns ───────────────────────── */

  private beginTurn(turn: number) {
    if (this.st.phase === 'match-over') return;
    this.st.turn = turn;
    if (turn === 1 && this.cfg.mode === 'vs-ai') {
      this.setPhase('ai');
      this.time.delayedCall(550, () => {
        const me = this.pens[1], them = this.pens[0];
        this.planner = new AIPlanner(
          { x: me.body.position.x, y: me.body.position.y, angle: me.body.angle, spec: me.spec, boost: this.boostFor(1) },
          { x: them.body.position.x, y: them.body.position.y, angle: them.body.angle, spec: them.spec },
          this.cfg.aiSkill ?? skillFor(this.cfg.difficulty),
        );
      });
    } else {
      this.setPhase('aim');
    }
    this.pens.forEach((p, i) => {
      p.tag.setText(this.tagText(i));
      const a = p.fallen || !p.inWorld ? 0 : i === turn || this.cfg.mode === 'practice' ? 1 : 0.55;
      this.tweens.add({ targets: p.tag, alpha: a, duration: 250 });
    });
    if (this.local) this.setMessage(this.powerCap(turn) < 1 ? `${this.st.names[turn]} — opening flick, half power` : `${this.st.names[turn]}'s turn`, 1300);
    if (this.st.round > 1 || turn === 1) audio.play('turn', { volume: 0.6 });
  }

  private fire(i: number, contact: Vec, dir: Vec, power: number) {
    power = Math.min(power, this.powerCap(i));
    this.openingUsed[i] = true;
    const p = this.pens[i];
    const ph = penPhysics(p.spec);
    const a = Math.atan2(dir.y, dir.x) + (Math.random() - 0.5) * 2 * ph.aimJitter * (0.4 + power);
    const d = { x: Math.cos(a), y: Math.sin(a) };
    const s = computeShot(p.spec, p.body.position, p.body.angle, contact, d, power, this.boostFor(i));
    M.Body.setVelocity(p.body, { x: s.vx, y: s.vy });
    M.Body.setAngularVelocity(p.body, s.w);
    p.vz = (0.18 + 0.32 * power) * ph.hop;
    p.squash = 0.1 + power * 0.12;
    audio.play('flick', { volume: 0.55 + power * 0.45, rate: ph.pitch * (0.95 + Math.random() * 0.1), pan: this.pan(contact.x) });
    this.sparks.explode(6, contact.x, contact.y);
    if (power > 0.75) this.cameras.main.shake(90, 0.0025 * power);
    this.vibrate(12);
    this.shooter = i;
    this.outAtShot = this.pens.map((pp) => pp.fallen);
    this.restFrames = 0;
    this.movingMs = 0;
    this.st.shots += i === 0 ? 1 : 0;
    this.pens.forEach((pp) => this.tweens.add({ targets: pp.tag, alpha: 0, duration: 150 }));
    this.setPhase('moving');
  }

  private boostFor(i: number) {
    return i === 1 && this.cfg.mode === 'vs-ai' ? this.cfg.aiPower ?? 1 : 1;
  }

  private resolveTurn() {
    const fell = this.pens.map((p) => p.fallen);
    if (this.cfg.mode === 'practice') {
      if (fell[1]) {
        this.st.knockouts++;
        audio.play('pointWin');
        this.setMessage(['Knock-out!', 'Clean hit!', 'Off the bench!', 'Shabaash!'][Math.floor(Math.random() * 4)], 1200);
      }
      if (fell[0]) {
        audio.play('pointLose');
        this.setMessage('Oops — your pen fell off!', 1200);
      }
      this.setPhase('round-over');
      this.time.delayedCall(fell[0] || fell[1] ? 900 : 150, () => {
        if (fell[0]) this.placePen(0);
        if (fell[1]) this.placePen(1, true);
        this.time.delayedCall(fell[0] || fell[1] ? 420 : 0, () => this.beginTurn(0));
      });
      return;
    }

    if (this.local) {
      this.resolveLocal(fell);
      return;
    }

    const s = this.shooter, o = 1 - s;
    let scorer: number | null = null;
    let msg = '';
    if (fell[o] && !fell[s]) {
      scorer = s;
      msg = s === 0 ? 'KNOCK-OUT! Point to you' : 'Your pen hit the floor! Point to CPU';
    } else if (fell[s] && !fell[o]) {
      scorer = o;
      msg = s === 0 ? 'Oops! You flicked yourself off' : 'CPU fell off by itself! Point to you';
    } else if (fell[s] && fell[o]) {
      msg = 'Double fall! No point — replay';
    }

    if (!fell[0] && !fell[1]) {
      this.beginTurn(o);
      return;
    }

    if (scorer !== null) {
      this.st.scores[scorer]++;
      audio.play(scorer === 0 ? 'pointWin' : 'pointLose');
    }
    this.setPhase('round-over');
    this.setMessage(msg, 1700);
    this.emit();

    if (scorer !== null && this.st.scores[scorer] >= this.cfg.pointsToWin) {
      this.time.delayedCall(1300, () => {
        this.st.winner = scorer;
        this.setPhase('match-over');
        this.setMessage(null);
        audio.play(scorer === 0 ? 'victory' : 'defeat');
        if (scorer === 0) this.celebrate();
      });
      return;
    }
    this.time.delayedCall(1700, () => {
      this.st.round++;
      this.placeForRound();
      // loser of the round flicks first
      const next = scorer === null ? o : 1 - scorer;
      this.setMessage(`Round ${this.st.round} — ${next === 0 ? 'your flick' : 'CPU flicks first'}`, 1400);
      this.time.delayedCall(700, () => this.beginTurn(next));
    });
  }

  private nextAlive(from: number) {
    const n = this.pens.length;
    for (let k = 1; k <= n; k++) {
      const j = (from + k) % n;
      if (!this.pens[j].fallen) return j;
    }
    return from;
  }

  /** Local multiplayer: the last pen left on the bench wins the round. */
  private resolveLocal(fell: boolean[]) {
    const names = this.st.names;
    const s = this.shooter;
    const newly = fell.map((f, i) => (f && !this.outAtShot[i] ? i : -1)).filter((i) => i >= 0);
    const alive = fell.map((f, i) => (f ? -1 : i)).filter((i) => i >= 0);
    this.emit();

    if (!newly.length) {
      this.beginTurn(this.nextAlive(s));
      return;
    }

    if (alive.length >= 2) {
      const selfOut = newly.length === 1 && newly[0] === s;
      audio.play(selfOut ? 'pointLose' : 'pointWin');
      const who = newly.map((i) => names[i]).join(' & ');
      this.setPhase('round-over');
      this.setMessage(selfOut ? `${names[s]} flicked themselves off!` : `${who} ${newly.length > 1 ? 'are' : 'is'} out! Nice one, ${names[s]}`, 1500);
      this.time.delayedCall(1400, () => this.beginTurn(this.nextAlive(s)));
      return;
    }

    const scorer = alive.length === 1 ? alive[0] : null;
    if (scorer !== null) {
      this.st.scores[scorer]++;
      audio.play('pointWin');
    } else audio.play('pointLose');
    this.setPhase('round-over');
    this.setMessage(scorer !== null ? `${names[scorer]} wins the round!` : 'Everyone fell! Round replayed', 1700);
    this.emit();

    if (scorer !== null && this.st.scores[scorer] >= this.cfg.pointsToWin) {
      this.time.delayedCall(1300, () => {
        this.st.winner = scorer;
        this.setPhase('match-over');
        this.setMessage(null);
        audio.play('victory');
        this.celebrate();
      });
      return;
    }
    this.time.delayedCall(1700, () => {
      this.st.round++;
      this.roundStarter = (this.roundStarter + 1) % this.pens.length;
      this.placeForRound();
      this.emit();
      const next = this.roundStarter;
      this.setMessage(`Round ${this.st.round} — ${names[next]} flicks first`, 1400);
      this.time.delayedCall(700, () => this.beginTurn(next));
    });
  }

  private celebrate() {
    const cam = this.cameras.main;
    for (let k = 0; k < 6; k++) {
      this.time.delayedCall(k * 160, () => {
        const x = DESK.x + Math.random() * DESK.w, y = DESK.y + Math.random() * DESK.h;
        this.sparks.explode(14, x, y);
      });
    }
    cam.flash(250, 255, 236, 200, false);
  }

  /* ───────────────────────── falling ───────────────────────── */

  private startFall(i: number) {
    const p = this.pens[i];
    p.falling = true;
    this.pendingFalls++;
    const v = { ...p.body.velocity };
    const w = p.body.angularVelocity;
    const pos = { ...p.body.position };
    this.matter.world.remove(p.body);
    p.inWorld = false;

    // push outwards past the nearest edge so it lands on the floor
    const dl = pos.x - DESK.x, dr = DESK.x + DESK.w - pos.x, dt = pos.y - DESK.y, db = DESK.y + DESK.h - pos.y;
    const m = Math.min(dl, dr, dt, db);
    const n = m === dl ? { x: -1, y: 0 } : m === dr ? { x: 1, y: 0 } : m === dt ? { x: 0, y: -1 } : { x: 0, y: 1 };
    const sp = Math.hypot(v.x, v.y);
    const tx = pos.x + v.x * 9 + n.x * (45 + sp * 3);
    const ty = pos.y + v.y * 9 + n.y * (45 + sp * 3);
    const rot = p.body.angle + w * 22 + (Math.random() - 0.5) * 1.2;

    p.gleam.setAlpha(0);
    p.ghosts.forEach((g) => g.setAlpha(0));
    p.lift = 0; p.vz = 0; p.squash = 0;
    audio.play('fall', { pan: this.pan(pos.x), volume: 0.9, rate: penPhysics(p.spec).pitch });
    this.vibrate(35);
    p.img.setDepth(2.5);
    p.shadow.setDepth(2.4);
    this.tweens.add({ targets: p.img, x: tx, y: ty, rotation: rot, scale: 0.84 / PEN_TEX_SCALE, duration: 420, ease: 'Quad.in' });
    this.tweens.add({
      targets: p.shadow, x: tx + 3, y: ty + 4, rotation: rot, scale: 0.84 / PEN_TEX_SCALE, alpha: 0.5, duration: 420, ease: 'Quad.in',
      onComplete: () => {
        p.img.setTint(0xb8b0a8);
        this.dustPuff.explode(10, tx, ty);
        this.tweens.add({ targets: p.img, scale: 0.88 / PEN_TEX_SCALE, duration: 90, yoyo: true, repeat: 1 });
        this.time.delayedCall(300, () => {
          p.fallen = true;
          p.falling = false;
          this.pendingFalls--;
        });
      },
    });

    // dramatic slow-motion on the first knock-out of the turn
    const eng = this.matter.world.engine;
    if (eng.timing.timeScale === 1) {
      eng.timing.timeScale = 0.35;
      this.time.delayedCall(650, () => (eng.timing.timeScale = 1));
      this.cameras.main.shake(120, 0.004);
    }
  }

  /* ───────────────────────── input ───────────────────────── */

  private humanCanAim() {
    return this.st.phase === 'aim' && (this.st.turn === 0 || this.cfg.mode === 'practice' || this.local);
  }

  private onDown(ptr: Phaser.Input.Pointer) {
    if (!this.humanCanAim() || this.aim) return;
    audio.unlock();
    const who = this.local ? this.st.turn : 0;
    const p = this.pens[who];
    const world = { x: ptr.worldX, y: ptr.worldY };
    const near = distToPen(p.body.position, p.body.angle, p.spec.length, world) < 70 / Math.max(0.6, this.cameras.main.zoom);
    const contact = near ? closestPointOnPen(p.body.position, p.body.angle, p.spec.length, world) : { ...p.body.position };
    this.aim = { who, pointerId: ptr.id, start: { x: ptr.x, y: ptr.y }, contact, dir: { x: 1, y: 0 }, power: 0 };
    p.squash = Math.max(p.squash, 0.05);
    audio.play('tap', { volume: 0.25, rate: 1.4 });
  }

  private onMove(ptr: Phaser.Input.Pointer) {
    const a = this.aim;
    if (!a || ptr.id !== a.pointerId) return;
    const dx = ptr.x - a.start.x, dy = ptr.y - a.start.y;
    const d = Math.hypot(dx, dy);
    const W = this.scale.width, H = this.scale.height;
    let full = Math.min(W, H) * 0.34;
    if (d > 2) {
      // near a screen edge or corner there may not be room to pull back the full
      // distance: shrink "full power" to the room left in the pull direction
      const ux = dx / d, uy = dy / d;
      const rx = ux > 0.001 ? (W - a.start.x) / ux : ux < -0.001 ? a.start.x / -ux : Infinity;
      const ry = uy > 0.001 ? (H - a.start.y) / uy : uy < -0.001 ? a.start.y / -uy : Infinity;
      const room = Math.min(rx, ry) - Math.min(W, H) * 0.02;
      full = Math.max(Math.min(W, H) * 0.1, Math.min(full, room));
    }
    a.power = Math.min(this.powerCap(a.who), d / full);
    if (d > 2) a.dir = { x: -dx / d, y: -dy / d };
    bus.emit('power', a.power);
  }

  private onUp(ptr: Phaser.Input.Pointer) {
    const a = this.aim;
    if (!a || ptr.id !== a.pointerId) return;
    this.aim = null;
    this.aimG.clear();
    bus.emit('power', -1);
    if (a.power < 0.06 || !this.humanCanAim()) return;
    this.fire(a.who, a.contact, a.dir, a.power);
  }

  private cancelAim() {
    this.aim = null;
    this.aimG.clear();
    bus.emit('power', -1);
  }

  /* ───────────────────────── frame loop ───────────────────────── */

  update(_t: number, dt: number) {
    this.pulse += dt * 0.004;
    this.fanShadow.rotation += dt * 0.0009;

    let speed = 0, spin = 0;
    for (let i = 0; i < this.pens.length; i++) {
      const p = this.pens[i];
      if (p.inWorld && !p.falling) {
        this.penFx(p, dt);
        this.syncPen(p);
        speed = Math.max(speed, p.body.speed);
        spin = Math.max(spin, Math.abs(p.body.angularVelocity));
        if (offDesk(p.body.position)) this.startFall(i);
      }
    }
    if (this.st.phase === 'moving') audio.motion(speed / 22, spin / 0.35);
    else audio.motion(0, 0);

    this.drawTurnHint();

    if (this.st.phase === 'moving') {
      this.movingMs += dt;
      const resting = speed < 0.07 && spin < 0.003;
      this.restFrames = resting ? this.restFrames + 1 : 0;
      if (this.movingMs > 8000) {
        this.pens.forEach((p) => {
          if (p.inWorld) {
            M.Body.setVelocity(p.body, { x: 0, y: 0 });
            M.Body.setAngularVelocity(p.body, 0);
          }
        });
        this.restFrames = 99;
      }
      if (this.restFrames > 10 && this.pendingFalls === 0) {
        audio.stopMotion();
        this.resolveTurn();
      }
    }

    if (this.aim) this.drawAim(this.aim.who, this.aim.contact, this.aim.dir, this.aim.power, true);

    // AI: think a few ms per frame, then show its aim before flicking
    if (this.planner) {
      this.planner.step((this.cfg.aiSkill ?? 0) > 0.9 ? 10 : 6);
      if (this.planner.done) {
        this.aiAnim = { shot: this.planner.result(), t: 0 };
        this.planner = null;
      }
    }
    if (this.aiAnim && this.st.phase === 'ai') {
      const an = this.aiAnim;
      an.t += dt;
      const ramp = Math.min(1, an.t / 750);
      this.drawAim(1, an.shot.contact, an.shot.dir, an.shot.power * Phaser.Math.Easing.Sine.Out(ramp), false);
      if (an.t > 1000) {
        this.aimG.clear();
        this.aiAnim = null;
        this.fire(1, an.shot.contact, an.shot.dir, an.shot.power);
      }
    }
  }

  /** Visual-only motion on top of the 2-D physics: hop, bounce, squash, roll glint, speed ghosts. */
  private penFx(p: PenActor, dt: number) {
    const ph = penPhysics(p.spec);
    // hop and little bounces when it lands back on the wood
    if (p.lift > 0 || p.vz > 0) {
      p.vz -= GRAV * dt;
      p.lift += p.vz * dt;
      if (p.lift <= 0) {
        p.lift = 0;
        if (p.vz < -0.12) {
          audio.play('tap', { volume: Math.min(0.6, -p.vz * 0.9), rate: ph.pitch * 1.1, pan: this.pan(p.body.position.x) });
          p.squash = Math.max(p.squash, -p.vz * 0.18);
          p.vz = -p.vz * (0.42 - p.spec.stats.weight * 0.025);
        } else p.vz = 0;
      }
    }
    p.squash *= Math.pow(0.86, dt / 16.67);
    if (p.squash < 0.004) p.squash = 0;

    const base = 1 / PEN_TEX_SCALE;
    if (p.lift > 0 || p.squash > 0) {
      const k = 1 + p.lift * 0.006;
      p.img.setScale(base * k * (1 + p.squash * 0.25), base * k * (1 - p.squash));
      p.shadow.setScale(base * (1 - p.lift * 0.002)).setAlpha(Math.max(0.16, 0.38 - p.lift * 0.008));
      p.fxDirty = true;
    } else if (p.fxDirty) {
      p.img.setScale(base);
      p.shadow.setScale(base).setAlpha(0.38);
      p.fxDirty = false;
    }

    // a cylinder rolls when pushed sideways: sweep a glint across the barrel
    const a = p.body.angle;
    const v = p.body.velocity;
    const vPerp = -v.x * Math.sin(a) + v.y * Math.cos(a);
    const r = Math.max(4, p.spec.width / 2);
    p.roll += (vPerp * (dt / 16.67)) / r * (p.spec.clip ? 0.35 : 1);
    const rollAmt = Math.min(1, Math.abs(vPerp) / 6);
    const off = Math.sin(p.roll) * r * 0.55;
    p.gleam.setPosition(p.body.position.x - Math.sin(a) * off, p.body.position.y + Math.cos(a) * off - p.lift * 0.5)
      .setRotation(a).setAlpha(rollAmt * 0.55 * Math.max(0, Math.cos(p.roll)));

    // after-images at high speed
    const speed = p.body.speed;
    p.ghostAt -= dt;
    if (speed > 9 && p.ghostAt <= 0) {
      p.ghostAt = 28;
      const g = p.ghosts.find((gg) => gg.alpha <= 0.01) ?? p.ghosts[0];
      g.setPosition(p.body.position.x, p.body.position.y - p.lift * 0.5).setRotation(a).setAlpha(Math.min(0.3, (speed - 9) * 0.025));
    }
    for (const g of p.ghosts) if (g.alpha > 0) g.setAlpha(Math.max(0, g.alpha - dt * 0.0016));
  }

  private syncPen(p: PenActor) {
    const { x, y } = p.body.position;
    // height shows as the pen drifting up from its shadow
    p.img.setPosition(x, y - p.lift * 0.5).setRotation(p.body.angle);
    p.shadow.setPosition(x + SHADOW.x + p.lift * 0.45, y + SHADOW.y + p.lift * 0.55).setRotation(p.body.angle);
    p.tag.setPosition(x, y - 46);
  }

  private drawTurnHint() {
    const g = this.fxG;
    g.clear();
    if (this.st.phase !== 'aim' && this.st.phase !== 'ai') return;
    const i = this.st.turn;
    const p = this.pens[i];
    if (!p || !p.inWorld) return;
    const k = 0.5 + 0.5 * Math.sin(this.pulse);
    const col = this.local ? PLAYER_HEX[i] : i === 0 ? 0xfff1c2 : 0xff8a6a;
    const { x, y } = p.body.position;
    const ang = p.body.angle;
    g.lineStyle(3, col, 0.25 + 0.35 * k);
    const L = p.spec.length / 2 + 16 + k * 6;
    const Wd = p.spec.width / 2 + 14 + k * 4;
    // capsule outline around the active pen
    const pts: Phaser.Math.Vector2[] = [];
    for (let s = 0; s <= 40; s++) {
      const t = (s / 40) * Math.PI * 2;
      const ex = Math.cos(t) * L, ey = Math.sin(t) * Wd;
      pts.push(new Phaser.Math.Vector2(x + ex * Math.cos(ang) - ey * Math.sin(ang), y + ex * Math.sin(ang) + ey * Math.cos(ang)));
    }
    g.strokePoints(pts, true);
  }

  private drawAim(idx: number, contact: Vec, dir: Vec, power: number, human: boolean) {
    const p = this.pens[idx];
    const g = this.aimG;
    g.clear();
    if (power <= 0.01) {
      g.fillStyle(0xffffff, 0.7).fillCircle(contact.x, contact.y, 6);
      return;
    }
    const col = power < 0.5 ? Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(0x7ee081), Phaser.Display.Color.ValueToColor(0xffd34d), 100, power * 200)
      : Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(0xffd34d), Phaser.Display.Color.ValueToColor(0xff5a3c), 100, (power - 0.5) * 200);
    const c = Phaser.Display.Color.GetColor(col.r, col.g, col.b);

    // rubber band back towards the finger
    const pull = 30 + power * 120;
    g.lineStyle(5, 0x1a0d05, 0.35).lineBetween(contact.x + 2, contact.y + 3, contact.x - dir.x * pull + 2, contact.y - dir.y * pull + 3);
    g.lineStyle(4, c, 0.9).lineBetween(contact.x, contact.y, contact.x - dir.x * pull, contact.y - dir.y * pull);
    g.fillStyle(0xffffff, 0.95).fillCircle(contact.x - dir.x * pull, contact.y - dir.y * pull, 10);
    g.lineStyle(3, c, 1).strokeCircle(contact.x - dir.x * pull, contact.y - dir.y * pull, 10);

    // trajectory guide
    const ph = penPhysics(p.spec);
    const s = computeShot(p.spec, p.body.position, p.body.angle, contact, dir, power, this.boostFor(idx));
    const dist = Math.min(1100, Math.hypot(s.vx, s.vy) / ph.frictionAir);
    const showFull = settings.get().showGuide || !human;
    const len = showFull ? dist : Math.min(dist, 140);
    const step = 26;
    for (let d = 30; d < len; d += step) {
      const t = d / len;
      g.fillStyle(0xffffff, (1 - t) * 0.85 + 0.1).fillCircle(contact.x + dir.x * d, contact.y + dir.y * d, 4.5 - t * 2);
    }
    // accuracy cone
    if (showFull) {
      const spread = ph.aimJitter * (0.4 + power);
      const base = Math.atan2(dir.y, dir.x);
      g.lineStyle(2, 0xffffff, 0.18);
      for (const sgn of [-1, 1]) {
        const a = base + sgn * spread;
        g.lineBetween(contact.x + Math.cos(a) * 30, contact.y + Math.sin(a) * 30, contact.x + Math.cos(a) * len, contact.y + Math.sin(a) * len);
      }
    }
    // arrow head
    const ex = contact.x + dir.x * Math.max(60, len * 0.35), ey = contact.y + dir.y * Math.max(60, len * 0.35);
    const ang = Math.atan2(dir.y, dir.x);
    g.fillStyle(c, 0.95).fillTriangle(
      ex + Math.cos(ang) * 20, ey + Math.sin(ang) * 20,
      ex + Math.cos(ang + 2.5) * 16, ey + Math.sin(ang + 2.5) * 16,
      ex + Math.cos(ang - 2.5) * 16, ey + Math.sin(ang - 2.5) * 16,
    );
    // power ring at the strike point
    g.lineStyle(7, 0x1a0d05, 0.45).beginPath().arc(contact.x, contact.y, 28, 0, Math.PI * 2).strokePath();
    g.lineStyle(6, c, 1).beginPath().arc(contact.x, contact.y, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * power).strokePath();
    g.fillStyle(c, 1).fillCircle(contact.x, contact.y, 5);
  }

  /* ───────────────────────── events ───────────────────────── */

  private onCollision(ev: Phaser.Physics.Matter.Events.CollisionStartEvent) {
    for (const pair of ev.pairs) {
      const a = pair.bodyA, b = pair.bodyB;
      if (!a.label.startsWith('pen') || !b.label.startsWith('pen')) continue;
      const rel = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y);
      if (rel < 0.4) continue;
      const now = this.time.now;
      if (now - this.lastHitAt < 45) continue;
      this.lastHitAt = now;
      const sup = pair.collision.supports?.[0] ?? a.position;
      const strength = Math.min(1, rel / 18);
      audio.hit(strength, this.pan(sup.x));
      let heavy = 0;
      for (const body of [a, b]) {
        const pa = this.pens.find((pp) => pp.body === body);
        if (!pa) continue;
        const ph = penPhysics(pa.spec);
        heavy = Math.max(heavy, pa.spec.stats.weight);
        pa.vz = Math.max(pa.vz, strength * 0.42 * ph.hop);
        pa.squash = Math.max(pa.squash, 0.08 + strength * 0.2 * ph.hop);
      }
      this.sparks.explode(Math.round(4 + strength * 10), sup.x, sup.y);
      if (strength > 0.45) {
        this.cameras.main.shake(110 + heavy * 8, 0.0025 * strength * (0.7 + heavy * 0.08));
        this.vibrate(20);
      }
    }
  }

  /* ───────────────────────── helpers ───────────────────────── */

  private layout() {
    const { width, height } = this.scale;
    const hud = Math.min(height * 0.12, 90 * ((this.registry.get('dpr') as number) || 1));
    const z = Math.min(width / 1480, (height - hud) / 800);
    const cam = this.cameras.main;
    cam.setZoom(z);
    cam.centerOn(CX, CY - hud / 2 / z);
  }

  private pan(x: number) {
    return ((x - CX) / (DESK.w / 2)) * 0.6;
  }

  private vibrate(ms: number) {
    if (settings.get().vibration && 'vibrate' in navigator) {
      try {
        navigator.vibrate(ms);
      } catch {
        /* unsupported */
      }
    }
  }

  private setPhase(p: Phase) {
    this.st.phase = p;
    this.emit();
  }

  private msgTimer?: Phaser.Time.TimerEvent;
  private setMessage(m: string | null, ms = 0) {
    this.st.message = m;
    this.msgTimer?.remove();
    if (m && ms) this.msgTimer = this.time.delayedCall(ms, () => this.setMessage(null));
    this.emit();
  }

  private emit() {
    this.st.out = this.pens.map((p) => p.fallen || p.falling);
    bus.emit('match', { ...this.st, scores: [...this.st.scores], pens: [...this.st.pens], names: [...this.st.names], out: [...this.st.out] });
  }

  /** used by the edge-proximity heuristic of the AI and tests */
  edgeDistance(i: number) {
    return edgeDist(this.pens[i].body.position);
  }
}
