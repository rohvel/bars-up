import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../../audio/engine';
import { scheduleClick } from '../../audio/metronome';
import { CATEGORIES } from '../../audio/beats/dsl';
import { barsAvailable } from '../../audio/importer/trackPlayer';
import { decodeTrack, getTrack, timingOf, updateTrack, type TrackMeta } from '../../storage/beatsDb';
import { libraryStore, toggleFavorite } from '../../storage/library';
import { settingsStore } from '../../storage/settings';
import { useStore } from '../../storage/store';
import { Icon } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { TapTempoButton } from '../components/TapTempo';
import { Waveform } from '../components/Waveform';
import { toast } from '../components/Toast';
import { navigate, type Route } from '../router';
import { previewPlayer } from '../../audio/preview';

interface Playing { src: AudioBufferSourceNode; clicks: OscillatorNode[]; t0: number; offset: number; gain: GainNode }

const fmt = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

export function BeatEditor({ route }: { route: Route }) {
  const id = route.params.get('id') ?? '';
  const lib = useStore(libraryStore);
  const [meta, setMeta] = useState<TrackMeta | null>(null);
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [playing, setPlaying] = useState(false);
  const [withClick, setWithClick] = useState(true);
  const [customCat, setCustomCat] = useState(false);
  const playRef = useRef<Playing | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const metaRef = useRef<TrackMeta | null>(null);
  metaRef.current = meta;

  useEffect(() => {
    previewPlayer.stop();
    let alive = true;
    void (async () => {
      const m = await getTrack(id);
      if (!alive) return;
      if (!m) {
        toast('That beat is gone.');
        navigate('/my-beats', true);
        return;
      }
      setMeta(m);
      setCustomCat(!!m.category && !CATEGORIES.some((c) => c.id === m.category));
      try {
        if (engine.silent) throw new Error('no audio');
        const buf = await decodeTrack(engine.ensure(), id);
        if (alive) setBuffer(buf);
      } catch {
        toast('Could not decode this file in this browser.');
      }
    })();
    return () => {
      alive = false;
      stop();
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        const m = metaRef.current;
        if (m) void updateTrack(m.id, m);
      }
    };
  }, [id]);

  const patch = (p: Partial<TrackMeta>, immediate = true) => {
    setMeta((m) => {
      if (!m) return m;
      const next = { ...m, ...p };
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        saveTimer.current = null;
        void updateTrack(next.id, next);
      }, immediate ? 0 : 400);
      return next;
    });
    if (playRef.current && ('bpm' in p || 'downbeat' in p)) {
      const pos = playhead();
      setTimeout(() => play(Math.max(0, pos)), 0);
    }
  };

  const stop = () => {
    const p = playRef.current;
    if (!p) return;
    const ctx = engine.ensure();
    const t = ctx.currentTime;
    p.gain.gain.setValueAtTime(p.gain.gain.value, t);
    p.gain.gain.linearRampToValueAtTime(0, t + 0.05);
    try {
      p.src.stop(t + 0.06);
    } catch {
      /* ignore */
    }
    p.clicks.forEach((c) => {
      try {
        c.stop();
      } catch {
        /* ignore */
      }
    });
    playRef.current = null;
    setPlaying(false);
  };

  const play = (from: number) => {
    const m = metaRef.current;
    if (!buffer || !m) return;
    stop();
    void engine.unlock();
    const ctx = engine.ensure();
    const gain = ctx.createGain();
    gain.connect(engine.chain!.musicIn);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(gain);
    const t0 = ctx.currentTime + 0.06;
    const offset = Math.max(0, Math.min(buffer.duration - 0.05, from));
    src.start(t0, offset);
    src.onended = () => {
      if (playRef.current?.src === src) {
        playRef.current = null;
        setPlaying(false);
      }
    };
    const clicks: OscillatorNode[] = [];
    if (withClick && m.bpm > 0) {
      const beat = 60 / m.bpm;
      const firstK = Math.ceil((offset - m.downbeat) / beat);
      for (let k = firstK; k < firstK + 96; k++) {
        const bt = m.downbeat + k * beat;
        if (bt > buffer.duration) break;
        const when = t0 + (bt - offset);
        clicks.push(scheduleClick(ctx, engine.chain!.metroIn, when, ((k % 4) + 4) % 4 === 0, 0.9));
      }
    }
    playRef.current = { src, clicks, t0, offset, gain };
    setPlaying(true);
  };

  const playhead = (): number => {
    const p = playRef.current;
    if (!p) return -1;
    const ctx = engine.ensure();
    return p.offset + (ctx.currentTime - engine.latency() - p.t0);
  };

  const setBeatOne = () => {
    const h = playhead();
    if (h < 0) {
      play(Math.max(0, (meta?.downbeat ?? 0) - 2));
      toast('Playing. Tap "Set beat 1" right on the first downbeat.');
      return;
    }
    patch({ downbeat: Math.max(0, Math.round(h * 1000) / 1000) });
    toast(`Beat 1 set at ${fmt(h)}`);
  };

  if (!meta) return <main class="screen" id="main"><ScreenHeader title="Edit beat" back="/my-beats" /><p class="muted">Loading…</p></main>;

  const ref = `t:${meta.id}`;
  const fav = lib.favorites.includes(ref);
  const beat = 60 / meta.bpm;
  const zoomFrom = Math.max(0, meta.downbeat - beat * 4);
  const zoomTo = Math.min(meta.duration, meta.downbeat + beat * 4 * 8);
  const bars = barsAvailable(timingOf(meta), meta.duration);

  return (
    <main class="screen editor" id="main">
      <ScreenHeader
        title="Edit beat"
        back="/my-beats"
        right={
          <button class={`iconbtn${fav ? ' is-fav' : ''}`} onClick={() => { toggleFavorite(ref); void updateTrack(meta.id, { favorite: !fav }); }} aria-pressed={fav} aria-label={fav ? 'Unfavorite' : 'Favorite'}>
            <Icon name="star" filled={fav} />
          </button>
        }
      />
      <section class="card form">
        <label class="field">
          <span class="label">Title</span>
          <input type="text" value={meta.title} onInput={(e) => patch({ title: (e.target as HTMLInputElement).value }, false)} />
        </label>
        <label class="field">
          <span class="label">Artist</span>
          <input type="text" value={meta.artist} placeholder="Unknown" onInput={(e) => patch({ artist: (e.target as HTMLInputElement).value }, false)} />
        </label>
        <label class="field">
          <span class="label">Category</span>
          <select
            value={customCat ? '__custom' : meta.category}
            onChange={(e) => {
              const v = (e.target as HTMLSelectElement).value;
              if (v === '__custom') {
                setCustomCat(true);
                patch({ category: 'Custom' });
              } else {
                setCustomCat(false);
                patch({ category: v });
              }
            }}
          >
            <option value="">Uncategorized</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value="__custom">Custom…</option>
          </select>
        </label>
        {customCat && (
          <label class="field">
            <span class="label">Custom category</span>
            <input type="text" value={meta.category} onInput={(e) => patch({ category: (e.target as HTMLInputElement).value.slice(0, 24) }, false)} />
          </label>
        )}
        <label class="field">
          <span class="label">Tags (comma separated)</span>
          <input type="text" value={meta.tags.join(', ')} placeholder="dark, piano, 2am" onInput={(e) => patch({ tags: (e.target as HTMLInputElement).value.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12) }, false)} />
        </label>
      </section>

      <section class="card">
        <h2 class="label">Tempo</h2>
        <div class="tempo">
          <label class="tempo__value">
            <input
              class="bpm-input"
              type="number"
              min={60}
              max={180}
              step={0.1}
              value={meta.bpm}
              onChange={(e) => {
                const v = Number((e.target as HTMLInputElement).value);
                if (v >= 30 && v <= 300) patch({ bpm: Math.round(v * 10) / 10 });
              }}
              aria-label="BPM"
              data-testid="editor-bpm"
            />
            <span class="muted">BPM (detected {meta.detectedBpm})</span>
          </label>
          <TapTempoButton onBpm={(b) => patch({ bpm: Math.round(b * 10) / 10 })} />
        </div>
        <div class="row-actions">
          <button class="btn btn--sm" onClick={() => patch({ bpm: Math.round(meta.bpm * 5) / 10 })} disabled={meta.bpm / 2 < 30}>Half time ÷2</button>
          <button class="btn btn--sm" onClick={() => patch({ bpm: Math.round(meta.bpm * 20) / 10 })} disabled={meta.bpm * 2 > 300}>Double time ×2</button>
        </div>
      </section>

      <section class="card">
        <h2 class="label">Beat 1 + grid</h2>
        <p class="desc">Pink line = beat 1. White lines = bars. Play with the click and nudge until the click sits on the kick.</p>
        <Waveform buffer={buffer} peaks={meta.peaks} duration={meta.duration} from={zoomFrom} to={zoomTo} bpm={meta.bpm} downbeat={meta.downbeat} playhead={playhead} onSeek={(t) => play(t)} height={96} label="Zoomed waveform around beat 1 with the beat grid" />
        <Waveform buffer={buffer} peaks={meta.peaks} duration={meta.duration} bpm={meta.bpm} downbeat={meta.downbeat} trimStart={meta.trimStart} trimEnd={meta.trimEnd} loopStart={meta.loopStart} loopEnd={meta.loopEnd} playhead={playhead} onSeek={(t) => play(t)} height={56} label="Full track waveform. Tap to play from a point." />
        <div class="row-actions">
          <button class="btn btn--primary" onClick={() => (playing ? stop() : play(Math.max(0, meta.downbeat - beat * 4)))} disabled={!buffer} data-testid="editor-play">
            <Icon name={playing ? 'pause' : 'play'} /> {playing ? 'Stop' : 'Play'}
          </button>
          <button class="btn" onClick={setBeatOne} disabled={!buffer} data-testid="set-beat-1">Set beat 1</button>
          <button class="btn btn--sm" onClick={() => patch({ downbeat: Math.max(0, Math.round((meta.downbeat - 0.01) * 1000) / 1000) })} aria-label="Nudge beat 1 earlier by 10 milliseconds">−10 ms</button>
          <button class="btn btn--sm" onClick={() => patch({ downbeat: Math.round((meta.downbeat + 0.01) * 1000) / 1000 })} aria-label="Nudge beat 1 later by 10 milliseconds">+10 ms</button>
          <label class="check">
            <input type="checkbox" checked={withClick} onChange={(e) => setWithClick((e.target as HTMLInputElement).checked)} /> Click
          </label>
        </div>
        <p class="hint">Beat 1 at {fmt(meta.downbeat)} · {bars} full bars available</p>
      </section>

      <section class="card">
        <h2 class="label">Trim + loop</h2>
        <label class="field">
          <span class="muted">Start {fmt(meta.trimStart)}</span>
          <input type="range" min={0} max={meta.duration} step={0.01} value={meta.trimStart} onInput={(e) => patch({ trimStart: Math.min(Number((e.target as HTMLInputElement).value), meta.trimEnd - 1) }, false)} aria-label="Trim start" />
        </label>
        <label class="field">
          <span class="muted">End {fmt(meta.trimEnd)}</span>
          <input type="range" min={0} max={meta.duration} step={0.01} value={meta.trimEnd} onInput={(e) => patch({ trimEnd: Math.max(Number((e.target as HTMLInputElement).value), meta.trimStart + 1) }, false)} aria-label="Trim end" />
        </label>
        <div class="row-actions">
          <button class="btn btn--sm" onClick={() => { const h = playhead(); if (h >= 0) patch({ loopStart: Math.round(h * 100) / 100 }); else toast('Play the track, then set the loop start.'); }}>Loop start here</button>
          <button class="btn btn--sm" onClick={() => { const h = playhead(); if (h >= 0) patch({ loopEnd: Math.round(h * 100) / 100 }); else toast('Play the track, then set the loop end.'); }}>Loop end here</button>
          <button class="btn btn--sm btn--ghost" onClick={() => patch({ loopStart: null, loopEnd: null })}>Auto loop</button>
        </div>
        <p class="hint">
          {meta.loopStart != null || meta.loopEnd != null
            ? `Loop ${fmt(meta.loopStart ?? meta.downbeat)} → ${fmt(meta.loopEnd ?? meta.trimEnd)}, snapped to whole bars.`
            : 'Auto: long sessions loop whole bars from beat 1 to the trim end.'}
        </p>
      </section>

      <div class="sticky-cta">
        <button class="btn btn--primary btn--xl" onClick={() => { stop(); settingsStore.set({ beatRef: ref, bpmOverride: null }); navigate('/setup'); }} data-testid="use-track">
          USE THIS BEAT
        </button>
      </div>
    </main>
  );
}
