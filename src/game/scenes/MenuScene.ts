import Phaser from 'phaser';
import { CAM, istNow, MENU_CLOCK, MENU_FANS, menuBoard, menuSunPatches, project } from '../../art/deskArt';
import { penById } from '../../data/pens';
import { settings } from '../../store/settings';
import { ensureMenuTextures, ensurePenTexture, PEN_TEX_SCALE } from '../textures';

/** Animated classroom behind the React main menu. */
export class MenuScene extends Phaser.Scene {
  private fan!: Phaser.GameObjects.Graphics;
  private clock!: Phaser.GameObjects.Graphics;
  private dapples: { img: Phaser.GameObjects.Image; bx: number; by: number; ph: number; sp: number }[] = [];
  private tube!: Phaser.GameObjects.Rectangle;
  private boardDate!: Phaser.GameObjects.Text;
  private dateStr = '';
  private fanAngle = 0;
  private penBox?: Phaser.GameObjects.Container;
  private penId = '';
  private unsub?: () => void;

  constructor() {
    super('menu');
  }

  create() {
    ensureMenuTextures(this);
    this.add.image(0, 0, 'classroom').setOrigin(0);

    const beams = this.add.image(0, 0, 'beams').setOrigin(0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.8);
    this.tweens.add({ targets: beams, alpha: { from: 0.6, to: 0.95 }, duration: 6000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    this.fan = this.add.graphics().setDepth(5);
    this.clock = this.add.graphics().setDepth(1);
    // live Indian date in chalk, top-right of the board
    const bd = menuBoard();
    this.boardDate = this.add.text(bd.x1 - 162, bd.y0 + 14, '', {
      fontFamily: '"Kalam", cursive', fontSize: '15px', color: '#eef3ee', lineSpacing: 1,
    }).setAlpha(0.85).setDepth(1);

    // dappled light: neem leaves outside the window sway, so the sun patches on the floor shimmer
    this.dapples = [];
    for (const pt of menuSunPatches()) {
      for (let k = 0; k < 9; k++) {
        const bx = pt.x + (Math.random() - 0.5) * pt.w * 0.8, by = pt.y + (Math.random() - 0.5) * pt.h * 0.7;
        const img = this.add.image(bx, by, 'dot').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd890)
          .setScale(0.9 + Math.random() * 1.4, 0.4 + Math.random() * 0.6).setAlpha(0.25).setDepth(0.5);
        this.dapples.push({ img, bx, by, ph: Math.random() * 6.28, sp: 0.6 + Math.random() * 0.8 });
      }
    }

    // the tube light on the left wall flickers now and then
    this.tube = this.add.rectangle(0, 0, 1600, 900, 0xfffbe8, 0).setOrigin(0).setDepth(0.6).setBlendMode(Phaser.BlendModes.ADD);
    const flicker = () => {
      this.time.delayedCall(9000 + Math.random() * 14000, () => {
        this.tweens.add({ targets: this.tube, alpha: { from: 0.0, to: 0.06 }, duration: 60, yoyo: true, repeat: 2 + Math.floor(Math.random() * 3), onComplete: flicker });
      });
    };
    flicker();

    // someone at the back throws a paper plane across the room every so often
    const plane = () => {
      this.time.delayedCall(7000 + Math.random() * 9000, () => {
        const fromLeft = Math.random() < 0.5;
        const a = project(fromLeft ? -2.6 : 2.6, 1.6, 5.2), b = project(fromLeft ? 1.2 : -1.2, 1.2, 1.4);
        const img = this.add.image(a.x, a.y, 'plane').setDepth(4).setScale(a.s / 900).setFlipX(!fromLeft);
        const sh = this.add.image(a.x, project(0, 0, 5.2).y, 'plane').setDepth(0.7).setTintFill(0x000000).setAlpha(0.12).setScale(a.s / 900, a.s / 2600);
        const t = { v: 0 };
        this.tweens.add({
          targets: t, v: 1, duration: 2400, ease: 'Sine.in',
          onUpdate: () => {
            const v = t.v;
            const X = Phaser.Math.Linear(fromLeft ? -2.6 : 2.6, fromLeft ? 1.2 : -1.2, v);
            const Z = Phaser.Math.Linear(5.2, 1.4, v);
            const Y = 1.6 - 0.4 * v + Math.sin(v * 9) * 0.06;
            const p = project(X, Y, Z), f = project(X, 0, Z);
            img.setPosition(p.x, p.y).setScale(p.s / 900).setRotation((fromLeft ? 0.25 : -0.25) + Math.sin(v * 9) * 0.15);
            sh.setPosition(f.x, f.y).setScale(p.s / 900, p.s / 2600);
          },
          onComplete: () => { img.destroy(); sh.destroy(); plane(); },
        });
        void b;
      });
    };
    plane();

    this.setPen(settings.get().selectedPen);
    this.unsub = settings.subscribe(() => {
      if (!this.sys?.game || !this.sys.isActive()) return;
      if (settings.get().selectedPen !== this.penId) this.setPen(settings.get().selectedPen);
    });
    this.events.once('destroy', () => this.unsub?.());

    // dust motes drifting through the sunbeams
    const low = settings.get().quality === 'low';
    this.add.particles(0, 0, 'dot', {
      x: { min: 300, max: 1500 },
      y: { min: 120, max: 760 },
      lifespan: 9000,
      speedX: { min: -8, max: 4 },
      speedY: { min: -4, max: 6 },
      scale: { min: 0.05, max: 0.16 },
      alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.65 },
      frequency: low ? 500 : 150,
      blendMode: 'ADD',
      tint: 0xffe2b0,
    }).setDepth(6);

    this.scale.on('resize', this.layout, this);
    this.layout();
    this.events.once('shutdown', () => {
      this.unsub?.();
      this.scale.off('resize', this.layout, this);
    });
  }

