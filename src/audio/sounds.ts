import { Biquad, filter, loopify, mixInto, modal, noise, normalize, rand, reverb, voice, type Buf } from './dsp';

export const AMB_SR = 22050;
export const SFX_SR = 32000;

/* ───────────────────────── Ambience ───────────────────────── */

/** Ceiling fan: airy whoosh, blade pulsing, motor hum and the classic loose-rattle tick. */
export function fanLoop(): Buf {
  const sr = AMB_SR, dur = 8, fade = 0.5;
  const n = Math.floor(sr * (dur + fade));
  const out = new Float32Array(n);
  const lp = new Biquad(sr, 'lp', 520, 0.6);
  const bp = new Biquad(sr, 'bp', 240, 1.2);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const blade = 0.75 + 0.25 * Math.sin(2 * Math.PI * 15 * t); // 5 rps × 3 blades
    const w = noise();
    let y = lp.p(w) * 0.9 * blade + bp.p(w) * 0.35 * blade;
    y += Math.sin(2 * Math.PI * 100 * t) * 0.025 + Math.sin(2 * Math.PI * 150 * t) * 0.01; // motor hum
    // loose rattle once per revolution
    const rev = (t * 5) % 1;
    if (rev < 0.012) y += noise() * 0.18 * (1 - rev / 0.012) * (0.5 + 0.5 * Math.sin(t * 0.7));
    out[i] = y;
  }
  return normalize(loopify(out, sr, fade), 0.6);
}

/** Distant class chatter: several formant voices, whispering, in a reverberant room. */
export function chatterLoop(): Buf {
  const sr = AMB_SR, dur = 18, fade = 1;
  const n = Math.floor(sr * (dur + fade));
  const mix = new Float32Array(n);
  const voices = [
    { pitch: 240, rate: 1.1 }, { pitch: 210, rate: 1 }, { pitch: 270, rate: 1.2 }, { pitch: 160, rate: 0.95 },
    { pitch: 225, rate: 1.05, whisper: 0.85 }, { pitch: 255, rate: 1.15, whisper: 0.9 }, { pitch: 190, rate: 1 }, { pitch: 290, rate: 1.25 },
  ];
  // many overlapping voices so no single fake "word" stands out — a murmur, not speech
  for (let k = 0; k < 2; k++)
    for (const v of voices) {
      const b = voice(sr, dur + fade, { ...v, pitch: v.pitch * (0.92 + rand() * 0.16), phraseGap: 0.5 + rand() * 1.6 });
      mixInto(mix, b, 0, v.whisper ? 0.35 : 0.14 + rand() * 0.12);
    }
  filter(mix, sr, 'lp', 1150, 0.6); // heard through the room, not up close
  filter(mix, sr, 'hp', 160, 0.7);
  const wet = reverb(mix, sr, 0.7, 1.7, 0).subarray(0, n);
  return normalize(loopify(new Float32Array(wet), sr, fade), 0.7);
}

/** Teacher calling out from the front of the class. */
export function teacher(pitch: number, seedPhrases: number): Buf {
  const sr = AMB_SR;
  const b = voice(sr, 2.2 + seedPhrases * 0.4, { pitch, rate: 0.95, inflect: 0.3, phraseGap: 0.35, startSilence: 0.05 });
  filter(b, sr, 'lp', 2600, 0.7);
  filter(b, sr, 'peak', 1200, 1, 4);
  return normalize(reverb(b, sr, 0.45, 1.6, 1.2), 0.8);
}

/** Electric school bell — rapid hammer on a gong, heard from the corridor. */
export function schoolBell(): Buf {
  const sr = AMB_SR, dur = 3.2;
  const n = Math.floor(sr * dur);
  const out = new Float32Array(n);
  const partials: [number, number][] = [[1150, 1], [2380, 0.5], [3420, 0.35], [5100, 0.18]];
  const strikeEvery = Math.floor(sr / 24);
  const env = new Float32Array(n);
  let e = 0;
  for (let i = 0; i < n; i++) {
    if (i % strikeEvery === 0 && i < sr * 2.6) e = 1;
    e *= 0.9993;
    const tail = i < sr * 2.6 ? 1 : Math.exp(-(i - sr * 2.6) / (sr * 0.25));
    env[i] = e * tail;
  }
  for (const [f, a] of partials) {
    const w = (2 * Math.PI * f) / sr;
    for (let i = 0; i < n; i++) out[i] += Math.sin(w * i) * a * env[i];
  }
  filter(out, sr, 'lp', 3000, 0.7);
  return normalize(reverb(out, sr, 0.5, 1.8, 1.4), 0.7);
}

