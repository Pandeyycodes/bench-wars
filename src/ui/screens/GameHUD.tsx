import { useEffect, useRef, useState } from 'react';
import { LEVELS, levelById, starsFor } from '../../data/levels';
import { progress } from '../../store/progress';
import { penById } from '../../data/pens';
import { PLAYER_COLORS, PLAYER_INK } from '../../data/players';
import { bus, type MatchConfig, type MatchState } from '../../game/bus';
import { Button, IconButton, Icons, MuteButton, PenImg } from '../components/common';

const CPU_WIN = ['Ha! Too easy.', 'Pick up your pen, yaar!', 'That’s how it’s done!', 'This bench is mine!', 'Floor pe gaya!', 'Practice more, okay?'];
const CPU_LOSE = ['Arre! Lucky shot.', 'Wait — that didn’t count!', 'Okay okay, nice one.', 'My hand slipped!', 'Rematch after this!', 'Hmm… not bad.'];
const BOSS_WIN = ['Nobody beats the king.', 'Did you really think…?', 'Om never misses.', 'Next.'];
const BOSS_LOSE = ['…Impossible.', 'Okay. Now I’m serious.', 'You got lucky. Once.', 'Hmm. Respect.'];

function Pips({ n, of }: { n: number; of: number }) {
  return (
    <div className="pips">
      {Array.from({ length: of }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}
    </div>
  );
}

export function GameHUD({ cfg, onNextLevel, onLevels, onRestart, onQuit, onChangePen, onPause }: {
  cfg: MatchConfig | null; onNextLevel: (c: MatchConfig) => void; onLevels: () => void;
  onRestart: () => void; onQuit: () => void; onChangePen: () => void; onPause: (p: boolean) => void;
}) {
  const level = cfg?.levelId ? levelById(cfg.levelId) : undefined;
  const [result, setResult] = useState<{ stars: number; newPen: boolean } | null>(null);
  const recorded = useRef(false);
  const [intro, setIntro] = useState(!!level);
  const [say, setSay] = useState<{ text: string; mine: boolean; k: number } | null>(null);
  const lastScores = useRef<[number, number]>([0, 0]);
  useEffect(() => {
    setIntro(!!level);
    if (!level) return;
    const t = setTimeout(() => setIntro(false), 2600);
    return () => clearTimeout(t);
  }, [level, cfg]);
  const [st, setSt] = useState<MatchState | null>(null);
  const [power, setPower] = useState(-1);
  const [paused, setPausedState] = useState(false);
  const setPaused = (p: boolean) => {
    setPausedState(p);
    onPause(p);
  };
  const [firstShot, setFirstShot] = useState(true);

  useEffect(() => {
    const a = bus.on('match', (m) => {
      setSt(m);
      // the opponent reacts to every knock-out
      const [a0, b0] = lastScores.current;
      if (level && m.mode === 'vs-ai') {
        const boss = level.id === LEVELS[LEVELS.length - 1].id;
        const pick = (xs: string[]) => xs[Math.floor(Math.random() * xs.length)];
        if (m.scores[1] > b0) setSay({ k: Date.now(), mine: false, text: pick(boss ? BOSS_WIN : CPU_WIN) });
        else if (m.scores[0] > a0) setSay({ k: Date.now(), mine: true, text: pick(boss ? BOSS_LOSE : CPU_LOSE) });
      }
      lastScores.current = [m.scores[0], m.scores[1]];
      if (m.phase !== 'match-over') {
        recorded.current = false;
        setResult(null);
      } else if (!recorded.current && level) {
        recorded.current = true;
        if (m.winner === 0) {
          const stars = starsFor(level, m.shots);
          setResult({ stars, ...progress.recordWin(level.id, stars) });
        } else setResult({ stars: 0, newPen: false });
      }
      if (m.phase === 'moving' && m.turn === 0) setFirstShot(false);
    });
    const b = bus.on('power', setPower);
    return () => {
      a();
      b();
    };
  }, [level]);

  if (!st) return null;
  const practice = st.mode === 'practice';
  const local = st.mode === 'local';
  const p1 = penById(st.pens[0]);
  const p2 = penById(st.pens[1]);
  const myTurn = st.turn === 0 && (st.phase === 'aim' || practice);

  let turnText = '';
  if (st.phase === 'aim') turnText = practice ? 'Your flick' : local ? `${st.names[st.turn]}'s turn — drag back & release` : 'Your turn — drag back & release';
  else if (st.phase === 'ai') turnText = `${level ? level.name : 'CPU'} is aiming…`;
  else if (st.phase === 'moving') turnText = 'Pens in motion…';
  else if (st.phase === 'intro') turnText = 'Get ready…';

  return (
    <>
      <div className={`hud-top ${local ? 'mp' : ''}`}>
        {local ? (
          <div className="mp-cards">
            {st.pens.map((id, i) => {
              const pen = penById(id);
              return (
                <div key={i} className={`player-card mini ${st.turn === i && st.phase === 'aim' ? 'on' : ''} ${st.out[i] ? 'out' : ''}`} style={{ ['--pc' as string]: PLAYER_COLORS[i] }}>
                  <div>
                    <div className="who">{st.names[i]}</div>
                    <Pips n={st.scores[i]} of={st.pointsToWin} />
                  </div>
                  <PenImg pen={pen} />
                </div>
              );
            })}
          </div>
        ) : (
        <div className={`player-card ${myTurn && st.phase === 'aim' ? 'on' : ''}`}>
          <div>
            <div className="who">YOU</div>
            <div className="pn">{p1.name}</div>
            {!practice && <Pips n={st.scores[0]} of={st.pointsToWin} />}
          </div>
          <PenImg pen={p1} />
        </div>
        )}

        <div className="turn-pill">
          {practice ? (
            <span className="practice-stats">
              <span>Flicks <b>{st.shots}</b></span>
              <span>Knock-outs <b>{st.knockouts}</b></span>
              <span>Hit rate <b>{st.shots ? Math.round((st.knockouts / st.shots) * 100) : 0}%</b></span>
            </span>
          ) : (
            turnText && <span><i className="dot" style={{ background: local ? PLAYER_COLORS[st.turn] : st.turn === 0 ? undefined : '#ff8a6a' }} />{turnText}</span>
          )}
        </div>

        {!practice && !local && (
          <div className={`player-card cpu ${st.phase === 'ai' ? 'on' : ''}`}>
            <PenImg pen={p2} style={{ transform: 'scaleX(-1)' }} />
            <div style={{ textAlign: 'right' }}>
              <div className="who">{level ? level.name.toUpperCase() : 'CPU'}</div>
              <div className="pn">{p2.name}</div>
              <Pips n={st.scores[1]} of={st.pointsToWin} />
            </div>
          </div>
        )}

        <div className="hud-buttons">
          <MuteButton />
          <IconButton label="Restart match" onClick={onRestart}>{Icons.restart}</IconButton>
          <IconButton label="Pause" onClick={() => setPaused(true)}>{Icons.pause}</IconButton>
        </div>
      </div>

      <div className="power-meter" style={{ opacity: power >= 0 ? 1 : 0.35 }}>
        <i style={{ height: `${Math.max(0, power) * 100}%` }} />
      </div>
      <div className="power-label">{power >= 0 ? `${Math.round(power * 100)}%` : 'POWER'}</div>

      {st.message && <div className="banner" key={st.message}>{st.message}</div>}
      {level && intro && st.phase !== 'match-over' && (
        <div className="vs-card" onClick={() => setIntro(false)}>
          <div className="vs-lvl">Level {LEVELS.indexOf(level) + 1}{LEVELS.indexOf(level) === LEVELS.length - 1 ? ' · FINAL BOSS' : ''}</div>
          <div className="vs-row"><span>YOU</span><b>VS</b><span>{level.name.toUpperCase()}</span></div>
          <div className="vs-taunt">“{level.taunt}”</div>
          <div className="vs-pen"><PenImg pen={p2} /> <span>{p2.name} · first to {level.pointsToWin}</span></div>
        </div>
      )}
      {say && st.phase !== 'match-over' && (
        <div key={say.k} className={`say ${say.mine ? 'sad' : ''}`} onAnimationEnd={() => setSay(null)}>
          <b>{level?.name}:</b> {say.text}
        </div>
      )}
      {!practice && st.phase !== 'match-over' && st.pointsToWin > 1 && st.scores.some((x) => x === st.pointsToWin - 1) && (
        <div className="match-point">{st.scores.filter((x) => x === st.pointsToWin - 1).length >= 2 ? 'SUDDEN DEATH' : 'MATCH POINT'}</div>
      )}
      {firstShot && st.phase === 'aim' && (
        <div className="help-tip">{local ? 'Pass the device! ' : ''}Press on your pen, drag backwards, release to flick ✍️</div>
      )}

      {st.phase === 'match-over' && local && st.winner !== null && (
        <>
          <div className="scrim" />
          <div className="modal-wrap">
            <div className="paper-panel modal">
              <div className="stamp">A+</div>
              <h2 style={{ color: PLAYER_INK[st.winner] }}>{st.names[st.winner]} wins!</h2>
              <div className="result">Bench champion with the {penById(st.pens[st.winner]).name}.</div>
              <div className="mp-final">
                {st.names.map((n, i) => (
                  <span key={i}><b style={{ color: PLAYER_INK[i] }}>{n}</b><span>{st.scores[i]}</span></span>
                ))}
              </div>
              <div className="actions">
                <Button variant="primary" onClick={onRestart}>Rematch</Button>
                <Button onClick={onChangePen}>Reshuffle pens</Button>
                <Button onClick={onQuit}>Main menu</Button>
              </div>
            </div>
          </div>
        </>
      )}
      {st.phase === 'match-over' && !local && (
        <>
          <div className="scrim" />
          <div className="modal-wrap">
            <div className="paper-panel modal">
              <div className="stamp">{st.winner === 0 ? 'A+' : 'F'}</div>
              <h2>{st.winner === 0 ? (level ? `You beat ${level.name}!` : 'You win!') : level ? `${level.name} wins!` : 'CPU wins!'}</h2>
              {level && st.winner === 0 && result && (
                <div className="stars" style={{ fontSize: 34 }}>
                  {[0, 1, 2].map((i) => <i key={i} className={i < result.stars ? 'on' : ''}>★</i>)}
                </div>
              )}
              <div className="result">
                {st.winner === 0
                  ? level ? `${st.shots} flicks. ${result?.stars === 3 ? 'Perfect — the whole class saw that.' : 'Win in fewer flicks for more stars.'}` : 'Bench champion. Class will talk about this.'
                  : 'Your pen is on the floor. Again?'}
              </div>
              {level && result?.newPen && (
                <div className="unlock-reveal">
                  <div className="t">NEW PEN UNLOCKED!</div>
                  <PenImg pen={p2} />
                  <div className="result" style={{ margin: 0 }}>{p2.name} is now in your pencil box.</div>
                </div>
              )}
              <div className="score">{st.scores[0]} – {st.scores[1]}</div>
              <div className="actions">
                {level && st.winner === 0 && LEVELS.indexOf(level) < LEVELS.length - 1 && (() => {
                  const nx = LEVELS[LEVELS.indexOf(level) + 1];
                  return (
                    <Button variant="primary" onClick={() => onNextLevel({ ...cfg!, opponentPen: nx.pen, pointsToWin: nx.pointsToWin, aiSkill: nx.skill, aiPower: nx.power ?? 1, levelId: nx.id })}>
                      Next: {nx.name} ▶
                    </Button>
                  );
                })()}
                <Button variant={level && st.winner === 0 ? 'paper' : 'primary'} onClick={onRestart}>{st.winner === 0 ? 'Rematch' : 'Try again'}</Button>
                {level ? <Button onClick={onLevels}>Progress card</Button> : <Button onClick={onChangePen}>Change pen</Button>}
                <Button onClick={onQuit}>Main menu</Button>
              </div>
            </div>
          </div>
        </>
      )}

      {paused && (
        <>
          <div className="scrim" onClick={() => setPaused(false)} />
          <div className="modal-wrap" style={{ pointerEvents: 'none' }}>
            <div className="paper-panel modal" style={{ pointerEvents: 'auto' }}>
              <h2>Paused</h2>
              <div className="result">Teacher is looking… act normal.</div>
              <div className="actions">
                <Button variant="primary" onClick={() => setPaused(false)}>Resume</Button>
                <Button onClick={() => { setPaused(false); onRestart(); }}>Restart match</Button>
                <Button onClick={() => { setPaused(false); onChangePen(); }}>{local ? 'Reshuffle pens' : 'Change pen'}</Button>
                <Button onClick={onQuit}>Quit to menu</Button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
