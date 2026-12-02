/** Onset/energy helpers for imported audio: waveform overview and first-downbeat estimate. */

/** Max-abs peaks (0..1) for a waveform overview. */
export function overviewPeaks(buffer: AudioBuffer, points: number): number[] {
  const d = buffer.getChannelData(0);
  const per = Math.max(1, Math.floor(d.length / points));
  const out: number[] = [];
  let max = 0;
  for (let p = 0; p < points; p++) {
    let m = 0;
    const end = Math.min(d.length, (p + 1) * per);
    for (let i = p * per; i < end; i += 4) {
      const a = Math.abs(d[i]!);
      if (a > m) m = a;
    }
    out.push(m);
    if (m > max) max = m;
  }
  return out.map((v) => Math.round((v / (max || 1)) * 1000) / 1000);
}

/**
 * Low-frequency onset envelope (one-pole low-pass ~150 Hz, rectified, 10 ms frames, positive flux).
 * Returns { env, hop } where env[i] is the flux at time i * hop.
 */
export function lowOnsetEnvelope(buffer: AudioBuffer, maxSeconds = 60): { env: Float32Array; hop: number } {
  const sr = buffer.sampleRate;
  const d = buffer.getChannelData(0);
  const len = Math.min(d.length, Math.floor(maxSeconds * sr));
  const hopN = Math.max(1, Math.floor(sr * 0.01));
  const frames = Math.floor(len / hopN);
  const env = new Float32Array(frames);
  const a = Math.exp((-2 * Math.PI * 150) / sr);
  let lp = 0;
  let prev = 0;
  for (let f = 0; f < frames; f++) {
    let e = 0;
    for (let i = f * hopN; i < (f + 1) * hopN; i++) {
      lp = a * lp + (1 - a) * d[i]!;
      e += lp * lp;
    }
    const v = Math.sqrt(e / hopN);
    env[f] = Math.max(0, v - prev);
    prev = v;
  }
  return { env, hop: hopN / sr };
}

function maxAround(env: Float32Array, hop: number, t: number, radius = 2): number {
  const i = Math.round(t / hop);
  let m = 0;
  for (let k = i - radius; k <= i + radius; k++) if (k >= 0 && k < env.length) m = Math.max(m, env[k]!);
  return m;
}

/** Mean onset strength on the best-phase beat grid of a tempo. */
function gridScore(env: Float32Array, hop: number, bpm: number): number {
  const beat = 60 / bpm;
  const end = env.length * hop;
  let best = 0;
  for (let ph = 0; ph < 24; ph++) {
    const off = (ph * beat) / 24;
    let s = 0;
    let n = 0;
    for (let t = off; t < end; t += beat) {
      s += maxAround(env, hop, t);
      n++;
    }
    if (n) best = Math.max(best, s / n);
  }
  return best;
}

/**
 * Picks the right tempo octave. Beat detectors often lock onto half (or double) the real tempo.
 * We score bpm/2, bpm and 2*bpm on the low-band onset grid and keep the fastest candidate that explains
 * nearly as much energy as the best one (a half-tempo grid scores the same as the real one, but misses beats).
 */
export function refineTempo(buffer: AudioBuffer, bpm: number, min = 60, max = 180): number {
  const { env, hop } = lowOnsetEnvelope(buffer, 60);
  if (!env.length) return bpm;
  const cands = [bpm / 2, bpm, bpm * 2].filter((c) => c >= min - 0.5 && c <= max + 0.5);
  if (!cands.length) return Math.min(max, Math.max(min, bpm));
  const scores = cands.map((c) => ({ c, s: gridScore(env, hop, c) }));
  const top = Math.max(...scores.map((x) => x.s));
  const ok = scores.filter((x) => x.s >= top * 0.8).sort((a, b) => b.c - a.c);
  return Math.round(ok[0]!.c * 10) / 10;
}

/** Fallback tempo estimate (autocorrelation of the onset envelope) when the detector finds nothing. */
export function estimateTempo(buffer: AudioBuffer, min = 60, max = 180): number {
  const { env, hop } = lowOnsetEnvelope(buffer, 60);
  let bestLag = 0;
  let best = -1;
  const minLag = Math.floor(60 / max / hop);
  const maxLag = Math.ceil(60 / min / hop);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = 0; i + lag < env.length; i++) s += env[i]! * env[i + lag]!;
    if (s > best) {
      best = s;
      bestLag = lag;
    }
  }
  if (!bestLag) return 90;
  return refineTempo(buffer, Math.round((60 / (bestLag * hop)) * 10) / 10, min, max);
}

/**
 * Estimates the first bar downbeat. Starts from the beat detector's first-beat offset, then picks the
 * phase (0-3 beats) whose beats carry the most low-end onset energy (kicks tend to land on 1 and 3),
 * and walks back to the earliest bar that has sound in it.
 */
export function estimateDownbeat(buffer: AudioBuffer, bpm: number, firstBeat: number): number {
  const { env, hop } = lowOnsetEnvelope(buffer);
  if (!env.length || bpm <= 0) return Math.max(0, firstBeat);
  const beat = 60 / bpm;
  const at = (t: number) => {
    const i = Math.round(t / hop);
    let m = 0;
    for (let k = i - 3; k <= i + 3; k++) if (k >= 0 && k < env.length) m = Math.max(m, env[k]!);
    return m;
  };
  // Refine the grid phase: nudge the first-beat offset (+-60 ms) to maximise onset energy on the grid.
  let best = firstBeat;
  let bestScore = -1;
  for (let dt = -0.06; dt <= 0.06; dt += 0.005) {
    let s = 0;
    for (let t = firstBeat + dt; t < env.length * hop; t += beat) s += at(t);
    if (s > bestScore) {
      bestScore = s;
      best = firstBeat + dt;
    }
  }
  // Pick which of the 4 beat phases is "1".
  let phase = 0;
  let phaseScore = -1;
  for (let p = 0; p < 4; p++) {
    let s = 0;
    for (let t = best + p * beat; t < env.length * hop; t += beat * 4) s += at(t) + 0.6 * at(t + 2 * beat);
    if (s > phaseScore) {
      phaseScore = s;
      phase = p;
    }
  }
  let down = best + phase * beat;
  // Walk back whole bars while still >= 0 and the earlier bar has energy (keeps intros).
  const bar = beat * 4;
  const threshold = (bestScore / Math.max(1, (env.length * hop) / beat)) * 0.25;
  while (down - bar >= -0.02 && at(Math.max(0, down - bar)) > threshold) down -= bar;
  return Math.max(0, Math.round(down * 1000) / 1000);
}