/** Bench drag across the stone floor. */
export function benchScrape(): Buf {
  const sr = AMB_SR, dur = 0.9;
  const n = Math.floor(sr * dur);
  const out = new Float32Array(n);
  const bp = new Biquad(sr, 'bp', 400, 4);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    if (i % 64 === 0) bp.set('bp', 320 + t * 500 + Math.sin(t * 40) * 60, 5);
    const stutter = 0.6 + 0.4 * Math.sin(i * 0.02) * Math.sin(i * 0.0071);
    out[i] = bp.p(noise()) * Math.sin(Math.PI * t) * stutter;
  }
  return normalize(reverb(out, sr, 0.4, 1.3, 0.6), 0.6);
}

export function footsteps(): Buf {
  const sr = AMB_SR;
  const out = new Float32Array(Math.floor(sr * 2.6));
  for (let s = 0; s < 5; s++) {
    const step = modal(sr, 0.18, [[90, 0.04, 1], [180, 0.03, 0.4]], 0.5, 1500);
    filter(step, sr, 'lp', 900);
    mixInto(out, step, Math.floor(sr * (s * 0.48 + rand() * 0.04)), 0.6 + rand() * 0.3);
  }
  return normalize(reverb(out, sr, 0.45, 1.4, 0.8), 0.5);
}

export function bookDrop(): Buf {
  const sr = AMB_SR;
  const b = modal(sr, 0.4, [[110, 0.06, 1], [240, 0.04, 0.5], [600, 0.02, 0.2]], 1.2, 800);
  filter(b, sr, 'lp', 1500);
  return normalize(reverb(b, sr, 0.5, 1.5, 1), 0.6);
}

/* ───────────────────────── Gameplay SFX ───────────────────────── */

/** Pen body knocking on wooden desk. */
export function woodTap(): Buf {
  const b = modal(SFX_SR, 0.22, [[190, 0.05, 0.7], [430, 0.035, 0.6], [980, 0.02, 0.35], [2150, 0.01, 0.25]], 0.5, 2500);
  return normalize(b, 0.85);
}

/** Finger flicking a plastic pen. */
export function flick(): Buf {
  const sr = SFX_SR;
  const b = modal(sr, 0.12, [[3100, 0.012, 0.6], [1850, 0.018, 0.4], [420, 0.03, 0.35]], 0.9, 4000);
  const tap = woodTap();
  mixInto(b, tap.subarray(0, b.length), Math.floor(sr * 0.006), 0.35);
  return normalize(b, 0.9);
}

/** Plastic pen clacking into another pen. */
export function penHit(variant: number): Buf {
  const k = 1 + variant * 0.09;
  const b = modal(SFX_SR, 0.16, [[2600 * k, 0.018, 0.8], [4150 * k, 0.012, 0.5], [1650 * k, 0.03, 0.5], [620 * k, 0.03, 0.25]], 0.8, 3500);
  return normalize(b, 0.95);
}

/** Pen sliding across grained wood (looped, volume driven by speed). */
export function slideLoop(): Buf {
  const sr = SFX_SR, dur = 2.5, fade = 0.3;
  const n = Math.floor(sr * (dur + fade));
  const out = new Float32Array(n);
  const bp = new Biquad(sr, 'bp', 1800, 0.9);
  const lp = new Biquad(sr, 'lp', 4200, 0.7);
  let grain = 0;
  for (let i = 0; i < n; i++) {
    if (rand() < 0.004) grain = 0.6 + rand() * 0.8;
    grain *= 0.996;
    out[i] = lp.p(bp.p(noise())) * (0.55 + grain * 0.6);
  }
  return normalize(loopify(out, sr, fade), 0.7);
}

/** Pen spinning on the desk — whirring flutter. */
export function spinLoop(): Buf {
  const sr = SFX_SR, dur = 2, fade = 0.25;
  const n = Math.floor(sr * (dur + fade));
  const out = new Float32Array(n);
  const bp = new Biquad(sr, 'bp', 1300, 1.2);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const flutter = 0.35 + 0.65 * Math.max(0, Math.sin(2 * Math.PI * 22 * t)) ** 2;
    out[i] = bp.p(noise()) * flutter;
  }
  return normalize(loopify(out, sr, fade), 0.7);
}

