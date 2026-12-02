import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../../audio/engine';
import { scheduleClick } from '../../audio/metronome';
import { calibrationOffsetMs } from '../../game/timing';
import { settingsStore } from '../../storage/settings';
import { ScreenHeader } from '../components/ScreenHeader';
import { navigate } from '../router';

const CLICKS = 16;
const LEAD = 4;
const BPM = 100;

export function Calibrate() {
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [taps, setTaps] = useState(0);
  const [result, setResult] = useState<number | null>(null);
  const clickTimes = useRef<number[]>([]);
  const tapTimes = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const start = async () => {
    if (engine.silent) return;
    await engine.unlock();
    const ctx = engine.ensure();
    const beat = 60 / BPM;
    const t0 = ctx.currentTime + 0.4;
    clickTimes.current = [];
    tapTimes.current = [];
    for (let i = 0; i < LEAD + CLICKS; i++) {
      const t = t0 + i * beat;
      scheduleClick(ctx, engine.chain!.metroIn, t, i % 4 === 0, i < LEAD ? 0.6 : 1);
      if (i >= LEAD) clickTimes.current.push(t);
    }
    setTaps(0);
    setResult(null);
    setPhase('running');
    timer.current = setTimeout(() => finish(), (0.4 + (LEAD + CLICKS + 1) * beat) * 1000);
  };

  const finish = () => {
    const ms = calibrationOffsetMs(clickTimes.current, tapTimes.current);
    setResult(ms);
    setPhase('done');
  };

  const tap = () => {
    if (phase !== 'running') return;
    // What the listener hears "now" is the audio clock minus output latency.
    tapTimes.current.push(engine.now() - engine.latency());
    setTaps((n) => n + 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter') {
        if (phase === 'running') {
          e.preventDefault();
          if (!e.repeat) tap();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return (
    <main class="screen calibrate" id="main">
      <ScreenHeader title="Calibrate" back="/settings" />
      <p class="desc">Put your headphones on. You'll hear 4 soft clicks, then 16 loud ones. Tap the pad (or Space) on every loud click. We'll set your audio offset to the median error.</p>
      <button
        class="tappad"
        onPointerDown={(e) => {
          e.preventDefault();
          if (phase === 'running') tap();
          else void start();
        }}
        aria-label={phase === 'running' ? `Tap on each click. ${taps} of ${CLICKS}` : 'Start calibration'}
        data-testid="calib-pad"
      >
        <span class="tappad__bpm">{phase === 'running' ? `${taps}` : phase === 'done' ? '✓' : 'GO'}</span>
        <span class="tappad__label">{phase === 'running' ? `of ${CLICKS} taps` : phase === 'done' ? 'done' : 'tap to start'}</span>
      </button>
      {phase === 'done' && result !== null && (
        <section class="card" aria-live="polite">
          <p class="bignum" data-testid="calib-result">{result > 0 ? '+' : ''}{result} ms</p>
          <p class="desc">{tapTimes.current.length < 8 ? 'Not many taps landed. Try again for a better read.' : Math.abs(result) < 15 ? 'Basically perfect already.' : 'Apply this and the ball will line up with what you hear.'}</p>
          <div class="row-actions">
            <button class="btn btn--primary" onClick={() => { settingsStore.set({ audioOffsetMs: result }); navigate('/settings'); }} data-testid="calib-apply">Apply</button>
            <button class="btn" onClick={() => void start()}>Try again</button>
          </div>
        </section>
      )}
    </main>
  );
}
