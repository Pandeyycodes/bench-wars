import { audio } from '../../audio/AudioManager';
import { settings, useSettings, type Difficulty } from '../../store/settings';
import { Button, IconButton, Icons, Seg } from '../components/common';

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      className={`toggle ${on ? 'on' : ''}`}
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => {
        audio.play('click');
        onChange(!on);
      }}
    />
  );
}

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const s = useSettings();
  const pct = (v: number) => `${Math.round(v * 100)}`;
  return (
    <div className="screen" style={{ alignItems: 'center' }}>
      <div className="screen-head" style={{ width: 'min(720px, 100%)' }}>
        <IconButton label="Back" onClick={onBack}>{Icons.back}</IconButton>
        <h1>Settings<small>Saved on this device</small></h1>
      </div>
      <div className="paper-panel settings-list" style={{ width: 'min(720px, 100%)', flex: 1 }}>
        <h3>Sound</h3>
        <div className="set-row">
          <label htmlFor="amb">Classroom ambience</label>
          <input id="amb" type="range" min={0} max={1} step={0.01} value={s.ambienceVolume} onChange={(e) => settings.set({ ambienceVolume: +e.target.value })} />
          <span className="val">{pct(s.ambienceVolume)}</span>
        </div>
        <div className="set-row">
          <label htmlFor="sfx">Effects</label>
          <input
            id="sfx" type="range" min={0} max={1} step={0.01} value={s.sfxVolume}
            onChange={(e) => settings.set({ sfxVolume: +e.target.value })}
            onPointerUp={() => audio.hit(0.7)}
          />
          <span className="val">{pct(s.sfxVolume)}</span>
        </div>
        <div className="set-row">
          <label>Mute everything</label>
          <Toggle label="Mute" on={s.muted} onChange={(v) => settings.set({ muted: v })} />
          <div style={{ flex: 1 }} />
          <Button small onClick={() => audio.playBell()}>Ring the bell</Button>
        </div>

        <h3>Gameplay</h3>
        <div className="set-row">
          <label>Trajectory guide</label>
          <Toggle label="Trajectory guide" on={s.showGuide} onChange={(v) => settings.set({ showGuide: v })} />
        </div>
        <div className="set-row">
          <label>CPU skill</label>
          <Seg<Difficulty> paper value={s.difficulty} options={[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Topper']]} onChange={(v) => settings.set({ difficulty: v })} />
        </div>
        <div className="set-row">
          <label>Points to win</label>
          <Seg<number> paper value={s.pointsToWin} options={[[1, '1'], [3, '3'], [5, '5']]} onChange={(v) => settings.set({ pointsToWin: v })} />
        </div>
        <div className="set-row">
          <label>Vibration (phones)</label>
          <Toggle label="Vibration" on={s.vibration} onChange={(v) => settings.set({ vibration: v })} />
        </div>

        <h3>Graphics</h3>
        <div className="set-row">
          <label>Quality</label>
          <Seg<'high' | 'low'> paper value={s.quality} options={[['high', 'High'], ['low', 'Battery saver']]} onChange={(v) => settings.set({ quality: v })} />
        </div>
        <div className="note">Battery saver lowers resolution and dust particles — best for older Android phones. Applies after reload.</div>
        <div className="set-row" style={{ marginTop: 6 }}>
          <Button small onClick={() => location.reload()}>Reload now</Button>
        </div>
        <div className="note" style={{ marginTop: 10 }}>
          Classroom sounds: real recordings from Wikimedia Commons — “Ambient classroom” (rcrossley), “Table ventilator” (stephan),
          “Old school bell 4” and “Turning a page” (ezwa, planish), all public domain; “Chalkboard writing” (Tomproberts, CC0).
        </div>
      </div>
    </div>
  );
}
