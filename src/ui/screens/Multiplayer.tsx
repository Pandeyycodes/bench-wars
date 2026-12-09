import { useEffect, useState } from 'react';
import { audio } from '../../audio/AudioManager';
import { PENS, penById } from '../../data/pens';
import { PLAYER_COLORS, PLAYER_INK, dealPens, defaultName, shuffle } from '../../data/players';
import type { MatchConfig } from '../../game/bus';
import { Button, IconButton, Icons, PenGrid, PenImg, Seg } from '../components/common';

const SAVE_KEY = 'bench-wars:multiplayer:v1';

interface Saved { count: number; names: string[]; picks: string[]; points: number }
function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '') as Saved;
    if (s.names?.length === 4 && s.picks?.length === 4) return s;
  } catch { /* first time */ }
  return { count: 2, names: [0, 1, 2, 3].map(defaultName), picks: shuffle(PENS.map((p) => p.id)).slice(0, 4), points: 3 };
}

/**
 * Pass-and-play on one device. Every player picks any pen (locked or not),
 * then the picks are shuffled and dealt back out at random.
 */
export function Multiplayer({ onBack, onStart }: { onBack: () => void; onStart: (cfg: MatchConfig) => void }) {
  const [saved] = useState(load);
  const [count, setCount] = useState(saved.count);
  const [names, setNames] = useState(saved.names);
  const [picks, setPicks] = useState(saved.picks);
  const [points, setPoints] = useState(saved.points);
  const [active, setActive] = useState(0);
  const [deal, setDeal] = useState<{ pens: string[]; spinning: boolean } | null>(null);

  useEffect(() => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ count, names, picks, points }));
  }, [count, names, picks, points]);
  useEffect(() => {
    if (active >= count) setActive(0);
  }, [count, active]);

  const pick = (id: string) => {
    setPicks((p) => p.map((x, i) => (i === active ? id : x)));
    if (active < count - 1) setActive(active + 1);
  };

  const shuffleAndDeal = () => {
    const dealt = dealPens(count, picks.slice(0, count));
    setDeal({ pens: dealt, spinning: true });
    // a quick card shuffle before the reveal
    let t = 0;
    const iv = window.setInterval(() => {
      t++;
      audio.play('tap', { volume: 0.35, rate: 1.2 + Math.random() * 0.4 });
      setDeal((d) => (d && d.spinning ? { ...d, pens: d.pens.map(() => PENS[Math.floor(Math.random() * PENS.length)].id) } : d));
      if (t >= 12) {
        clearInterval(iv);
        audio.play('pointWin');
        setDeal({ pens: dealt, spinning: false });
      }
    }, 110);
  };

  const start = () => {
    if (!deal) return;
    const ns = names.slice(0, count).map((n, i) => n.trim() || defaultName(i));
    onStart({
      mode: 'local', pens: deal.pens, names: ns,
      playerPen: deal.pens[0], opponentPen: deal.pens[1],
      difficulty: 'normal', pointsToWin: points,
    });
  };

  return (
    <div className="screen">
      <div className="screen-head">
        <IconButton label="Back" onClick={onBack}>{Icons.back}</IconButton>
        <h1>
          Multiplayer
          <small>2–4 friends, one device. Pick a pen, then the shuffle deals everyone a fair one!</small>
        </h1>
      </div>
      <div className="split">
        <div className="panel" style={{ display: 'flex', minHeight: 0 }}>
          <PenGrid selected={picks[active]} onPick={pick} />
        </div>
        <div className="panel detail mp-detail">
          <div className="row">
            <span className="field-label">Players</span>
            <Seg<number> value={count} options={[[2, '2'], [3, '3'], [4, '4']]} onChange={setCount} />
          </div>
          <div className="row">
            <span className="field-label">Rounds to win</span>
            <Seg<number> value={points} options={[[1, '1'], [3, '3'], [5, '5']]} onChange={setPoints} />
          </div>
          <div className="mp-players">
            {Array.from({ length: count }, (_, i) => {
              const pen = penById(picks[i]);
              return (
                <div key={i} className={`mp-player ${active === i ? 'on' : ''}`} style={{ borderColor: PLAYER_COLORS[i] }} onClick={() => setActive(i)}>
                  <i className="mp-dot" style={{ background: PLAYER_COLORS[i] }} />
                  <input
                    value={names[i] === defaultName(i) ? '' : names[i]}
                    placeholder={`✎ ${defaultName(i)}`}
                    maxLength={14}
                    aria-label={`Player ${i + 1} name`}
                    onFocus={(e) => { setActive(i); e.currentTarget.select(); }}
                    onChange={(e) => setNames((ns) => ns.map((n, j) => (j === i ? e.target.value : n)))}
                  />
                  <PenImg pen={pen} />
                  <span className="mp-pen">{pen.name}</span>
                </div>
              );
            })}
          </div>
          <div className="note" style={{ fontSize: 13 }}>Type each player's name, then tap a player and pick their favourite (any pen, even locked). The shuffle deals mostly classic pens and your picks get extra chances. In multiplayer every pen is balanced to about the same strength.</div>
          <div style={{ flex: 1 }} />
          <div className="row mp-actions" style={{ gap: 8 }}>
            <Button small onClick={() => setPicks(shuffle(PENS.map((p) => p.id)).slice(0, 4))}>🎲 Random picks</Button>
            <Button variant="primary" onClick={shuffleAndDeal}>Shuffle &amp; Deal ▶</Button>
          </div>
        </div>
      </div>

      {deal && (
        <>
          <div className="scrim" onClick={() => !deal.spinning && setDeal(null)} />
          <div className="modal-wrap">
            <div className="paper-panel modal mp-deal">
              <h2>{deal.spinning ? 'Shuffling pens…' : 'Pens dealt!'}</h2>
              <div className="mp-deal-list">
                {deal.pens.map((id, i) => {
                  const pen = penById(id);
                  return (
                    <div key={i} className={`mp-deal-row ${deal.spinning ? 'spin' : 'done'}`} style={{ animationDelay: `${i * 90}ms` }}>
                      <b style={{ color: PLAYER_INK[i] }}>{names[i].trim() || defaultName(i)}</b>
                      <PenImg pen={pen} />
                      <span>{pen.name}</span>
                    </div>
                  );
                })}
              </div>
              {!deal.spinning && (
                <div className="actions">
                  <Button variant="primary" onClick={start}>Fight! ▶</Button>
                  <Button onClick={shuffleAndDeal}>Shuffle again</Button>
                  <Button onClick={() => setDeal(null)}>Back</Button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
