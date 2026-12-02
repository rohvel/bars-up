import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../../audio/engine';
import { Scheduler } from '../../audio/scheduler';
import { BeatPlayer } from '../../audio/synth/player';
import { BEATS, beatById } from '../../audio/beats';
import { laneBpmOf } from '../../audio/beats/dsl';
import { scheduleClick } from '../../audio/metronome';
import { tierOf } from '../../data/rhymeIndex';
import { settingsStore } from '../../storage/settings';
import { useStore } from '../../storage/store';
import { beatAtTime, visualClock } from '../../game/timing';
import { ScreenHeader } from '../components/ScreenHeader';
import { Icon } from '../components/Icon';
import { useRhymeIndex, copyWord } from './Dictionary';

const TIERS = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
  { id: 'all', label: 'All' },
] as const;

export function WordGen() {
  const idx = useRhymeIndex();
  const s = useStore(settingsStore);
  const [word, setWord] = useState('');
  const [running, setRunning] = useState(false);
  const [beatInCycle, setBeatInCycle] = useState(-1);
  const [anim, setAnim] = useState(0);
  const recent = useRef<string[]>([]);
  const stopRef = useRef<(() => void) | null>(null);
  const beatId = s.beatRef.startsWith('b:') && beatById(s.beatRef.slice(2)) ? s.beatRef.slice(2) : BEATS[0]!.id;
  const def = beatById(beatId)!;

  const next = () => {
    if (!idx) return;
    for (let tries = 0; tries < 200; tries++) {
      const i = Math.floor(Math.random() * idx.words.length);
      const t = tierOf(i);
      if (s.wordGenTier !== 'all' && t !== s.wordGenTier) continue;
      if (s.clean && idx.isProfane(i)) continue;
      const w = idx.words[i]!;
      if (w.length < 3 || recent.current.includes(w)) continue;
      recent.current = [...recent.current.slice(-40), w];
      setWord(w);
      setAnim((a) => a + 1);
      return;
    }
  };

  useEffect(() => {
    if (idx && !word) next();
  }, [idx]);

  const stop = () => {
    stopRef.current?.();
    stopRef.current = null;
    setRunning(false);
    setBeatInCycle(-1);
  };
  useEffect(() => () => stop(), []);

  const start = async () => {
    stop();
    if (engine.silent) return;
    await engine.unlock();
    const ctx = engine.ensure();
    const bpm = laneBpmOf(def);
    const player = new BeatPlayer(ctx, engine.chain!.musicIn, def);
    const sched = new Scheduler(() => engine.now());
    const startTime = engine.now() + 0.15;
    sched.add((step, time, dur) => {
      if (step < 16) {
        if (step % 4 === 0) scheduleClick(ctx, engine.chain!.metroIn, time, step === 0);
        return;
      }
      player.scheduleStep(step, time, dur);
    });
    sched.start(startTime, bpm, 0);
    let lastCycle = -1;
    let raf = 0;
    const N = s.wordGenBeats;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const beat = beatAtTime(visualClock(engine.now(), engine.latency(), settingsStore.get().audioOffsetMs), startTime, bpm) - 4;
      if (beat < 0) {
        setBeatInCycle(-1);
        return;
      }
      const cycle = Math.floor(beat / N);
      setBeatInCycle(Math.floor(beat) % N);
      if (cycle !== lastCycle) {
        lastCycle = cycle;
        next();
      }
    };
    raf = requestAnimationFrame(loop);
    stopRef.current = () => {
      cancelAnimationFrame(raf);
      sched.stop();
      player.synth.fadeOut(engine.now(), 0.15);
      player.stop(engine.now() + 0.2);
    };
    setRunning(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Space' || e.key === 'ArrowRight' || e.key === 'Enter') {
        if (e.target instanceof HTMLButtonElement && e.code !== 'ArrowRight') return;
        e.preventDefault();
        next();
      } else if (e.key === 'Escape') stop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <main class="screen wordgen" id="main">
      <ScreenHeader title="Word Generator" />
      <section class="wordstage" aria-live="polite">
        <button class="wordstage__word" key={anim} onClick={() => word && void copyWord(word)} aria-label={`${word}. Copy`} data-testid="wordgen-word">
          {word || '…'}
        </button>
        {running && (
          <div class="beatdots" aria-hidden="true">
            {Array.from({ length: s.wordGenBeats }, (_, i) => (
              <span key={i} class={`beatdots__dot${i === beatInCycle ? ' is-on' : ''}`} />
            ))}
          </div>
        )}
      </section>
      <div class="row-actions" style={{ justifyContent: 'center' }}>
        <button class="btn btn--primary btn--xl" onClick={next} disabled={!idx} data-testid="wordgen-next">NEXT</button>
      </div>
      <section class="card">
        <h2 class="label">Difficulty</h2>
        <div class="seg seg--tight" role="radiogroup" aria-label="Word difficulty">
          {TIERS.map((t) => (
            <button key={t.id} role="radio" aria-checked={s.wordGenTier === t.id} class={`seg__opt${s.wordGenTier === t.id ? ' is-on' : ''}`} onClick={() => settingsStore.set({ wordGenTier: t.id })}>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </section>
      <section class="card">
        <h2 class="label">Word drop</h2>
        <p class="desc">A new word every few beats over a beat. Work it into your next bar.</p>
        <div class="row-actions">
          <label class="field" style={{ flex: '1 1 220px' }}>
            <span class="muted">Beat</span>
            <select value={beatId} onChange={(e) => settingsStore.set({ beatRef: `b:${(e.target as HTMLSelectElement).value}` })} disabled={running}>
              {BEATS.map((b) => (
                <option key={b.id} value={b.id}>{b.name} · {b.bpm} BPM</option>
              ))}
            </select>
          </label>
          <label class="field" style={{ flex: '0 1 150px' }}>
            <span class="muted">Every</span>
            <select value={s.wordGenBeats} onChange={(e) => settingsStore.set({ wordGenBeats: Number((e.target as HTMLSelectElement).value) })} disabled={running}>
              {[2, 4, 8, 16].map((n) => <option key={n} value={n}>{n} beats</option>)}
            </select>
          </label>
        </div>
        <div class="row-actions">
          <button class="btn" onClick={running ? stop : () => void start()} disabled={!idx} data-testid="wordgen-drop">
            <Icon name={running ? 'pause' : 'play'} /> {running ? 'Stop' : 'Start word drop'}
          </button>
        </div>
      </section>
    </main>
  );
}
