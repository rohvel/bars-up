import { useEffect } from 'preact/hooks';
import { settingsStore } from '../../storage/settings';
import { statsStore } from '../../storage/stats';
import { streakStore } from '../../storage/streaks';
import { useStore } from '../../storage/store';
import { ScreenHeader } from '../components/ScreenHeader';
import { toast } from '../components/Toast';
import { navigate } from '../router';
import { LogoMark } from '../../brand/LogoMark';
import { Wordmark } from '../../brand/Wordmark';

function Toggle({ label, desc, checked, onChange, testid }: { label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void; testid?: string }) {
  return (
    <div class="setting">
      <div>
        <div class="setting__label">{label}</div>
        {desc && <p class="desc">{desc}</p>}
      </div>
      <label class="switch">
        <input type="checkbox" checked={checked} onChange={(e) => onChange((e.target as HTMLInputElement).checked)} data-testid={testid} />
        <span class="switch__track" aria-hidden="true" />
        <span class="sr-only">{label}</span>
      </label>
    </div>
  );
}

export function Settings() {
  const s = useStore(settingsStore);
  useEffect(() => {
    if (location.hash.includes('about')) setTimeout(() => document.getElementById('about')?.scrollIntoView(), 50);
  }, []);
  const reduced = s.reducedMotion === null ? 'system' : s.reducedMotion ? 'on' : 'off';

  return (
    <main class="screen settings" id="main">
      <ScreenHeader title="Settings" />
      <section class="card stack">
        <Toggle label="Clean mode" desc="Keeps profanity out of the words and the dictionary. Slurs are always removed." checked={s.clean} onChange={(v) => settingsStore.set({ clean: v })} testid="clean-toggle" />
        <Toggle label="Metronome during songs" desc="A click on every beat while you rap. The count-in always clicks." checked={s.metronome} onChange={(v) => settingsStore.set({ metronome: v })} />
      </section>

      <section class="card stack">
        <div class="setting setting--col">
          <div class="setting__label">Audio offset: <strong data-testid="offset-value">{s.audioOffsetMs > 0 ? '+' : ''}{s.audioOffsetMs} ms</strong></div>
          <p class="desc">If the ball looks early or late against the beat (Bluetooth headphones!), slide it until it feels locked. Or calibrate.</p>
          <input type="range" min={-200} max={200} step={1} value={s.audioOffsetMs} onInput={(e) => settingsStore.set({ audioOffsetMs: Number((e.target as HTMLInputElement).value) })} aria-label="Audio offset in milliseconds" />
          <div class="row-actions">
            <button class="btn btn--sm" onClick={() => navigate('/calibrate')}>Calibrate (tap along)</button>
            <button class="btn btn--sm btn--ghost" onClick={() => settingsStore.set({ audioOffsetMs: 0 })}>Reset</button>
          </div>
        </div>
        <div class="setting setting--col">
          <div class="setting__label">Music volume {Math.round(s.musicVolume * 100)}%</div>
          <input type="range" min={0} max={1} step={0.01} value={s.musicVolume} onInput={(e) => settingsStore.set({ musicVolume: Number((e.target as HTMLInputElement).value) })} aria-label="Music volume" />
        </div>
        <div class="setting setting--col">
          <div class="setting__label">Metronome volume {Math.round(s.metronomeVolume * 100)}%</div>
          <input type="range" min={0} max={1} step={0.01} value={s.metronomeVolume} onInput={(e) => settingsStore.set({ metronomeVolume: Number((e.target as HTMLInputElement).value) })} aria-label="Metronome volume" />
        </div>
      </section>

      <section class="card stack">
        <div class="setting setting--col">
          <div class="setting__label" id="rm-label">Reduced motion</div>
          <div class="seg seg--tight" role="radiogroup" aria-labelledby="rm-label">
            {(['system', 'on', 'off'] as const).map((v) => (
              <button key={v} role="radio" aria-checked={reduced === v} class={`seg__opt${reduced === v ? ' is-on' : ''}`} onClick={() => settingsStore.set({ reducedMotion: v === 'system' ? null : v === 'on' })}>
                <span>{v === 'system' ? 'System' : v === 'on' ? 'On' : 'Off'}</span>
              </button>
            ))}
          </div>
          <p class="desc">On: no pulses or easing, and the ball becomes a static highlight.</p>
        </div>
        <div class="setting setting--col">
          <div class="setting__label" id="theme-label">Theme</div>
          <div class="seg seg--tight" role="radiogroup" aria-labelledby="theme-label">
            {(['dark', 'light'] as const).map((v) => (
              <button key={v} role="radio" aria-checked={s.theme === v} class={`seg__opt${s.theme === v ? ' is-on' : ''}`} onClick={() => settingsStore.set({ theme: v })} data-testid={`theme-${v}`}>
                <span>{v === 'dark' ? 'Dark' : 'Light'}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section class="card stack">
        <div class="setting">
          <div>
            <div class="setting__label">Reset stats</div>
            <p class="desc">Clears sessions, streaks and the daily record on this device.</p>
          </div>
          <button
            class="btn btn--sm btn--danger"
            onClick={() => {
              if (!confirm('Reset all stats and streaks? This cannot be undone.')) return;
              statsStore.reset();
              streakStore.reset();
              toast('Stats reset. Fresh notebook.');
            }}
          >
            Reset
          </button>
        </div>
      </section>

      <section class="card about" id="about">
        <div class="about__brand">
          <LogoMark size={56} animate={false} />
          <Wordmark size="md" />
        </div>
        <p class="about__tag">Land it on the four.</p>
        <p class="desc">A free freestyle trainer that runs entirely in your browser. No accounts, no tracking, works offline.</p>
        <h3 class="label" style={{ marginTop: '16px' }}>Credits</h3>
        <ul class="credits">
          <li>Rhymes and pronunciations: the <a href="http://www.speech.cs.cmu.edu/cgi-bin/cmudict" target="_blank" rel="noopener">CMU Pronouncing Dictionary</a> (Carnegie Mellon University, BSD-style license).</li>
          <li>Word frequencies: <a href="https://github.com/first20hours/google-10000-english" target="_blank" rel="noopener">google-10000-english</a>. Common-word filter: SCOWL via wordlist-english.</li>
          <li>Profanity lists for Clean mode: leo-profanity and badwords-list.</li>
          <li>Fonts: Anton and Inter (SIL Open Font License), self-hosted.</li>
          <li>Tempo detection: web-audio-beat-detector. Tag reading: music-metadata.</li>
          <li>All 100 built-in beats are synthesized live with the Web Audio API. No samples.</li>
        </ul>
        <p class="hint">Imported beats and recordings never leave this device.</p>
      </section>
    </main>
  );
}
