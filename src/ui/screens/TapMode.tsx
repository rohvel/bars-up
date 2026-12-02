import { useEffect, useState } from 'preact/hooks';
import { useTapTempo } from '../components/TapTempo';
import { ScreenHeader } from '../components/ScreenHeader';
import { settingsStore, type LengthChoice } from '../../storage/settings';
import { useStore } from '../../storage/store';
import { DIFFICULTIES, DIFFICULTY_INFO } from '../../game/schemes';
import { appState, launchSession } from '../launch';
import { toast } from '../components/Toast';

const LENGTHS: LengthChoice[] = [8, 16, 32, 64];

export function TapMode() {
  const s = useStore(settingsStore);
  const [bpm, setBpm] = useState<number | null>(appState.tapBpm);
  const { tap, count, reset } = useTapTempo((b) => setBpm(Math.max(60, Math.min(180, b))));
  const [pulse, setPulse] = useState(0);
  const length = s.length === 'full' ? 16 : s.length;

  const doTap = () => {
    tap();
    setPulse((p) => p + 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement && e.target.dataset.tap !== '1')) {
        e.preventDefault();
        if (!e.repeat) doTap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const go = async () => {
    if (!bpm) return;
    appState.tapBpm = bpm;
    try {
      await launchSession({ mode: 'tap', laneBpm: bpm, length });
    } catch {
      toast('Rhymes are still loading. Try again in a sec.');
    }
  };

  return (
    <main class="screen tapmode" id="main">
      <ScreenHeader title="Tap Mode" />
      <p class="desc">No beat, just you. Tap the pad (or hit Space) on every beat, at least 4 times. We lock your tempo and run a click track.</p>
      <button
        class="tappad"
        data-tap="1"
        onPointerDown={(e) => {
          e.preventDefault();
          doTap();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            doTap();
          }
        }}
        aria-label={`Tap pad. ${bpm ? `${Math.round(bpm)} BPM` : `${count} taps`}`}
        data-testid="tap-pad"
      >
        <span class="tappad__ring" key={pulse} aria-hidden="true" />
        <span class="tappad__bpm" data-testid="tap-bpm">{bpm ? Math.round(bpm) : count ? `${count}/4` : 'TAP'}</span>
        <span class="tappad__label">{bpm ? 'BPM' : 'on every beat'}</span>
      </button>
      <div class="row-actions" style={{ justifyContent: 'center' }}>
        <button class="btn btn--ghost btn--sm" onClick={() => { reset(); setBpm(null); }}>Reset taps</button>
      </div>
      <section class="card">
        <h2 class="label">Difficulty</h2>
        <div class="seg" role="radiogroup" aria-label="Difficulty">
          {DIFFICULTIES.map((d) => (
            <button key={d} role="radio" aria-checked={s.difficulty === d} class={`seg__opt${s.difficulty === d ? ' is-on' : ''}`} onClick={() => settingsStore.set({ difficulty: d })}>
              <span>{DIFFICULTY_INFO[d].label}</span>
              <small>{DIFFICULTY_INFO[d].scheme}</small>
            </button>
          ))}
        </div>
        <h2 class="label" style={{ marginTop: '16px' }}>Length</h2>
        <div class="seg seg--tight" role="radiogroup" aria-label="Length in bars">
          {LENGTHS.map((l) => (
            <button key={l} role="radio" aria-checked={length === l} class={`seg__opt${length === l ? ' is-on' : ''}`} onClick={() => settingsStore.set({ length: l })}>
              <span>{l}</span>
              <small>bars</small>
            </button>
          ))}
        </div>
      </section>
      <div class="sticky-cta">
        <button class="btn btn--primary btn--xl" disabled={!bpm} onClick={go} data-testid="tap-start">
          {bpm ? `DROP IN @ ${Math.round(bpm)}` : 'TAP 4+ TIMES'}
        </button>
      </div>
    </main>
  );
}
