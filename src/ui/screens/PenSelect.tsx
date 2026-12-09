import { useState } from 'react';
import { PENS, penById } from '../../data/pens';
import type { MatchConfig, Mode } from '../../game/bus';
import { progress } from '../../store/progress';
import { settings, useSettings, type Difficulty } from '../../store/settings';
import { Button, IconButton, Icons, PenGrid, PenImg, Seg, StatBars } from '../components/common';

/** Choose your pen (and opponent / difficulty) before entering the bench. */
export function PenSelect({ mode, onBack, onStart }: { mode: Mode; onBack: () => void; onStart: (cfg: MatchConfig) => void }) {
  const s = useSettings();
  // quick match: only pens you've won; practice: try anything
  const canUse = (id: string) => mode === 'practice' || progress.penUnlocked(id);
  const [sel, setSel] = useState(canUse(s.selectedPen) ? s.selectedPen : 'reynolds-045');
  const pen = penById(sel);
  const usable = canUse(sel);

  const start = () => {
    if (!usable) return;
    if (progress.penUnlocked(sel)) settings.set({ selectedPen: sel });
    let opp = s.opponentPen;
    if (opp === 'random' || !PENS.some((p) => p.id === opp)) {
      const pool = PENS.filter((p) => p.id !== sel);
      opp = pool[Math.floor(Math.random() * pool.length)].id;
    }
    onStart({ mode, playerPen: sel, opponentPen: opp, difficulty: s.difficulty, pointsToWin: s.pointsToWin });
  };

  return (
    <div className="screen">
      <div className="screen-head">
        <IconButton label="Back" onClick={onBack}>{Icons.back}</IconButton>
        <h1>
          {mode === 'practice' ? 'Practice Mode' : 'Quick Match'}
          <small>{mode === 'practice' ? 'Free flicks with any pen — even locked ones. No pressure.' : 'Quick match vs the CPU with any pen you’ve won.'}</small>
        </h1>
      </div>
      <div className="split">
        <div className="panel" style={{ display: 'flex', minHeight: 0 }}>
          <PenGrid selected={sel} equipped={s.selectedPen} onPick={setSel} showLocks={mode !== 'practice'} />
        </div>
        <div className="panel detail">
          <div className="row" style={{ justifyContent: 'center', padding: '10px 0 4px' }}>
            <PenImg pen={pen} style={{ width: '92%', maxHeight: 60, objectFit: 'contain', filter: 'drop-shadow(4px 8px 6px rgba(0,0,0,.5))' }} />
          </div>
          <h2>{pen.name}</h2>
          <div className="tag">{pen.tagline}</div>
          <StatBars pen={pen} />
          <div className="row" style={{ marginTop: 6 }}>
            <span className="field-label">Opponent</span>
            <select className="opp" value={s.opponentPen} onChange={(e) => settings.set({ opponentPen: e.target.value })}>
              <option value="random">Random pen</option>
              {PENS.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          {mode === 'vs-ai' && (
            <>
              <div className="row">
                <span className="field-label">CPU skill</span>
                <Seg<Difficulty> value={s.difficulty} options={[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Topper']]} onChange={(v) => settings.set({ difficulty: v })} />
              </div>
              <div className="row">
                <span className="field-label">Points to win</span>
                <Seg<number> value={s.pointsToWin} options={[[1, '1'], [3, '3'], [5, '5']]} onChange={(v) => settings.set({ pointsToWin: v })} />
              </div>
            </>
          )}
          <div style={{ flex: 1 }} />
          <Button variant="primary" onClick={start} disabled={!usable}>
            {!usable ? `🔒 Beat ${progress.unlockedBy(sel)?.name} to unlock` : mode === 'practice' ? 'Start Practice' : 'Enter the Bench ▶'}
          </Button>
        </div>
      </div>
    </div>
  );
}
