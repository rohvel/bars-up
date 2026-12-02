import { useEffect, useRef, useState } from 'preact/hooks';
import { ACCEPT_ATTR, importFiles, isAudioFile, suggestCategory, type ImportProgress } from '../../audio/importer/importer';
import { CATEGORIES, categoryInfo } from '../../audio/beats/dsl';
import {
  deleteAllTracks,
  deleteTrack,
  exportLibrary,
  importLibrary,
  requestPersistence,
  storageEstimate,
  updateTrack,
  type TrackMeta,
} from '../../storage/beatsDb';
import { libraryStore, toggleFavorite } from '../../storage/library';
import { settingsStore } from '../../storage/settings';
import { useStore } from '../../storage/store';
import { useTracks } from '../beatList';
import { Icon } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { toast } from '../components/Toast';
import { navigate } from '../router';
import { previewPlayer } from '../../audio/preview';
import { usePreviewRef } from '../components/BeatCard';

const fmtBytes = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(2)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`);

/** Reads files from a drop, including whole folders (webkitGetAsEntry). */
async function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  const items = Array.from(dt.items ?? []);
  const entries = items.map((i) => (i as DataTransferItem & { webkitGetAsEntry?: () => FileSystemEntry | null }).webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[];
  if (!entries.length) return Array.from(dt.files ?? []);
  const out: File[] = [];
  const walk = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      const f = await new Promise<File | null>((res) => (entry as FileSystemFileEntry).file(res, () => res(null)));
      if (f) out.push(f);
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((res) => reader.readEntries(res, () => res([])));
        if (!batch.length) break;
        for (const e of batch) await walk(e);
      }
    }
  };
  for (const e of entries) await walk(e);
  return out;
}

export function MyBeats() {
  const { tracks, loaded } = useTracks();
  const lib = useStore(libraryStore);
  const settings = useStore(settingsStore);
  const playingRef = usePreviewRef();
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [drag, setDrag] = useState(false);
  const [est, setEst] = useState<{ usage: number; quota: number } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [suggest, setSuggest] = useState<Array<{ id: string; title: string; bpm: number; cat: string; on: boolean }> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const dirInput = useRef<HTMLInputElement>(null);
  const jsonInput = useRef<HTMLInputElement>(null);

  const refreshStorage = () => {
    void storageEstimate().then(setEst);
    void navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  };
  useEffect(refreshStorage, [tracks.length]);
  useEffect(() => () => previewPlayer.stop(), []);
  useEffect(() => {
    const el = dirInput.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

  const runImport = async (files: File[]) => {
    const audio = files.filter(isAudioFile);
    if (!audio.length) return toast('No audio in there. We take mp3, wav, m4a, ogg and flac.');
    abortRef.current = new AbortController();
    setProgress({ done: 0, total: audio.length, failed: 0, current: audio[0]!.name });
    const res = await importFiles(audio, setProgress, abortRef.current.signal);
    setProgress(null);
    abortRef.current = null;
    const msg = `Imported ${res.added.length} ${res.added.length === 1 ? 'beat' : 'beats'}${res.failed.length ? `, ${res.failed.length} could not be read` : ''}.`;
    toast(msg);
    if (res.added.length) void requestPersistence().then(() => refreshStorage());
  };

  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    if (!e.dataTransfer) return;
    void runImport(await filesFromDrop(e.dataTransfer));
  };

  const autoCategorize = () => {
    const list = tracks.map((t) => ({ id: t.id, title: t.title, bpm: t.bpm, cat: suggestCategory(t.bpm), on: !t.category }));
    if (!list.length) return toast('Import some beats first.');
    setSuggest(list);
  };

  const applySuggestions = async () => {
    if (!suggest) return;
    let n = 0;
    for (const s of suggest) {
      if (!s.on) continue;
      await updateTrack(s.id, { category: s.cat });
      n++;
    }
    setSuggest(null);
    toast(`Categorized ${n} ${n === 1 ? 'beat' : 'beats'}.`);
  };

  const doExport = async () => {
    const data = await exportLibrary();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bars-up-library-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const doImportJson = async (f: File) => {
    try {
      const n = await importLibrary(JSON.parse(await f.text()));
      toast(n ? `Restored settings for ${n} ${n === 1 ? 'beat' : 'beats'}.` : 'No matching beats here. Import the audio first, then the JSON.');
    } catch {
      toast('That file is not a BARS UP library export.');
    }
  };

  const removeAll = async () => {
    if (!confirm(`Delete all ${tracks.length} imported beats from this browser? This can't be undone.`)) return;
    previewPlayer.stop();
    await deleteAllTracks();
    if (settings.beatRef.startsWith('t:')) settingsStore.set({ beatRef: 'b:boom-bap-01' });
    toast('All imported beats deleted.');
  };

  const remove = async (t: TrackMeta) => {
    if (!confirm(`Delete "${t.title}" from this browser?`)) return;
    if (playingRef === `t:${t.id}`) previewPlayer.stop();
    await deleteTrack(t.id);
    if (settings.beatRef === `t:${t.id}`) settingsStore.set({ beatRef: 'b:boom-bap-01' });
  };

  const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0;

  return (
    <main class="screen mybeats" id="main">
      <ScreenHeader title="My Beats" />
      <p class="note">
        <Icon name="info" size={18} /> Your files stay in this browser (IndexedDB). Nothing is uploaded, ever.
      </p>

      <section
        class={`dropzone${drag ? ' is-drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        data-testid="dropzone"
      >
        <Icon name="upload" size={34} />
        <p class="dropzone__title">Drop beats or a whole folder here</p>
        <p class="muted">mp3 · wav · m4a · ogg · flac. We detect BPM and beat 1 for you.</p>
        <div class="row-actions" style={{ justifyContent: 'center' }}>
          <button class="btn btn--primary" onClick={() => fileInput.current?.click()} disabled={!!progress}>
            <Icon name="music" /> Choose files
          </button>
          <button class="btn" onClick={() => dirInput.current?.click()} disabled={!!progress}>
            <Icon name="folder" /> Choose folder
          </button>
        </div>
        <input ref={fileInput} type="file" accept={ACCEPT_ATTR} multiple hidden data-testid="file-input" onChange={(e) => {
          const el = e.target as HTMLInputElement;
          void runImport(Array.from(el.files ?? []));
          el.value = '';
        }} />
        <input ref={dirInput} type="file" multiple hidden data-testid="dir-input" onChange={(e) => {
          const el = e.target as HTMLInputElement;
          void runImport(Array.from(el.files ?? []));
          el.value = '';
        }} />
      </section>

      {progress && (
        <section class="card" aria-live="polite" data-testid="import-progress">
          <div class="progress-head">
            <strong>Importing {progress.done} / {progress.total}</strong>
            <button class="btn btn--ghost btn--sm" onClick={() => abortRef.current?.abort()}>Stop</button>
          </div>
          <div class="pbar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div class="pbar__fill" style={{ transform: `scaleX(${pct / 100})` }} />
          </div>
          <p class="hint">{progress.current}{progress.failed ? ` · ${progress.failed} failed` : ''}</p>
        </section>
      )}

      <section class="card storage">
        <div>
          <h2 class="label">Storage</h2>
          <p data-testid="storage">
            {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}
            {est ? ` · ${fmtBytes(est.usage)} used of ${fmtBytes(est.quota)}` : ''}
            {persisted ? ' · persistent' : persisted === false ? ' · may be cleared if space runs low' : ''}
          </p>
        </div>
        <div class="row-actions">
          {persisted === false && (
            <button class="btn btn--sm" onClick={() => void requestPersistence().then(refreshStorage)}>Keep my beats</button>
          )}
          <button class="btn btn--sm btn--danger" onClick={removeAll} disabled={!tracks.length}>
            <Icon name="trash" size={18} /> Delete all
          </button>
        </div>
      </section>

      <section class="card">
        <h2 class="label">Bulk tools</h2>
        <div class="row-actions">
          <button class="btn btn--sm" onClick={autoCategorize} data-testid="auto-cat">Auto-categorize by BPM</button>
          <button class="btn btn--sm" onClick={doExport} disabled={!tracks.length}><Icon name="download" size={18} /> Export library JSON</button>
          <button class="btn btn--sm" onClick={() => jsonInput.current?.click()}><Icon name="upload" size={18} /> Import library JSON</button>
          <input ref={jsonInput} type="file" accept="application/json,.json" hidden onChange={(e) => {
            const el = e.target as HTMLInputElement;
            const f = el.files?.[0];
            if (f) void doImportJson(f);
            el.value = '';
          }} />
        </div>
        <p class="hint">The JSON holds titles, BPM, beat 1, categories and loops. No audio.</p>
      </section>

      {suggest && (
        <section class="card" data-testid="suggestions">
          <h2 class="label">Suggested categories</h2>
          <p class="desc">Based on tempo. Untick anything that feels wrong, then apply.</p>
          <ul class="suggest">
            {suggest.map((s, i) => (
              <li key={s.id}>
                <label>
                  <input type="checkbox" checked={s.on} onChange={() => setSuggest((cur) => cur!.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))} />
                  <span class="suggest__title">{s.title}</span>
                  <span class="muted">{Math.round(s.bpm)} BPM</span>
                </label>
                <select value={s.cat} aria-label={`Category for ${s.title}`} onChange={(e) => setSuggest((cur) => cur!.map((x, j) => (j === i ? { ...x, cat: (e.target as HTMLSelectElement).value, on: true } : x)))}>
                  {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </li>
            ))}
          </ul>
          <div class="row-actions">
            <button class="btn btn--primary btn--sm" onClick={applySuggestions} data-testid="apply-cat">Apply</button>
            <button class="btn btn--ghost btn--sm" onClick={() => setSuggest(null)}>Cancel</button>
          </div>
        </section>
      )}

      <section class="tracklist" aria-label="Imported beats" data-testid="tracklist">
        {loaded && !tracks.length && <div class="empty"><p>No beats yet. Silence is a beat too, but not a good one.</p></div>}
        {tracks.map((t) => {
          const ref = `t:${t.id}`;
          const fav = lib.favorites.includes(ref) || t.favorite;
          const cat = categoryInfo(t.category);
          return (
            <article class={`track${settings.beatRef === ref ? ' is-selected' : ''}`} key={t.id} data-testid="track-row">
              <button class="iconbtn iconbtn--sm" onClick={() => (playingRef === ref ? previewPlayer.stop() : void previewPlayer.play(ref))} aria-label={playingRef === ref ? `Stop ${t.title}` : `Preview ${t.title}`}>
                <Icon name={playingRef === ref ? 'pause' : 'play'} size={18} />
              </button>
              <button class="track__main" onClick={() => settingsStore.set({ beatRef: ref, bpmOverride: null })} aria-label={`Use ${t.title}`}>
                <span class="track__title">{t.title}</span>
                <span class="track__meta">
                  {t.artist && <span>{t.artist}</span>}
                  <span data-testid="track-bpm">{Math.round(t.bpm * 10) / 10} BPM</span>
                  <span style={{ color: cat?.color }}>{cat?.short ?? (t.category || 'Uncategorized')}</span>
                </span>
              </button>
              <button class={`iconbtn iconbtn--sm${fav ? ' is-fav' : ''}`} onClick={() => toggleFavorite(ref)} aria-pressed={fav} aria-label={fav ? `Unfavorite ${t.title}` : `Favorite ${t.title}`}>
                <Icon name="star" filled={fav} size={18} />
              </button>
              <button class="iconbtn iconbtn--sm" onClick={() => navigate(`/my-beats/edit?id=${t.id}`)} aria-label={`Edit ${t.title}`} data-testid="edit-track">
                <Icon name="edit" size={18} />
              </button>
              <button class="iconbtn iconbtn--sm" onClick={() => void remove(t)} aria-label={`Delete ${t.title}`}>
                <Icon name="trash" size={18} />
              </button>
            </article>
          );
        })}
      </section>
    </main>
  );
}
