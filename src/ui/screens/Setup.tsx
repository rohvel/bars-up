import { useEffect, useState } from 'preact/hooks';
import { settingsStore, type LengthChoice } from '../../storage/settings';
import { useStore } from '../../storage/store';
import { DIFFICULTIES, DIFFICULTY_INFO } from '../../game/schemes';
import { navigate, type Route } from '../router';
import { Icon } from '../components/Icon';
import { TapTempoButton } from '../components/TapTempo';
import { useAllBeats, type BeatEntry } from '../beatList';
import { launchSession } from '../launch';
import { toast } from '../components/Toast';
import { ScreenHeader } from '../components/ScreenHeader';
import { previewPlayer } from '../../audio/preview';

const LENGTHS: LengthChoice[] = [8, 16, 32, 64, 'full'];

export function BeatCardMini({ entry, onPrev, onNext }: { entry: BeatEntry | undefined; onPrev: () => void; onNext: () => void }) {
  return (
    <div class="beatpick">
      <button class="iconbtn" onClick={onPrev} aria-label="Previous beat">
        <Icon name="back" />
      </button>
      <button class="beatpick__card" onClick={() => navigate('/library')} aria-label={`Current beat: ${entry?.name ?? 'none'}. Open the beat library.`} data-testid="beat-card">
        <span class="beatpick__stripe" style={{ background: entry?.color }} />
        <span class="beatpick__body">
          <span class="beatpick__cat">{entry?.categoryName ?? 'Beat'}</span>
          <span class="beatpick__name">{entry?.name ?? 'Pick a beat'}</span>
          <span class="beatpick__meta">
            {entry ? `${entry.bpm} BPM${entry.halfTime ? ' · half-time' : ''}${entry.key ? ` · ${entry.key}` : ''}${entry.artist ? ` · ${entry.artist}` : ''}` : ''}
          </span>
        </span>
        <span class="beatpick__go">Library <Icon name="next" size={16} /></span>
      </button>
      <button class="iconbtn" onClick={onNext} aria-label="Next beat">
        <Icon name="next" />
      </button>
    </div>
  );
}

