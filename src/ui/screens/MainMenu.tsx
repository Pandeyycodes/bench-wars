import { useEffect, useState } from 'react';
import { audio } from '../../audio/AudioManager';
import { penById } from '../../data/pens';
import { useSettings } from '../../store/settings';
import { Button, fullscreenSupported, IconButton, Icons, MuteButton, PenImg, toggleFullscreen } from '../components/common';

export type Screen = 'menu' | 'levels' | 'multiplayer' | 'select-play' | 'select-practice' | 'game' | 'collection' | 'settings';

export function MainMenu({ go }: { go: (s: Screen) => void }) {
  const s = useSettings();
  const pen = penById(s.selectedPen);
  const [unlocked, setUnlocked] = useState(audio.isUnlocked);

  useEffect(() => {
    if (unlocked) return;
    const t = setInterval(() => audio.isUnlocked && setUnlocked(true), 300);
    return () => clearInterval(t);
  }, [unlocked]);

  return (
    <>
      <div className="menu">
        <div className="logo">
          <div className="logo-title">
            BENCH<br />
            <span className="war">WARS</span>
          </div>
          <div className="logo-sub">The Indian Pen Fight</div>
        </div>
        <div className="menu-buttons">
          <Button variant="primary" tilt={-1} onClick={() => go('levels')}>▶&nbsp; Play Now</Button>
          <Button tilt={0.8} onClick={() => go('multiplayer')}>Multiplayer (2–4)</Button>
          <Button tilt={-0.4} onClick={() => go('select-practice')}>Practice Mode</Button>
          <Button tilt={-0.6} onClick={() => go('collection')}>Pen Collection</Button>
          <Button tilt={0.9} onClick={() => go('settings')}>Settings</Button>
        </div>
        <button className="menu-pen" onClick={() => go('collection')} style={{ border: 'none', cursor: 'pointer' }}>
          <PenImg pen={pen} />
          <span>Your pen: <b>{pen.name}</b></span>
        </button>
      </div>
      <div className="corner">
        {fullscreenSupported() && <IconButton label="Fullscreen" onClick={toggleFullscreen}>{Icons.fullscreen}</IconButton>}
        <MuteButton />
      </div>
      {!unlocked && <div className="tap-hint">🔊 Tap anywhere to hear the classroom</div>}
      <div className="version">prototype v0.1</div>
    </>
  );
}