/** Pen tumbling off the bench and clattering on the stone floor. */
export function penFall(): Buf {
  const sr = SFX_SR;
  const out = new Float32Array(Math.floor(sr * 1.4));
  // whoosh
  const wl = Math.floor(sr * 0.28);
  const bp = new Biquad(sr, 'bp', 1500, 1);
  for (let i = 0; i < wl; i++) {
    const t = i / wl;
    if (i % 32 === 0) bp.set('bp', 1600 - t * 900, 1.2);
    out[i] = bp.p(noise()) * Math.sin(Math.PI * t) * 0.35;
  }
  // bounces on the floor
  const times = [0.3, 0.52, 0.66, 0.75, 0.8];
  times.forEach((tm, j) => {
    const amp = 1 / (1 + j * 0.8);
    const k = 0.9 + rand() * 0.25;
    const hit = modal(sr, 0.2, [[2400 * k, 0.02, 0.8], [3900 * k, 0.012, 0.5], [800 * k, 0.03, 0.4], [140, 0.05, 0.5 * amp]], 0.9, 3000);
    mixInto(out, hit, Math.floor(sr * tm), amp);
  });
  return normalize(reverb(out, sr, 0.25, 1.1, 0.5), 0.9);
}

function marimba(sr: number, notes: [freq: number, at: number, amp?: number][], dur: number): Buf {
  const out = new Float32Array(Math.floor(sr * dur));
  for (const [f, at, a = 1] of notes) {
    const b = modal(sr, 1.2, [[f, 0.35, 1], [f * 4, 0.06, 0.35], [f * 9.9, 0.02, 0.12]], 0.05, 3000);
    mixInto(out, b, Math.floor(sr * at), a);
  }
  return out;
}

function crowd(sr: number, dur: number, up: boolean): Buf {
  const out = new Float32Array(Math.floor(sr * dur));
  for (let v = 0; v < 9; v++) {
    const pitch = 220 + rand() * 140;
    const n = out.length;
    const ph0 = rand();
    let phase = ph0;
    const f = [new Biquad(sr, 'bp', up ? 800 : 650, 5), new Biquad(sr, 'bp', up ? 1300 : 1000, 7)];
    const start = Math.floor(rand() * sr * 0.12);
    for (let i = start; i < n; i++) {
      const t = (i - start) / (n - start);
      const p = pitch * (up ? 1 + 0.45 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5) - t * 0.25 : 1.15 - t * 0.45);
      phase += p / sr;
      if (phase > 1) phase -= 1;
      const g = (phase < 0.4 ? phase / 0.4 : 1 - (phase - 0.4) / 0.6) * 2 - 1;
      const env = Math.min(1, t * 8) * (1 - t) ** 1.4;
      out[i] += (f[0].p(g) + f[1].p(g) * 0.6) * env * 0.4;
    }
  }
  if (up) {
    // claps
    for (let c = 0; c < 26; c++) {
      const at = Math.floor(sr * (0.25 + rand() * (dur - 0.6)));
      const cl = modal(sr, 0.05, [[1200 + rand() * 600, 0.006, 0.3]], 1.2, 900);
      mixInto(out, cl, at, 0.25 + rand() * 0.2);
    }
  }
  return reverb(out, sr, 0.45, 1.4, 0.4);
}

export function victory(): Buf {
  const sr = SFX_SR;
  const c = crowd(sr, 2.4, true);
  const m = marimba(sr, [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.38, 1.2], [784, 0.62, 0.6], [1047, 0.74, 1.1]], 2.4);
  mixInto(c, m, 0, 0.9);
  return normalize(c, 0.9);
}

export function defeat(): Buf {
  const sr = SFX_SR;
  const c = crowd(sr, 2, false);
  const m = marimba(sr, [[392, 0.05], [370, 0.35], [349, 0.65], [262, 1.0, 1.2]], 2.2);
  const out = new Float32Array(Math.max(c.length, m.length));
  mixInto(out, c, 0, 0.8);
  mixInto(out, m, 0, 0.9);
  return normalize(out, 0.85);
}

export function pointWin(): Buf {
  return normalize(marimba(SFX_SR, [[784, 0], [1047, 0.09]], 0.9), 0.7);
}

export function pointLose(): Buf {
  return normalize(marimba(SFX_SR, [[440, 0], [330, 0.12]], 0.9), 0.7);
}

