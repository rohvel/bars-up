/** Generates small synthetic drum-loop WAV files (kick/snare/hats at a known BPM) for import tests. */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

export function makeLoopWav(bpm: number, seconds: number, sampleRate = 16000, leadIn = 0.5): Buffer {
  const n = Math.floor(seconds * sampleRate);
  const data = new Float32Array(n);
  const beat = 60 / bpm;
  let seed = 1234 + bpm;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let k = 0; leadIn + k * beat < seconds; k++) {
    const t0 = leadIn + k * beat;
    const i0 = Math.floor(t0 * sampleRate);
    const down = k % 4 === 0;
    // kick
    let phase = 0;
    for (let i = 0; i < sampleRate * 0.18 && i0 + i < n; i++) {
      const t = i / sampleRate;
      const f = 50 + 90 * Math.exp(-t * 30);
      phase += (2 * Math.PI * f) / sampleRate;
      data[i0 + i]! += Math.sin(phase) * Math.exp(-t * 18) * (down ? 0.9 : 0.7);
    }
    // snare on 2 and 4
    if (k % 2 === 1) {
      for (let i = 0; i < sampleRate * 0.12 && i0 + i < n; i++) data[i0 + i]! += (rnd() * 2 - 1) * Math.exp((-i / sampleRate) * 30) * 0.35;
    }
    // hats on 8ths
    for (const off of [0, beat / 2]) {
      const h0 = Math.floor((t0 + off) * sampleRate);
      for (let i = 0; i < sampleRate * 0.03 && h0 + i < n; i++) data[h0 + i]! += (rnd() * 2 - 1) * Math.exp((-i / sampleRate) * 120) * 0.12;
    }
  }
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(data[i]! * 30000))), 44 + i * 2);
  return buf;
}

export const FIXTURE_BPMS = [80, 90, 100, 110, 120, 130, 140, 150, 160];

/** Writes `count` WAV files into a temp folder (outside the repo) and returns their paths. */
export function makeFixtureSet(count: number, seconds = 10): { dir: string; files: Array<{ path: string; bpm: number }> } {
  const dir = join(tmpdir(), 'bars-up-fixtures', `set-${count}-${seconds}`);
  mkdirSync(dir, { recursive: true });
  const files: Array<{ path: string; bpm: number }> = [];
  for (let i = 0; i < count; i++) {
    const bpm = FIXTURE_BPMS[i % FIXTURE_BPMS.length]!;
    const path = join(dir, `loop_${String(i + 1).padStart(3, '0')}_${bpm}bpm.wav`);
    if (!existsSync(path)) writeFileSync(path, makeLoopWav(bpm, seconds));
    files.push({ path, bpm });
  }
  return { dir, files };
}
