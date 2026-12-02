/** Metronome click: short pitched blip, higher on the downbeat. */
export function scheduleClick(ctx: BaseAudioContext, dest: AudioNode, t: number, accent: boolean, gain = 1): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = accent ? 1760 : 1175;
  const g = ctx.createGain();
  const peak = (accent ? 0.75 : 0.5) * gain;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + 0.08);
  return o;
}
