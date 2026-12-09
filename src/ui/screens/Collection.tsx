import { useRef, useState } from 'react';
import { PENS, penById } from '../../data/pens';
import { progress, useProgress } from '../../store/progress';
import { settings, useSettings } from '../../store/settings';
import { Button, IconButton, Icons, PenGrid, StatBars } from '../components/common';
import { ShowcaseCanvas, type ShowcaseHandle } from '../components/ShowcaseCanvas';

export function Collection({ onBack }: { onBack: () => void }) {
  const s = useSettings();
  useProgress();
  const [sel, setSel] = useState(s.selectedPen);
  const [busy, setBusy] = useState(false);
  const show = useRef<ShowcaseHandle>(null);
  const pen = penById(sel);
  const idx = PENS.findIndex((p) => p.id === sel);

  return (
    <div className="screen">
      <div className="screen-head">
        <IconButton label="Back" onClick={onBack}>{Icons.back}</IconButton>
        <h1>
          Pen Collection
          <small>{PENS.filter((p) => progress.penUnlocked(p.id)).length} of {PENS.length} legends of the Indian pencil box — test-flick any of them</small>
        </h1>
      </div>
      <div className="split">
        <div className="panel" style={{ display: 'flex', minHeight: 0 }}>
          <PenGrid selected={sel} equipped={s.selectedPen} onPick={setSel} showLocks />
        </div>
        <div className="panel detail">
          <ShowcaseCanvas ref={show} pen={pen} onBusy={setBusy} />
          <div className="row" style={{ alignItems: 'baseline', justifyContent: 'space-between' }}>
            <h2>{pen.name}</h2>
            <span style={{ color: 'rgba(255,246,220,.5)', fontWeight: 700 }}>#{String(idx + 1).padStart(2, '0')}</span>
          </div>
          <div className="tag">{pen.tagline}</div>
          <StatBars pen={pen} />
          <div className="row" style={{ marginTop: 4 }}>
            <Button variant="primary" small onClick={() => show.current?.testFlick()} disabled={busy}>
              TEST FLICK
            </Button>
            {!progress.penUnlocked(pen.id) ? (
              <Button small variant="ghost" disabled>🔒 Beat {progress.unlockedBy(pen.id)?.name} to unlock</Button>
            ) : s.selectedPen === pen.id ? (
              <Button small variant="ghost" disabled>✓ Your pen</Button>
            ) : (
              <Button small onClick={() => settings.set({ selectedPen: pen.id })}>Use this pen</Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
