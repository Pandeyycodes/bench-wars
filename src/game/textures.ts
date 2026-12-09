import type Phaser from 'phaser';
import { drawPen } from '../art/penArt';
import * as A from '../art/deskArt';
import type { PenSpec } from '../data/pens';
import { settings } from '../store/settings';

export const PEN_TEX_SCALE = 3;
export const DESK_TEX_SCALE = () => (settings.get().quality === 'high' ? 1.6 : 1);

function add(scene: Phaser.Scene, key: string, make: () => HTMLCanvasElement) {
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, make());
}

export function ensurePenTexture(scene: Phaser.Scene, spec: PenSpec): string {
  const key = `pen-${spec.id}`;
  add(scene, key, () => drawPen(spec, PEN_TEX_SCALE));
  return key;
}

export function ensureFightTextures(scene: Phaser.Scene) {
  add(scene, 'desk', () => A.drawDeskTop(DESK_TEX_SCALE()));
  add(scene, 'floor', A.drawFloorTile);
  add(scene, 'seatOurs', () => A.drawSeat(A.DESK.w + 10, 120, 21));
  add(scene, 'seatFront', () => A.drawSeat(A.DESK.w + 10, 120, 33));
  add(scene, 'ruler', A.drawRuler);
  add(scene, 'tapeball', A.drawTapeBall);
  add(scene, 'chalk', A.drawChalk);
  add(scene, 'dot', () => A.drawSoftDot(32));
  add(scene, 'spark', () => A.drawSoftDot(24, '255,255,255'));
  add(scene, 'dust', () => A.drawSoftDot(32, '200,180,150'));
  add(scene, 'winlight', () => A.drawWindowLight(560, 380));
  add(scene, 'fanshadow', drawFanShadow);
  add(scene, 'plane', A.drawPlane);
}

export function ensureMenuTextures(scene: Phaser.Scene) {
  add(scene, 'classroom', A.drawClassroom);
  add(scene, 'beams', A.drawMenuBeams);
  add(scene, 'plane', A.drawPlane);
  add(scene, 'dot', () => A.drawSoftDot(32));
}

function drawFanShadow(): HTMLCanvasElement {
  const s = 900;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.translate(s / 2, s / 2);
  ctx.filter = 'blur(18px)';
  ctx.fillStyle = 'rgba(0,0,0,1)';
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 3);
    ctx.beginPath();
    ctx.moveTo(40, -26);
    ctx.lineTo(400, -46);
    ctx.quadraticCurveTo(420, 0, 400, 46);
    ctx.lineTo(40, 26);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 60, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