export function Setup({ route }: { route: Route }) {
  const s = useStore(settingsStore);
  const mode = route.params.get('mode') === 'endless' ? 'endless' : 'normal';
  const { entries } = useAllBeats();
  const idx = Math.max(0, entries.findIndex((e) => e.ref === s.beatRef));
  const entry = entries.find((e) => e.ref === s.beatRef) ?? entries[0];
  const [busy, setBusy] = useState(false);

  const cycle = (d: number) => {
    if (!entries.length) return;
    const next = entries[(idx + d + entries.length) % entries.length]!;
    settingsStore.set({ beatRef: next.ref, bpmOverride: null });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        cycle(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        cycle(1);
      } else if (e.key === 'Escape') navigate('/');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => () => previewPlayer.stop(), []);

  const bpm = s.bpmOverride ?? entry?.laneBpm ?? 90;
  const go = async () => {
    setBusy(true);
    previewPlayer.stop();
    try {
      await launchSession({ mode });
    } catch (e) {
      console.warn(e);
      toast('Could not load that beat. Pick another one?');
      setBusy(false);
    }
  };

  return (
    <main class="screen setup" id="main">
      <ScreenHeader title={mode === 'endless' ? 'Endless' : 'Set it up'} />
      <section class="card">
        <h2 class="label">Beat</h2>
        <BeatCardMini entry={entry} onPrev={() => cycle(-1)} onNext={() => cycle(1)} />
        <p class="hint">Use ← / → to flip through beats.</p>
      </section>

      <section class="card">
        <h2 class="label">Tempo</h2>
        <div class="tempo">
          <div class="tempo__value" data-testid="bpm">
            <span class="bignum">{Math.round(bpm)}</span>
            <span class="muted">BPM{entry?.halfTime && s.bpmOverride === null ? ' (half-time feel)' : ''}</span>
          </div>
          <TapTempoButton onBpm={(b) => settingsStore.set({ bpmOverride: Math.max(60, Math.min(180, Math.round(b))) })} />
        </div>
        <div class="row-actions">
          <label class="slider">
            <span class="sr-only">Tempo</span>
            <input
              type="range"
              min={60}
              max={180}
              step={1}
              value={Math.round(bpm)}
              onInput={(e) => settingsStore.set({ bpmOverride: Number((e.target as HTMLInputElement).value) })}
              aria-label="Tempo in BPM"
            />
          </label>
          {s.bpmOverride !== null && (
            <button class="btn btn--ghost btn--sm" onClick={() => settingsStore.set({ bpmOverride: null })}>
              Reset to {Math.round(entry?.laneBpm ?? 90)}
            </button>
          )}
        </div>
        {s.bpmOverride !== null && entry?.kind === 'track' && Math.round(s.bpmOverride) !== Math.round(entry.laneBpm) && (
          <p class="warn">Heads up: imported tracks change pitch when you change their tempo.</p>
        )}
      </section>

      <section class="card">
        <h2 class="label" id="diff-label">Difficulty</h2>
        <div class="seg" role="radiogroup" aria-labelledby="diff-label">
          {DIFFICULTIES.map((d) => (
            <button
              key={d}
              role="radio"
              aria-checked={s.difficulty === d}
              class={`seg__opt${s.difficulty === d ? ' is-on' : ''}`}
              onClick={() => settingsStore.set({ difficulty: d })}
              data-testid={`diff-${d}`}
            >
              <span>{DIFFICULTY_INFO[d].label}</span>
              <small>{DIFFICULTY_INFO[d].scheme}</small>
            </button>
          ))}
        </div>
        <p class="desc">{DIFFICULTY_INFO[s.difficulty].blurb}</p>
      </section>

      {mode === 'normal' ? (
        <section class="card">
          <h2 class="label" id="len-label">Length</h2>
          <div class="seg seg--tight" role="radiogroup" aria-labelledby="len-label">
            {LENGTHS.map((l) => (
              <button
                key={String(l)}
                role="radio"
                aria-checked={s.length === l}
                class={`seg__opt${s.length === l ? ' is-on' : ''}`}
                onClick={() => settingsStore.set({ length: l })}
                data-testid={`len-${l}`}
              >
                <span>{l === 'full' ? 'Full' : l}</span>
                <small>{l === 'full' ? (entry?.kind === 'track' ? 'track' : '96 bars') : 'bars'}</small>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section class="card">
          <h2 class="label">Auto-switch beat</h2>
          <div class="seg seg--tight" role="radiogroup" aria-label="Auto-switch beat every N bars">
            {[0, 8, 16, 32].map((n) => (
              <button key={n} role="radio" aria-checked={s.autoSwitchEvery === n} class={`seg__opt${s.autoSwitchEvery === n ? ' is-on' : ''}`} onClick={() => settingsStore.set({ autoSwitchEvery: n })}>
                <span>{n ? n : 'Off'}</span>
                <small>{n ? 'bars' : ''}</small>
              </button>
            ))}
          </div>
          <p class="desc">Swaps to another beat in the same category with a 1-bar drum fill. Built-in beats only.</p>
        </section>
      )}

      <section class="card card--row">
        <div>
          <h2 class="label">REC</h2>
          <p class="desc">Record a video with your camera, the lane and the beat. Recordings stay on your device. Nothing is uploaded.</p>
        </div>
        <label class="switch">
          <input type="checkbox" checked={s.rec} onChange={(e) => settingsStore.set({ rec: (e.target as HTMLInputElement).checked })} data-testid="rec-toggle" />
          <span class="switch__track" aria-hidden="true" />
          <span class="sr-only">Record video</span>
        </label>
      </section>

      <section class="card card--row">
        <div>
          <h2 class="label">Click track</h2>
          <p class="desc">Metronome on every beat while you rap.</p>
        </div>
        <label class="switch">
          <input type="checkbox" checked={s.metronome} onChange={(e) => settingsStore.set({ metronome: (e.target as HTMLInputElement).checked })} />
          <span class="switch__track" aria-hidden="true" />
          <span class="sr-only">Metronome during the song</span>
        </label>
      </section>

      <div class="sticky-cta">
        <button class="btn btn--primary btn--xl" onClick={go} disabled={busy} data-testid="start">
          {busy ? 'Loading…' : 'DROP IN'}
        </button>
      </div>
    </main>
  );
}