  /** The selected pen lying on our desk, foreshortened onto the desk plane. */
  private setPen(id: string) {
    this.penId = id;
    const spec = penById(id);
    const key = ensurePenTexture(this, spec);
    this.penBox?.destroy();
    const yT = 0.74, Z = 0.98;
    const p = project(0.1, yT, Z);
    const k = ((CAM.h - yT) / Z) * 1.15;
    const box = this.add.container(p.x, p.y).setDepth(2);
    box.setScale(1, k);
    const s = 2.0 / PEN_TEX_SCALE;
    const rot = -0.22;
    const shadow = this.add.image(10, 16, key).setTintFill(0x140802).setAlpha(0.45).setScale(s).setRotation(rot);
    const pen = this.add.image(0, 0, key).setScale(s).setRotation(rot);
    box.add([shadow, pen]);
    this.penBox = box;
    box.y -= 50;
    box.alpha = 0;
    this.tweens.add({ targets: box, y: p.y, alpha: 1, duration: 420, ease: 'Back.out' });
  }

  private layout() {
    const { width, height } = this.scale;
    const z = Math.max(width / 1600, height / 900);
    const cam = this.cameras.main;
    cam.setZoom(z);
    cam.centerOn(800, 450);
  }

  update(t: number, dt: number) {
    // wall clock: real time, ticking second hand
    const ck = MENU_CLOCK();
    const now = istNow();
    const sec = now.s, min = now.m + sec / 60, hr = (now.h % 12) + min / 60;
    if (now.date !== this.dateStr) {
      this.dateStr = now.date;
      this.boardDate.setText([`Date: ${now.date}`, `Day: ${now.day}`, 'Strength: 42', 'Present: 39']);
    }
    const hand = (frac: number, len: number, w: number, col: number) => {
      const a = frac * Math.PI * 2 - Math.PI / 2;
      this.clock.lineStyle(w, col, 1).lineBetween(ck.x, ck.y, ck.x + Math.cos(a) * len, ck.y + Math.sin(a) * len);
    };
    this.clock.clear();
    hand(hr / 12, 9, 2.4, 0x222222);
    hand(min / 60, 14, 1.6, 0x222222);
    hand(sec / 60, 15, 1, 0xc0392b);
    this.clock.fillStyle(0x222222, 1).fillCircle(ck.x, ck.y, 1.8);

    for (const d of this.dapples) {
      const w = t * 0.001 * d.sp + d.ph;
      d.img.setPosition(d.bx + Math.sin(w) * 10, d.by + Math.cos(w * 0.7) * 5).setAlpha(0.14 + 0.16 * (0.5 + 0.5 * Math.sin(w * 1.3)));
    }

    // long-rod ceiling fans seen from below in perspective
    this.fanAngle += dt * 0.012;
    const g = this.fan;
    g.clear();
    for (const f of MENU_FANS) {
      const hub = project(f.X, f.Y, f.Z);
      const top = project(f.X, 3.3, f.Z);
      g.lineStyle(Math.max(2, 0.03 * hub.s), 0x4a4a44, 1).lineBetween(top.x, top.y, hub.x, hub.y);
      const R = f.R * hub.s;
      const squash = ((f.Y - CAM.h) / f.Z) * 1.0; // view angle from below
      g.fillStyle(0x3a352d, 0.1).fillEllipse(hub.x, hub.y + 3, R * 2.05, R * 2.05 * squash);
      for (let i = 0; i < 3; i++) {
        const a = this.fanAngle + (i * Math.PI * 2) / 3 + f.X;
        const pts = [0, 0.1].flatMap((da, j) => {
          const aa = a + da;
          const r0 = R * 0.14, r1 = R;
          const p0 = new Phaser.Math.Vector2(hub.x + Math.cos(aa) * r0, hub.y + 4 + Math.sin(aa) * r0 * squash);
          const p1 = new Phaser.Math.Vector2(hub.x + Math.cos(aa) * r1, hub.y + 4 + Math.sin(aa) * r1 * squash + 2);
          return j === 0 ? [p0, p1] : [p1, p0];
        });
        g.fillStyle(Math.sin(a) > 0 ? 0x7a5a3a : 0x5f452c, 0.95).fillPoints(pts, true);
      }
      g.fillStyle(0x5a554c, 1).fillEllipse(hub.x, hub.y + 2, R * 0.34, R * 0.34 * Math.max(0.35, squash * 1.6));
      g.fillStyle(0x86817a, 1).fillEllipse(hub.x, hub.y - 1, R * 0.26, R * 0.12);
    }
  }
}
