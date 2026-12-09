import { useState } from 'react';
import { LEVELS, type Level } from '../../data/levels';
import { PENS, penById } from '../../data/pens';
import type { MatchConfig } from '../../game/bus';
import { progress, useProgress } from '../../store/progress';
import { settings, useSettings } from '../../store/settings';
import { Button, IconButton, Icons, PenImg, StatBars } from '../components/common';

function Stars({ n, size = 16 }: { n: number; size?: number }) {
  return (
    <span className="stars" style={{ fontSize: size }}>
      {[0, 1, 2].map((i) => <i key={i} className={i < n ? 'on' : ''}>★</i>)}
    </span>
  );
}

/** The school-year ladder, styled like a progress card. */
export function Levels({ onBack, onQuick, onStart }: { onBack: () => void; onQuick: () => void; onStart: (cfg: MatchConfig) => void }) {
  const pr = useProgress();
  const s = useSettings();
  const firstOpen = Math.max(0, LEVELS.findIndex((_, i) => progress.levelOpen(i) && !progress.beaten(LEVELS[i].id)));
  const [sel, setSel] = useState<Level>(LEVELS[firstOpen === -1 ? LEVELS.length - 1 : firstOpen]);
  const selIdx = LEVELS.indexOf(sel);
  const open = progress.levelOpen(selIdx);
  const mine = PENS.filter((p) => progress.penUnlocked(p.id));
  const myPen = progress.penUnlocked(s.selectedPen) ? s.selectedPen : mine[0].id;
  const opp = penById(sel.pen);
  const total = progress.totalStars();

  const fight = () => {
    settings.set({ selectedPen: myPen });
    onStart({ mode: 'vs-ai', playerPen: myPen, opponentPen: sel.pen, difficulty: 'normal', pointsToWin: sel.pointsToWin, aiSkill: sel.skill, aiPower: sel.power ?? 1, levelId: sel.id });
  };

  return (
    <div className="screen">
      <div className="screen-head">
        <IconButton label="Back" onClick={onBack}>{Icons.back}</IconButton>
        <h1>
          Progress Card
          <small>Beat every classmate on the bench — win their pen.</small>
        </h1>
        <div className="spacer" />
        <span className="star-total">★ {total} / {LEVELS.length * 3}</span>
        <Button small onClick={onQuick}>Quick Match</Button>
      </div>
      <div className="split">
        <div className="panel report" style={{ minHeight: 0 }}>
          {LEVELS.map((l, i) => {
            const isOpen = progress.levelOpen(i);
            const st = pr.stars[l.id] ?? 0;
            return (
              <button key={l.id} className={`lv ${sel.id === l.id ? 'active' : ''} ${isOpen ? '' : 'locked'}`} onClick={() => setSel(l)}>
                <span className="lv-n">{i + 1}</span>
                <span className="lv-who">{isOpen ? l.name : '???'}<small>{isOpen ? l.title : 'Locked'}</small></span>
                <span className="lv-pen">{isOpen ? <PenImg pen={penById(l.pen)} /> : '🔒'}</span>
                <span className="lv-st">{st > 0 ? <Stars n={st} /> : isOpen ? <b className="lv-new">NEW</b> : null}</span>
              </button>
            );
          })}
        </div>
        <div className="panel detail">
          {open ? (
            <>
              <div className="lv-head">
                <span className="lv-cls big">Level {selIdx + 1}{selIdx === LEVELS.length - 1 ? ' · Final boss' : ''}</span>
                <span className="lv-skill">Toughness <span className="track"><i style={{ width: `${Math.round(((selIdx + 1) / LEVELS.length) * 100)}%` }} /></span></span>
              </div>
              <h2>{sel.name}</h2>
              <div className="tag">{sel.title} · “{sel.taunt}”</div>
              <div className="row" style={{ justifyContent: 'center', padding: '4px 0' }}>
                <PenImg pen={opp} style={{ width: '90%', maxHeight: 54, objectFit: 'contain', filter: 'drop-shadow(4px 8px 6px rgba(0,0,0,.5))' }} />
              </div>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <b style={{ color: 'var(--cream)' }}>{opp.name}</b>
                <span className="field-label" style={{ minWidth: 0 }}>First to {sel.pointsToWin} {sel.pointsToWin === 1 ? 'knock-out' : 'knock-outs'}</span>
              </div>
              <StatBars pen={opp} />
              <div className="prize">{progress.beaten(sel.id) ? `✓ ${opp.name} is yours — replay for more stars` : `🏆 Win to unlock the ${opp.name}`}</div>
              <div className="row">
                <span className="field-label">Your pen</span>
                <select className="opp" value={myPen} onChange={(e) => settings.set({ selectedPen: e.target.value })}>
                  {mine.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div style={{ flex: 1 }} />
              <Button variant="primary" onClick={fight}>Fight {sel.name.split(' ').pop()} ▶</Button>
            </>
          ) : (
            <div className="lv-locked">
              <div style={{ fontSize: 54 }}>🔒</div>
              <h2>Not yet!</h2>
              <div className="tag">Beat {LEVELS[selIdx - 1]?.name} first.</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
