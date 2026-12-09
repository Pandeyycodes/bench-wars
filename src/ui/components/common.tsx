import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { audio } from '../../audio/AudioManager';
import { penImageURL } from '../../art/penArt';
import { PENS, penGrams, type PenSpec } from '../../data/pens';
import { progress, useProgress } from '../../store/progress';
import { settings, useSettings } from '../../store/settings';

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'paper'; small?: boolean; tilt?: number };

export function Button({ variant = 'paper', small, tilt = 0, className = '', onClick, style, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      className={`btn ${variant !== 'paper' ? variant : ''} ${small ? 'small' : ''} ${className}`}
      style={{ ...style, ['--rot' as string]: `${tilt}deg` }}
      onClick={(e) => {
        audio.unlock();
        audio.play('click');
        onClick?.(e);
      }}
    />
  );
}

export function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      className="icon-btn"
      aria-label={label}
      title={label}
      onClick={() => {
        audio.unlock();
        audio.play('click');
        onClick();
      }}
    >
      {children}
    </button>
  );
}

const sv = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, viewBox: '0 0 24 24' };
export const Icons = {
  soundOn: (
    <svg {...sv}><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>
  ),
  soundOff: (
    <svg {...sv}><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M17 9l5 6M22 9l-5 6" /></svg>
  ),
  restart: (
    <svg {...sv}><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4.5h4.5" /></svg>
  ),
  home: (
    <svg {...sv}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /></svg>
  ),
  back: (
    <svg {...sv}><path d="M15 5l-7 7 7 7" /></svg>
  ),
  fullscreen: (
    <svg {...sv}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
  ),
  pause: (
    <svg {...sv}><path d="M9 5v14M15 5v14" /></svg>
  ),
};

export function MuteButton() {
  const s = useSettings();
  return (
    <IconButton label={s.muted ? 'Unmute' : 'Mute'} onClick={() => settings.set({ muted: !s.muted })}>
      {s.muted ? Icons.soundOff : Icons.soundOn}
    </IconButton>
  );
}

export function toggleFullscreen() {
  const d = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  if (document.fullscreenElement || d.webkitFullscreenElement) {
    (document.exitFullscreen?.bind(document) ?? d.webkitExitFullscreen)?.();
  } else {
    const p = el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.();
    // lock to landscape on Android when possible
    Promise.resolve(p)
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
      .catch(() => undefined);
  }
}

export const fullscreenSupported = () =>
  !!(document.documentElement.requestFullscreen || (document.documentElement as HTMLElement & { webkitRequestFullscreen?: unknown }).webkitRequestFullscreen);

export function PenImg({ pen, style, className }: { pen: PenSpec; style?: React.CSSProperties; className?: string }) {
  return <img src={penImageURL(pen)} alt={pen.name} style={style} className={className} draggable={false} />;
}

export function StatBars({ pen }: { pen: PenSpec }) {
  const rows: [string, number][] = [
    ['Weight', pen.stats.weight],
    ['Flick power', pen.stats.power],
    ['Stability', pen.stats.stability],
    ['Accuracy', pen.stats.accuracy],
  ];
  const w = pen.stats.weight;
  const feel = w >= 8 ? 'Heavy hitter — slow off the finger, hard to push off' : w <= 3 ? 'Featherweight — flies far, but gets knocked away easily' : w >= 6 ? 'Solid — hits harder than it travels' : 'Balanced — goes where you flick it';
  return (
    <div className="stats">
      {rows.map(([k, v]) => (
        <FragmentRow key={k} k={k} v={v} />
      ))}
      <span className="stat-feel">≈ {penGrams(pen)} g · {feel}</span>
    </div>
  );
}

function FragmentRow({ k, v }: { k: string; v: number }) {
  return (
    <>
      <span>{k}</span>
      <div className="stat-bar"><i style={{ width: `${v * 10}%` }} /></div>
      <span className="v">{v}/10</span>
    </>
  );
}

export function PenGrid({ selected, equipped, onPick, showLocks }: { selected: string; equipped?: string; onPick: (id: string) => void; showLocks?: boolean }) {
  useProgress();
  return (
    <div className="pen-grid">
      {PENS.map((p, i) => {
        const locked = showLocks && !progress.penUnlocked(p.id);
        const by = locked ? progress.unlockedBy(p.id) : undefined;
        return (
        <button
          key={p.id}
          className={`pen-card ${selected === p.id ? 'active' : ''} ${locked ? 'locked' : ''}`}
          onClick={() => {
            audio.unlock();
            audio.play('click', { rate: 1.1 });
            onPick(p.id);
          }}
        >
          <span className="num">#{String(i + 1).padStart(2, '0')}</span>
          {equipped === p.id && <span className="badge">YOURS</span>}
          {locked && <span className="lock">🔒</span>}
          <div className="pen-img-wrap"><PenImg pen={p} /></div>
          <span className="nm">{p.name}{by && <span className="hint"><br />Beat {by.name}</span>}</span>
        </button>
        );
      })}
    </div>
  );
}

export function Seg<T extends string | number>({ value, options, onChange, paper }: { value: T; options: [T, string][]; onChange: (v: T) => void; paper?: boolean }) {
  return (
    <div className={paper ? 'paper-seg' : 'seg'}>
      {options.map(([v, l]) => (
        <button
          key={String(v)}
          className={v === value ? 'on' : ''}
          onClick={() => {
            audio.play('click');
            onChange(v);
          }}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
