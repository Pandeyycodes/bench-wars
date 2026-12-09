import { Howl, Howler } from 'howler';
import { filter, loopify, normalize, toWavURL, type Buf } from './dsp';
import * as S from './sounds';
import { settings } from '../store/settings';

type SfxName =
  | 'tap' | 'flick' | 'hit0' | 'hit1' | 'hit2' | 'fall' | 'victory' | 'defeat'
  | 'pointWin' | 'pointLose' | 'turn' | 'click' | 'whoosh';
type AmbName = 'bell' | 'scrape' | 'steps' | 'book' | 'crow' | 'horn' | 'chalk' | 'page';

const yieldFrame = () => new Promise<void>((r) => setTimeout(r, 0));

const AUDIO_BASE = `${import.meta.env.BASE_URL}audio/`;

/** Fetch + decode a real recording into mono samples (null if it can't be loaded). */
async function decodeRecording(name: string): Promise<{ buf: Buf; sr: number } | null> {
  try {
    const ctx = Howler.ctx;
    if (!ctx) return null;
    const res = await fetch(AUDIO_BASE + name);
    if (!res.ok) return null;
    const ab = await res.arrayBuffer();
    const audio = await new Promise<AudioBuffer>((ok, bad) => ctx.decodeAudioData(ab, ok, bad));
    const ch = audio.getChannelData(0);
    // halve the rate for long ambience loops: smaller in memory, plenty for room tone
    const step = audio.sampleRate > 30000 ? 2 : 1;
    const out = new Float32Array(Math.floor(ch.length / step));
    for (let i = 0; i < out.length; i++) out[i] = step === 2 ? (ch[i * 2] + ch[i * 2 + 1]) * 0.5 : ch[i];
    return { buf: out, sr: audio.sampleRate / step };
  } catch {
    return null;
  }
}

/**
 * All audio goes through Howler. Classroom ambience uses real recordings from
 * Wikimedia Commons (public domain / CC0, in /public/audio); gameplay sounds are
 * synthesised in the browser and turned into WAV blobs.
 */
class AudioManager {
  private sfx = new Map<string, Howl>();
  private amb = new Map<string, Howl>();
  private fan?: Howl;
  private chatter?: Howl;
  private slide?: Howl;
  private spin?: Howl;
  private slideId?: number;
  private spinId?: number;
  private ready = false;
  private building?: Promise<void>;
  private ambienceOn = false;
  private duck = 1; // ambience level multiplier (lower during matches)
  private eventTimer?: number;
  private chatterTimer?: number;
  private unlocked = false;

  constructor() {
    settings.subscribe(() => this.applyVolumes());
  }