export function turnChime(): Buf {
  return normalize(marimba(SFX_SR, [[880, 0, 0.8]], 0.6), 0.5);
}

export function uiClick(): Buf {
  const b = modal(SFX_SR, 0.08, [[1500, 0.012, 0.7], [3400, 0.006, 0.4], [520, 0.02, 0.3]], 0.4, 3000);
  return normalize(b, 0.6);
}

export function paperWhoosh(): Buf {
  const sr = SFX_SR;
  const n = Math.floor(sr * 0.32);
  const out = new Float32Array(n);
  const bp = new Biquad(sr, 'bp', 2000, 0.8);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    if (i % 32 === 0) bp.set('bp', 900 + t * 2600, 0.9);
    out[i] = bp.p(noise()) * Math.sin(Math.PI * t) ** 1.5;
  }
  return normalize(out, 0.45);
}

/** House crow outside the window: two or three harsh "kaa"s. */
export function crow(): Buf {
  const sr = AMB_SR;
  const calls = 2 + Math.floor(rand() * 2);
  const out = new Float32Array(Math.floor(sr * (calls * 0.42 + 0.6)));
  const f1 = new Biquad(sr, 'bp', 1150, 3), f2 = new Biquad(sr, 'bp', 2300, 4);
  let ph = 0;
  for (let c = 0; c < calls; c++) {
    const at = Math.floor(sr * c * (0.36 + rand() * 0.1));
    const len = Math.floor(sr * (0.24 + rand() * 0.08));
    const p0 = 560 + rand() * 80;
    for (let k = 0; k < len; k++) {
      const t = k / len;
      const pitch = p0 * (1.1 - 0.3 * t) * (1 + 0.06 * noise());
      ph += pitch / sr;
      if (ph > 1) ph -= 1;
      const src = (ph * 2 - 1) * 0.7 + noise() * 0.5; // raspy
      const env = Math.min(1, t * 12) * Math.pow(1 - t, 0.6);
      out[at + k] += (f1.p(src) + f2.p(src) * 0.6) * env;
    }
  }
  filter(out, sr, 'lp', 3200);
  return normalize(reverb(out, sr, 0.35, 1.2, 0.8), 0.55);
}

/** Distant two-tone vehicle horn from the road outside. */
export function horn(): Buf {
  const sr = AMB_SR;
  const out = new Float32Array(Math.floor(sr * 1.4));
  const beeps = rand() < 0.5 ? [[0, 0.35]] : [[0, 0.15], [0.22, 0.3]];
  const fA = 400 + rand() * 60, fB = fA * 1.26;
  for (const [st, len] of beeps) {
    const a = Math.floor(sr * st), n = Math.floor(sr * len);
    for (let k = 0; k < n; k++) {
      const t = k / sr;
      const sq = Math.sign(Math.sin(2 * Math.PI * fA * t)) + Math.sign(Math.sin(2 * Math.PI * fB * t)) * 0.8;
      const env = Math.min(1, k / 200) * Math.min(1, (n - k) / 400);
      out[a + k] += sq * env * 0.3;
    }
  }
  filter(out, sr, 'lp', 1400, 0.7); // far away, through walls
  filter(out, sr, 'hp', 250, 0.7);
  return normalize(reverb(out, sr, 0.45, 1.6, 1), 0.35);
}

/** Teacher writing on the board: chalk taps and squeaks. */
export function chalk(): Buf {
  const sr = AMB_SR;
  const out = new Float32Array(Math.floor(sr * 2.2));
  let t = 0.05;
  while (t < 1.9) {
    const tap = modal(sr, 0.06, [[1800, 0.01, 0.5], [3100, 0.006, 0.3]], 0.9, 2500);
    mixInto(out, tap, Math.floor(sr * t), 0.5 + rand() * 0.4);
    // short scratchy stroke after some taps
    if (rand() < 0.6) {
      const a = Math.floor(sr * (t + 0.03)), n = Math.floor(sr * (0.05 + rand() * 0.12));
      const bp = new Biquad(sr, 'bp', 2600 + rand() * 1500, 6);
      for (let k = 0; k < n && a + k < out.length; k++) out[a + k] += bp.p(noise()) * 0.5 * Math.sin((Math.PI * k) / n);
    }
    t += 0.12 + rand() * 0.22;
  }
  return normalize(reverb(out, sr, 0.4, 1.4, 0.8), 0.45);
}
