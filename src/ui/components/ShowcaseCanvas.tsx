import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { drawPen } from '../../art/penArt';
import { drawWood } from '../../art/deskArt';
import { audio } from '../../audio/AudioManager';
import { penPhysics, type PenSpec } from '../../data/pens';
import { computeShot } from '../../game/physics';

export interface ShowcaseHandle {
  testFlick: () => void;
}

const penCache = new Map<string, HTMLCanvasElement>();
const getPen = (p: PenSpec) => {
  let c = penCache.get(p.id);
  if (!c) {
    c = drawPen(p, 4);
    penCache.set(p.id, c);
  }
  return c;
};

const DESK_W = 1140; // same scale as the real match bench
const PX_PER_CM = 15.5; // a ~14 cm pen is ~218 px

/**
 * Large pen preview: drag to rotate, and a TEST FLICK that runs the pen's real
 * physics numbers on a bench strip (same formulas as the match).
 */
export const ShowcaseCanvas = forwardRef<ShowcaseHandle, { pen: PenSpec; onBusy?: (b: boolean) => void }>(function ShowcaseCanvas({ pen, onBusy }, ref) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const penRef = useRef(pen);
  const [readout, setReadout] = useState<string | null>(null);
  const s = useRef({
    mode: 'inspect' as 'inspect' | 'test',
    angle: -0.12,
    angVel: 0.004,
    drag: null as null | { x: number; last: number },
    zoom: 1, // 1 = inspect scale, 0 = bench scale
    // test-flick state (bench units)
    x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0, travelled: 0, turns: 0,
    t: 0, phase: 'idle' as 'idle' | 'finger' | 'slide' | 'fall' | 'rest' | 'return',
    fall: 0,
    wood: null as HTMLCanvasElement | null,
    woodKey: '',
    drop: 0,
  });

  useEffect(() => {
    penRef.current = pen;
    const st = s.current;
    st.mode = 'inspect';
    st.phase = 'idle';
    st.zoom = 1;
    st.drop = 1;
    st.angVel = 0.02;
    setReadout(null);
    onBusy?.(false);
    audio.stopMotion();
  }, [pen, onBusy]);

  useImperativeHandle(ref, () => ({
    testFlick() {
      const st = s.current;
      if (st.mode === 'test' && st.phase !== 'rest') return;
      const p = penRef.current;
      st.mode = 'test';
      st.phase = 'finger';
      st.t = 0;
      st.x = DESK_W * 0.14;
      st.y = 0;
      st.a = Math.PI / 2 + 0.05;
      st.vx = st.vy = st.w = 0;
      st.travelled = 0;
      st.turns = 0;
      st.fall = 0;
      setReadout(`Testing ${p.name}…`);
      onBusy?.(true);
    },
  }));

  useEffect(() => {
    const canvas = cv.current!;
    const ctx = canvas.getContext('2d')!;
    let raf = 0;
    let last = performance.now();

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(50, now - last);
      last = now;
      const st = s.current;
      const p = penRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
      if (!W || !H) return;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      const key = `${W}x${H}`;
      if (st.woodKey !== key) {
        const wc = document.createElement('canvas');
        wc.width = W;
        wc.height = H;
        drawWood(wc.getContext('2d')!, W, H, 4321, 1);
        st.wood = wc;
        st.woodKey = key;
      }

      // ---- simulate ----
      const steps = dt / (1000 / 60);
      st.zoom += ((st.mode === 'inspect' ? 1 : 0) - st.zoom) * Math.min(1, 0.12 * steps);
      st.drop += (0 - st.drop) * Math.min(1, 0.18 * steps);
      if (st.mode === 'inspect') {
        if (!st.drag) {
          st.angle += st.angVel * steps;
          st.angVel += (0.0035 - st.angVel) * 0.02 * steps;
        }
      } else {
        const ph = penPhysics(p);
        st.t += dt;
        if (st.phase === 'finger' && st.t > 420) {
          const contact = { x: st.x + Math.cos(st.a) * p.length * 0.32, y: st.y + Math.sin(st.a) * p.length * 0.32 };
          const shot = computeShot(p, { x: st.x, y: st.y }, st.a, contact, { x: 1, y: -0.08 }, 0.8);
          st.vx = shot.vx;
          st.vy = shot.vy;
          st.w = shot.w;
          st.phase = 'slide';
          audio.play('flick', { volume: 0.9 });
        }
        if (st.phase === 'slide') {
          for (let k = 0; k < Math.round(steps * 2); k++) {
            const f = 1 - ph.frictionAir * 0.5;
            st.x += st.vx * 0.5;
            st.y += st.vy * 0.5;
            st.a += st.w * 0.5;
            st.travelled += Math.hypot(st.vx, st.vy) * 0.5;
            st.turns += Math.abs(st.w * 0.5) / (Math.PI * 2);
            st.vx *= f;
            st.vy *= f;
            st.w *= f;
          }
          audio.motion(Math.hypot(st.vx, st.vy) / 22, Math.abs(st.w) / 0.35);
          if (st.x > DESK_W * 0.97) {
            st.phase = 'fall';
            st.fall = 0;
            audio.stopMotion();
            audio.play('fall');
          } else if (Math.hypot(st.vx, st.vy) < 0.06 && Math.abs(st.w) < 0.003) {
            st.phase = 'rest';
            audio.stopMotion();
            audio.play('tap', { volume: 0.4 });
            setReadout(`Slid ${(st.travelled / PX_PER_CM).toFixed(0)} cm · ${st.turns.toFixed(1)} spins`);
            onBusy?.(false);
          }
        }
        if (st.phase === 'fall') {
          st.fall += dt / 600;
          st.x += st.vx * steps * 0.6;
          st.a += st.w * steps;
          if (st.fall >= 1) {
            st.phase = 'rest';
            setReadout(`Flew off the bench! ${(st.travelled / PX_PER_CM).toFixed(0)}+ cm`);
            onBusy?.(false);
          }
        }
      }

      // ---- draw ----
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(st.wood!, 0, 0);
      const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.7);
      vg.addColorStop(0, 'rgba(255,220,160,0.12)');
      vg.addColorStop(1, 'rgba(20,8,0,0.55)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);

      const img = getPen(p);
      const benchScale = W / DESK_W;
      // fit the pen at its current rotation: big when lying flat, shrinks only as it turns upright
      const ca = Math.abs(Math.cos(st.angle)), sa = Math.abs(Math.sin(st.angle));
      const inspectScale = Math.min((W * 0.86) / (p.length * ca + p.width * 3 * sa), (H * 0.8) / (p.length * sa + p.width * 3 * ca));
      const scale = benchScale + (inspectScale - benchScale) * st.zoom;

      // bench edge for test mode
      if (st.zoom < 0.98) {
        const ex = DESK_W * 0.97 * benchScale;
        ctx.globalAlpha = 1 - st.zoom;
        ctx.fillStyle = '#3b3630';
        ctx.fillRect(ex, 0, W - ex, H);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(ex, 0, 6 * dpr, H);
        ctx.fillStyle = 'rgba(255,246,220,0.75)';
        ctx.font = `${13 * dpr}px "Kalam", cursive`;
        ctx.save();
        ctx.translate(ex + 16 * dpr, H / 2);
        ctx.rotate(Math.PI / 2);
        ctx.textAlign = 'center';
        ctx.fillText('bench edge', 0, 0);
        ctx.restore();
        // ruler marks every 10 cm
        ctx.fillStyle = 'rgba(255,246,220,0.35)';
        for (let cm = 0; cm * PX_PER_CM < DESK_W; cm += 10) {
          const x = (DESK_W * 0.14 + cm * PX_PER_CM) * benchScale;
          ctx.fillRect(x, H - 14 * dpr, 1.5 * dpr, cm % 50 === 0 ? 12 * dpr : 6 * dpr);
        }
        ctx.globalAlpha = 1;
      }

      let px: number, py: number, pa: number, ps = scale;
      if (st.mode === 'inspect') {
        px = W / 2;
        py = H / 2 - st.drop * H * 0.3;
        pa = st.angle;
      } else {
        const ix = W / 2, iy = H / 2;
        const bx = st.x * benchScale, by = H / 2 + st.y * benchScale;
        px = bx + (ix - bx) * st.zoom;
        py = by + (iy - by) * st.zoom;
        pa = st.a + (st.angle - st.a) * st.zoom;
        if (st.phase === 'fall') ps *= 1 - st.fall * 0.25;
      }
      const drawW = (img.width / 4) * ps;
      const drawH = (img.height / 4) * ps;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(pa);
      ctx.globalAlpha = st.phase === 'fall' ? 1 - st.fall : 1;
      const lift = st.mode === 'inspect' ? 1 : 0.4;
      ctx.shadowColor = 'rgba(20,8,0,0.55)';
      ctx.shadowBlur = 10 * dpr * lift;
      ctx.shadowOffsetX = Math.cos(-pa) * 8 * dpr * lift - Math.sin(-pa) * 10 * dpr * lift;
      ctx.shadowOffsetY = Math.sin(-pa) * 8 * dpr * lift + Math.cos(-pa) * 10 * dpr * lift;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      // finger flick animation
      if (st.mode === 'test' && (st.phase === 'finger' || (st.phase === 'slide' && st.t < 650))) {
        const contactX = (st.x + Math.cos(st.a) * p.length * 0.32) * benchScale;
        const contactY = H / 2 + (st.y + Math.sin(st.a) * p.length * 0.32) * benchScale;
        const k = st.phase === 'finger' ? Math.min(1, st.t / 380) : 1 + (st.t - 420) / 120;
        const back = st.phase === 'finger' ? (1 - k) * 60 : -Math.min(30, (k - 1) * 30);
        const fx = contactX - 30 * dpr - back * dpr;
        ctx.save();
        ctx.translate(fx, contactY);
        ctx.globalAlpha = st.phase === 'slide' ? Math.max(0, 1 - (st.t - 420) / 230) : Math.min(1, k * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.roundRect(-70 * dpr + 6 * dpr, -18 * dpr + 8 * dpr, 90 * dpr, 36 * dpr, 18 * dpr);
        ctx.fill();
        ctx.fillStyle = '#c98b62';
        ctx.beginPath();
        ctx.roundRect(-70 * dpr, -18 * dpr, 90 * dpr, 36 * dpr, 18 * dpr);
        ctx.fill();
        ctx.fillStyle = '#f0c7ab';
        ctx.beginPath();
        ctx.roundRect(-6 * dpr, -11 * dpr, 22 * dpr, 22 * dpr, 8 * dpr);
        ctx.fill();
        ctx.restore();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      audio.stopMotion();
    };
  }, []);

  const onDown = (e: React.PointerEvent) => {
    const st = s.current;
    if (st.mode === 'test') {
      if (st.phase !== 'rest') return;
      st.mode = 'inspect';
      setReadout(null);
    }
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    st.drag = { x: e.clientX, last: 0 };
  };
  const onMove = (e: React.PointerEvent) => {
    const st = s.current;
    if (!st.drag) return;
    const dx = e.clientX - st.drag.x;
    st.drag.x = e.clientX;
    st.angle += dx * 0.012;
    st.drag.last = dx * 0.012;
  };
  const onUp = () => {
    const st = s.current;
    if (!st.drag) return;
    st.angVel = Math.max(-0.25, Math.min(0.25, st.drag.last));
    st.drag = null;
  };

  return (
    <div className="showcase" ref={wrap} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <canvas ref={cv} />
      {readout && <div className="readout">{readout}</div>}
      <div className="hint">Drag to rotate</div>
    </div>
  );
});