  /** Synthesise everything (spread over several ticks to keep the UI smooth). */
  build(): Promise<void> {
    if (this.building) return this.building;
    this.building = (async () => {
      const mk = (b: Buf, sr: number, loop = false) =>
        new Howl({ src: [toWavURL(b, sr)], format: ['wav'], loop, preload: true, html5: false });
      // SFX first — short and needed immediately
      const sfxDefs: [SfxName, () => Buf][] = [
        ['click', S.uiClick], ['whoosh', S.paperWhoosh], ['tap', S.woodTap], ['flick', S.flick],
        ['hit0', () => S.penHit(0)], ['hit1', () => S.penHit(1)], ['hit2', () => S.penHit(2)],
        ['turn', S.turnChime], ['pointWin', S.pointWin], ['pointLose', S.pointLose],
      ];
      for (const [k, f] of sfxDefs) this.sfx.set(k, mk(f(), S.SFX_SR));
      await yieldFrame();
      this.slide = mk(S.slideLoop(), S.SFX_SR, true);
      this.spin = mk(S.spinLoop(), S.SFX_SR, true);
      this.sfx.set('fall', mk(S.penFall(), S.SFX_SR));
      await yieldFrame();
      // real recordings (Wikimedia Commons, public domain / CC0) — synthesised fallback if one fails
      const fanRec = await decodeRecording('fan.mp3');
      if (fanRec) {
        // a table fan recording, softened so it sits like a ceiling fan up high
        filter(fanRec.buf, fanRec.sr, 'lp', 1400, 0.6);
        this.fan = mk(normalize(loopify(fanRec.buf, fanRec.sr, 1.5), 0.6), fanRec.sr, true);
      } else this.fan = mk(S.fanLoop(), S.AMB_SR, true);
      await yieldFrame();
      const roomRec = await decodeRecording('classroom.mp3');
      if (roomRec) {
        filter(roomRec.buf, roomRec.sr, 'lp', 3200, 0.6);
        this.chatter = mk(normalize(loopify(roomRec.buf, roomRec.sr, 2), 0.75), roomRec.sr, true);
      } else this.chatter = mk(S.chatterLoop(), S.AMB_SR, true);
      await yieldFrame();
      this.sfx.set('victory', mk(S.victory(), S.SFX_SR));
      this.sfx.set('defeat', mk(S.defeat(), S.SFX_SR));
      await yieldFrame();
      this.amb.set('crow', mk(S.crow(), S.AMB_SR));
      this.amb.set('horn', mk(S.horn(), S.AMB_SR));
      // chalk: random 3-second stretches of a real blackboard recording
      this.amb.set('chalk', new Howl({
        src: [AUDIO_BASE + 'chalk.mp3'], preload: true,
        sprite: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`c${i}`, [i * 3800 + 200, 3000]])) as Record<string, [number, number]>,
        onloaderror: () => this.amb.set('chalk', mk(S.chalk(), S.AMB_SR)),
      }));
      await yieldFrame();
      this.amb.set('bell', new Howl({ src: [AUDIO_BASE + 'bell.mp3'], preload: true, onloaderror: () => this.amb.set('bell', mk(S.schoolBell(), S.AMB_SR)) }));
      this.amb.set('page', new Howl({ src: [AUDIO_BASE + 'page.mp3'], preload: true }));
      this.amb.set('scrape', mk(S.benchScrape(), S.AMB_SR));
      this.amb.set('steps', mk(S.footsteps(), S.AMB_SR));
      this.amb.set('book', mk(S.bookDrop(), S.AMB_SR));
      this.ready = true;
      this.applyVolumes();
      if (this.ambienceOn) this.startAmbienceNow();
    })();
    return this.building;
  }

  /** Call from the first user gesture (browsers block autoplay before that). */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    const ctx = Howler.ctx;
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    this.build();
    this.startAmbience();
  }

  get isUnlocked() {
    return this.unlocked;
  }

  private applyVolumes() {
    const s = settings.get();
    Howler.mute(s.muted);
    const a = s.ambienceVolume * this.duck;
    this.fan?.volume(0.34 * a);
    this.chatter?.volume(0.2 * a);
    for (const h of this.amb.values()) h.volume(0.45 * a);
  }

  setDuck(d: number) {
    this.duck = d;
    this.applyVolumes();
  }

  startAmbience() {
    this.ambienceOn = true;
    if (this.ready) this.startAmbienceNow();
  }

  private startAmbienceNow() {
    if (!this.fan || this.fan.playing()) return;
    this.fan.play();
    this.fan.fade(0, 0.34 * settings.get().ambienceVolume * this.duck, 2500);
    this.chatter!.play();
    this.chatter!.fade(0, 0.2 * settings.get().ambienceVolume * this.duck, 4000);
    this.scheduleEvents();
    // slowly drift chatter loudness so the room "breathes"
    this.chatterTimer = window.setInterval(() => {
      const base = 0.2 * settings.get().ambienceVolume * this.duck;
      this.chatter?.fade(this.chatter.volume(), base * (0.55 + Math.random() * 0.6), 5000);
    }, 9000);
  }

  private scheduleEvents() {
    const next = 5000 + Math.random() * 10000;
    this.eventTimer = window.setTimeout(() => {
      const r = Math.random();
      let k: AmbName;
      if (r < 0.4) k = 'crow';
      else if (r < 0.5) k = 'horn';
      else if (r < 0.62) k = 'chalk';
      else if (r < 0.74) k = 'scrape';
      else if (r < 0.82) k = 'steps';
      else if (r < 0.9) k = 'page';
      else if (r < 0.96) k = 'book';
      else k = 'bell';
      const h = this.amb.get(k);
      if (h) {
        const sprites = Object.keys((h as unknown as { _sprite: Record<string, unknown> })._sprite ?? {}).filter((n) => n !== '__default');
        const id = sprites.length ? h.play(sprites[Math.floor(Math.random() * sprites.length)]) : h.play();
        h.stereo(Math.random() * 1.4 - 0.7, id);
        h.rate(0.92 + Math.random() * 0.16, id);
      }
      this.scheduleEvents();
    }, next);
  }

  /** Someone walking past the bench (one-shot ambience). */
  playSteps(pan = 0) {
    const h = this.amb.get('steps');
    if (!h || !this.ambienceOn) return;
    const id = h.play();
    h.stereo(pan, id);
  }

  playBell() {
    this.amb.get('bell')?.play();
  }

  play(name: SfxName, opts: { volume?: number; rate?: number; pan?: number } = {}) {
    const h = this.sfx.get(name);
    if (!h) return;
    const id = h.play();
    h.volume(Math.min(1, (opts.volume ?? 1) * settings.get().sfxVolume), id);
    if (opts.rate) h.rate(opts.rate, id);
    if (opts.pan !== undefined) h.stereo(Math.max(-1, Math.min(1, opts.pan)), id);
  }

  hit(strength: number, pan = 0) {
    const v = Math.random();
    this.play(v < 0.33 ? 'hit0' : v < 0.66 ? 'hit1' : 'hit2', { volume: 0.25 + strength * 0.85, rate: 0.9 + Math.random() * 0.25, pan });
  }

  /** Continuous movement sounds: speed 0..1, spin 0..1. */
  motion(speed: number, spin: number) {
    if (!this.slide || !this.spin) return;
    const sv = settings.get().sfxVolume;
    const slideVol = Math.min(1, speed * 1.4) * 0.55 * sv;
    const spinVol = Math.min(1, spin * 1.6) * 0.35 * sv;
    if (slideVol > 0.01) {
      if (this.slideId === undefined || !this.slide.playing(this.slideId)) this.slideId = this.slide.play();
      this.slide.volume(slideVol, this.slideId);
      this.slide.rate(0.7 + speed * 0.7, this.slideId);
    } else if (this.slideId !== undefined) {
      this.slide.stop(this.slideId);
      this.slideId = undefined;
    }
    if (spinVol > 0.01) {
      if (this.spinId === undefined || !this.spin.playing(this.spinId)) this.spinId = this.spin.play();
      this.spin.volume(spinVol, this.spinId);
      this.spin.rate(0.6 + spin * 1.2, this.spinId);
    } else if (this.spinId !== undefined) {
      this.spin.stop(this.spinId);
      this.spinId = undefined;
    }
  }

  stopMotion() {
    this.motion(0, 0);
  }

  dispose() {
    clearTimeout(this.eventTimer);
    clearInterval(this.chatterTimer);
  }
}

export const audio = new AudioManager();
