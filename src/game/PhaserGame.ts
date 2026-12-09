import Phaser from 'phaser';
import { settings } from '../store/settings';
import type { MatchConfig } from './bus';
import { FightScene } from './scenes/FightScene';
import { MenuScene } from './scenes/MenuScene';

/**
 * Owns the single Phaser instance. React only talks to the engine through
 * this controller and the event bus.
 */
export class GameController {
  private game: Phaser.Game;
  private parent: HTMLElement;
  private ro: ResizeObserver;

  constructor(parent: HTMLElement) {
    this.parent = parent;
    const dpr = this.dpr();
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      backgroundColor: '#2b1d14',
      width: Math.round(parent.clientWidth * dpr),
      height: Math.round(parent.clientHeight * dpr),
      scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
      render: { antialias: true, powerPreference: 'high-performance' },
      input: { activePointers: 2 },
      fps: { target: 60, smoothStep: true },
      audio: { noAudio: true }, // all audio goes through Howler
      banner: false,
      scene: [MenuScene, FightScene],
    });
    this.game.registry.set('dpr', dpr);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(parent);
    window.addEventListener('orientationchange', this.resize);
  }

  private dpr() {
    const cap = settings.get().quality === 'high' ? 2 : 1.25;
    return Math.min(window.devicePixelRatio || 1, cap);
  }

  private resize = () => {
    const dpr = this.dpr();
    const w = Math.max(1, Math.round(this.parent.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.parent.clientHeight * dpr));
    this.game.registry.set('dpr', dpr);
    this.game.scale.setZoom(1 / dpr);
    this.game.scale.resize(w, h);
    const c = this.game.canvas;
    c.style.width = '100%';
    c.style.height = '100%';
    this.game.scale.updateBounds();
  };

  showMenu() {
    const sm = this.game.scene;
    if (sm.isActive('fight') || sm.isPaused('fight')) sm.stop('fight');
    if (!sm.isActive('menu')) sm.start('menu');
  }

  startMatch(cfg: MatchConfig) {
    const sm = this.game.scene;
    if (sm.isActive('menu')) sm.stop('menu');
    if (sm.isActive('fight') || sm.isPaused('fight')) sm.stop('fight');
    sm.start('fight', cfg);
  }

  setPaused(p: boolean) {
    const sm = this.game.scene;
    if (!sm.isActive('fight') && !sm.isPaused('fight')) return;
    if (p) sm.pause('fight');
    else sm.resume('fight');
  }

  destroy() {
    this.ro.disconnect();
    window.removeEventListener('orientationchange', this.resize);
    this.game.destroy(true);
  }
}
