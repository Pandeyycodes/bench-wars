/**
 * Tiny offline DSP toolkit used to synthesise every sound in the game
 * (original generated audio — no recorded samples). Buffers are mono Float32.
 */

export type Buf = Float32Array;

let seed = 1234567;
export function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
export const noise = () => rand() * 2 - 1;

export class Biquad {
  b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0;
  x1 = 0; x2 = 0; y1 = 0; y2 = 0;
  constructor(public sr: number, type: 'lp' | 'hp' | 'bp' | 'peak' = 'lp', f = 1000, q = 0.707, gainDb = 0) {
    this.set(type, f, q, gainDb);
  }
  set(type: 'lp' | 'hp' | 'bp' | 'peak', f: number, q: number, gainDb = 0) {
    const w = (2 * Math.PI * Math.min(f, this.sr * 0.45)) / this.sr;
    const cw = Math.cos(w), sw = Math.sin(w);
    const alpha = sw / (2 * q);
    let b0 = 0, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else if (type === 'bp') { b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else { const A = Math.pow(10, gainDb / 40); b0 = 1 + alpha * A; b1 = -2 * cw; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cw; a2 = 1 - alpha / A; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  p(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

export function filter(buf: Buf, sr: number, type: 'lp' | 'hp' | 'bp' | 'peak', f: number, q = 0.707, g = 0) {
  const bq = new Biquad(sr, type, f, q, g);
  for (let i = 0; i < buf.length; i++) buf[i] = bq.p(buf[i]);
  return buf;
}

export function normalize(buf: Buf, peak = 0.9) {
  let m = 0;
  for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i]));
  if (m > 0) for (let i = 0; i < buf.length; i++) buf[i] *= peak / m;
  return buf;
}

export function mixInto(dst: Buf, src: Buf, at: number, gain = 1) {
  for (let i = 0; i < src.length && at + i < dst.length; i++) if (at + i >= 0) dst[at + i] += src[i] * gain;
}

/** Schroeder reverb — gives distant sounds a classroom "room". */
export function reverb(buf: Buf, sr: number, wet = 0.3, size = 1, tail = 1.0): Buf {
  const out = new Float32Array(buf.length + Math.floor(sr * tail));
  const k = (sr / 44100) * size;
  const combs = [1116, 1188, 1277, 1356, 1422].map((d) => ({ d: Math.floor(d * k), b: new Float32Array(Math.floor(d * k)), i: 0, lp: 0 }));
  const aps = [556, 441, 341].map((d) => ({ d: Math.floor(d * k * 0.9), b: new Float32Array(Math.floor(d * k * 0.9)), i: 0 }));
  for (let n = 0; n < out.length; n++) {
    const x = n < buf.length ? buf[n] : 0;
    let s = 0;
    for (const c of combs) {
      const y = c.b[c.i];
      c.lp = y * 0.6 + c.lp * 0.4;
      c.b[c.i] = x * 0.25 + c.lp * 0.8;
      c.i = (c.i + 1) % c.d;
      s += y;
    }
    for (const a of aps) {
      const bo = a.b[a.i];
      const y = -s + bo;
      a.b[a.i] = s + bo * 0.5;
      a.i = (a.i + 1) % a.d;
      s = y;
    }
    out[n] = x * (1 - wet) + s * wet * 0.35;
  }
  return out;
}

/** Make a buffer loop seamlessly by cross-fading its tail into its head. */
export function loopify(buf: Buf, sr: number, fade = 0.4): Buf {
  const f = Math.floor(sr * fade);
  const out = new Float32Array(buf.length - f);
  for (let i = 0; i < out.length; i++) out[i] = buf[i];
  for (let i = 0; i < f; i++) {
    const t = i / f;
    out[i] = buf[i] * Math.sqrt(t) + buf[out.length + i] * Math.sqrt(1 - t);
  }
  return out;
}

export function toWavURL(buf: Buf, sr: number): string {
  const n = buf.length;
  const ab = new ArrayBuffer(44 + n * 2);
  const v = new DataView(ab);
  const ws = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  ws(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, buf[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return URL.createObjectURL(new Blob([ab], { type: 'audio/wav' }));
}

/** Decaying resonant modes excited by an impulse — wood knocks, plastic clicks. */
export function modal(sr: number, dur: number, modes: [freq: number, decay: number, amp: number][], clickAmt = 0.3, clickHp = 3000): Buf {
  const n = Math.floor(sr * dur);
  const out = new Float32Array(n);
  for (const [f, d, a] of modes) {
    const w = (2 * Math.PI * f) / sr;
    const ph = rand() * 6.28;
    for (let i = 0; i < n; i++) out[i] += Math.sin(w * i + ph) * Math.exp(-i / (sr * d)) * a;
  }
  const hp = new Biquad(sr, 'hp', clickHp, 0.7);
  const cl = Math.floor(sr * 0.004);
  for (let i = 0; i < cl; i++) out[i] += hp.p(noise()) * clickAmt * (1 - i / cl);
  // soft attack to avoid DC pop
  for (let i = 0; i < 24 && i < n; i++) out[i] *= i / 24;
  return out;
}

const VOWELS: [number, number, number][] = [
  [730, 1090, 2440], [530, 1840, 2480], [270, 2290, 3010], [570, 840, 2410], [300, 870, 2240], [660, 1720, 2410], [490, 1350, 1690],
];

/**
 * Formant-synthesised speech-like babble (not real words). Used for distant
 * students chatting, whispering and the teacher's voice.
 */
export function voice(sr: number, dur: number, o: { pitch: number; rate?: number; whisper?: number; phraseGap?: number; inflect?: number; startSilence?: number }): Buf {
  const n = Math.floor(sr * dur);
  const out = new Float32Array(n);
  const f = [new Biquad(sr, 'bp', 500, 6), new Biquad(sr, 'bp', 1500, 8), new Biquad(sr, 'bp', 2500, 9)];
  const rate = o.rate ?? 1;
  const whisper = o.whisper ?? 0;
  let i = Math.floor(sr * (o.startSilence ?? rand() * 0.6));
  let phase = 0;
  const gain = [1, 0.55, 0.25];
  while (i < n) {
    // a phrase of 3..9 syllables
    const syl = 3 + Math.floor(rand() * 7);
    const basePitch = o.pitch * (0.9 + rand() * 0.2);
    for (let s = 0; s < syl && i < n; s++) {
      const len = Math.floor((sr * (0.09 + rand() * 0.16)) / rate);
      const v = VOWELS[Math.floor(rand() * VOWELS.length)];
      const sh = 0.9 + rand() * 0.2;
      f[0].set('bp', v[0] * sh, 5); f[1].set('bp', v[1] * sh, 7); f[2].set('bp', v[2] * sh, 9);
      const fric = rand() < 0.35 ? Math.floor(len * 0.3) : 0;
      const prog = s / syl;
      const p0 = basePitch * (1 + (o.inflect ?? 0.15) * Math.sin(prog * Math.PI)) * (1 - prog * 0.12);
      for (let k = 0; k < len && i < n; k++, i++) {
        const t = k / len;
        const env = Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.7;
        const pitch = p0 * (1 + 0.04 * Math.sin(t * 9));
        phase += pitch / sr;
        if (phase > 1) phase -= 1;
        const glott = (phase < 0.4 ? phase / 0.4 : 1 - (phase - 0.4) / 0.6) * 2 - 1;
        const src = glott * (1 - whisper) + noise() * (whisper * 0.9 + 0.04);
        let y = 0;
        for (let q = 0; q < 3; q++) y += f[q].p(src) * gain[q];
        if (k < fric) y += noise() * 0.12 * (1 - k / fric);
        out[i] += y * env;
      }
    }
    i += Math.floor(sr * (o.phraseGap ?? 0.25 + rand() * 0.9));
  }
  return out;
}
