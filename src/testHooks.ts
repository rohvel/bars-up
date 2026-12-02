/**
 * Test-only hooks, loaded only when window.__BARS_UP_TEST__ is set (by Playwright).
 * Not loaded for normal visitors.
 */
import { BEATS, beatById } from './audio/beats';
import { laneBpmOf } from './audio/beats/dsl';
import { BeatPlayer } from './audio/synth/player';
import { createMasterChain } from './audio/engine';
import { secondsPerStep } from './game/timing';

export interface RenderReport { id: string; peak: number; peakDb: number; rmsDb: number; seconds: number }

export async function renderBeat(id: string, bars = 4, sampleRate = 44100): Promise<RenderReport> {
  const def = beatById(id);
  if (!def) throw new Error(`no beat ${id}`);
  const bpm = laneBpmOf(def);
  const stepDur = secondsPerStep(bpm);
  const seconds = bars * 16 * stepDur + 2;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const chain = createMasterChain(ctx);
  chain.musicVolume.gain.value = 1;
  const player = new BeatPlayer(ctx, chain.musicIn, def);
  for (let step = 16; step < 16 + bars * 16; step++) player.scheduleStep(step, 0.05 + (step - 16) * stepDur, stepDur);
  const buf = await ctx.startRendering();
  let peak = 0;
  let sum = 0;
  let n = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) {
      const a = Math.abs(d[i]!);
      if (a > peak) peak = a;
      sum += a * a;
      n++;
    }
  }
  return { id, peak, peakDb: 20 * Math.log10(peak || 1e-9), rmsDb: 10 * Math.log10(sum / n || 1e-12), seconds };
}

export const beatIds = () => BEATS.map((b) => b.id);
