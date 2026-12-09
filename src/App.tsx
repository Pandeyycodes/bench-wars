import { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from './audio/AudioManager';
import type { MatchConfig, Mode } from './game/bus';
import { GameController } from './game/PhaserGame';
import { Collection } from './ui/screens/Collection';
import { GameHUD } from './ui/screens/GameHUD';
import { MainMenu, type Screen } from './ui/screens/MainMenu';
import { Levels } from './ui/screens/Levels';
import { Multiplayer } from './ui/screens/Multiplayer';
import { PenSelect } from './ui/screens/PenSelect';
import { SettingsScreen } from './ui/screens/Settings';

function usePortraitPhone() {
  const q = '(orientation: portrait) and (max-width: 900px)';
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const f = () => setM(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  return m;
}

export default function App() {
  const stageRef = useRef<HTMLDivElement>(null);
  const ctl = useRef<GameController | null>(null);
  const [screen, setScreen] = useState<Screen>('menu');
  const [selectMode, setSelectMode] = useState<Mode>('vs-ai');
  const lastCfg = useRef<MatchConfig | null>(null);
  const [cfgState, setCfgState] = useState<MatchConfig | null>(null);
  const portrait = usePortraitPhone();

  useEffect(() => {
    ctl.current = new GameController(stageRef.current!);
    // synthesise audio in the background once the first frame is up
    const t = setTimeout(() => audio.build(), 400);
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      ctl.current?.destroy();
      ctl.current = null;
    };
  }, []);

  const go = useCallback((s: Screen) => {
    audio.play('whoosh');
    if (s === 'select-play') setSelectMode('vs-ai');
    if (s === 'select-practice') setSelectMode('practice');
    if (s !== 'game') ctl.current?.showMenu();
    setScreen(s);
  }, []);

  const startMatch = useCallback((cfg: MatchConfig) => {
    lastCfg.current = cfg;
    setCfgState(cfg);
    audio.unlock();
    audio.playBell();
    ctl.current?.startMatch(cfg);
    setScreen('game');
  }, []);

  const inMenuLayer = screen !== 'game';

  return (
    <>
      <div className="stage" ref={stageRef} />
      <div className="vignette" />
      {inMenuLayer && screen !== 'menu' && <div className="scrim" />}
      <div className="ui-layer">
        {screen === 'menu' && <MainMenu go={go} />}
        {screen === 'levels' && <Levels onBack={() => go('menu')} onQuick={() => go('select-play')} onStart={startMatch} />}
        {(screen === 'select-play' || screen === 'select-practice') && (
          <PenSelect mode={selectMode} onBack={() => go(selectMode === 'practice' ? 'menu' : 'levels')} onStart={startMatch} />
        )}
        {screen === 'multiplayer' && <Multiplayer onBack={() => go('menu')} onStart={startMatch} />}
        {screen === 'collection' && <Collection onBack={() => go('menu')} />}
        {screen === 'settings' && <SettingsScreen onBack={() => go('menu')} />}
        {screen === 'game' && (
          <GameHUD
            cfg={cfgState}
            onNextLevel={(c) => startMatch(c)}
            onLevels={() => go('levels')}
            onRestart={() => lastCfg.current && startMatch(lastCfg.current)}
            onQuit={() => go('menu')}
            onChangePen={() => go(lastCfg.current?.mode === 'practice' ? 'select-practice' : lastCfg.current?.mode === 'local' ? 'multiplayer' : lastCfg.current?.levelId ? 'levels' : 'select-play')}
            onPause={(p) => ctl.current?.setPaused(p)}
          />
        )}
      </div>
      {screen === 'game' && portrait && (
        <div className="rotate">
          <div className="phone" />
          <h2>Rotate your phone</h2>
          <p>Turn your phone sideways — the bench needs the whole width.</p>
        </div>
      )}
    </>
  );
}
