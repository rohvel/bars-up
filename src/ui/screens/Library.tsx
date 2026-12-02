import { useEffect, useMemo, useState } from 'preact/hooks';
import { CATEGORIES } from '../../audio/beats/dsl';
import { previewPlayer } from '../../audio/preview';
import { libraryStore, toggleFavorite } from '../../storage/library';
import { settingsStore } from '../../storage/settings';
import { statsStore } from '../../storage/stats';
import { useStore } from '../../storage/store';
import { useAllBeats, type BeatEntry } from '../beatList';
import { BeatCard, usePreviewRef } from '../components/BeatCard';
import { Icon } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { VirtualGrid } from '../components/VirtualGrid';
import { toast } from '../components/Toast';
import { navigate, type Route } from '../router';

type Sort = 'name' | 'bpm' | 'recent' | 'plays';
type Speed = 'slow' | 'mid' | 'fast';
const SPEEDS: Array<{ id: Speed; label: string; test: (bpm: number) => boolean }> = [
  { id: 'slow', label: 'Slow < 85', test: (b) => b < 85 },
  { id: 'mid', label: 'Mid 85-110', test: (b) => b >= 85 && b <= 110 },
  { id: 'fast', label: 'Fast > 110', test: (b) => b > 110 },
];

export function Library({ route }: { route: Route }) {
  const { entries, tracks } = useAllBeats();
  const lib = useStore(libraryStore);
  const settings = useStore(settingsStore);
  const stats = useStore(statsStore);
  const playingRef = usePreviewRef();
  const [tab, setTab] = useState(route.params.get('tab') ?? 'all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('name');
  const [speeds, setSpeeds] = useState<Speed[]>([]);

  useEffect(() => () => previewPlayer.stop(), []);

  const customCats = useMemo(() => {
    const known = new Set(CATEGORIES.map((c) => c.id as string));
    return [...new Set(tracks.map((t) => t.category).filter((c) => c && !known.has(c)))].sort();
  }, [tracks]);

  const tabs = [
    { id: 'all', label: 'All' },
    { id: 'fav', label: '⭐ Favorites' },
    { id: 'mine', label: 'My Beats' },
    ...CATEGORIES.map((c) => ({ id: c.id as string, label: c.short })),
    ...customCats.map((c) => ({ id: `custom:${c}`, label: c })),
  ];

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = entries.filter((e) => {
      if (tab === 'fav' && !lib.favorites.includes(e.ref)) return false;
      if (tab === 'mine' && e.kind !== 'track') return false;
      if (tab.startsWith('custom:') && e.category !== tab.slice(7)) return false;
      if (!['all', 'fav', 'mine'].includes(tab) && !tab.startsWith('custom:') && e.category !== tab) return false;
      if (speeds.length && !speeds.some((s) => SPEEDS.find((x) => x.id === s)!.test(e.bpm))) return false;
      if (needle && ![e.name, e.artist, e.categoryName, ...e.tags].some((f) => f.toLowerCase().includes(needle))) return false;
      return true;
    });
    const plays = (e: BeatEntry) => stats.beatPlays[e.ref]?.count ?? 0;
    const recent = (e: BeatEntry) => Math.max(lib.lastPlayed[e.ref] ?? 0, stats.beatPlays[e.ref]?.last ?? 0);
    list = list.slice().sort((a, b) => {
      if (sort === "bpm") return a.bpm - b.bpm || a.name.localeCompare(b.name);
      if (sort === 'recent') return recent(b) - recent(a) || a.name.localeCompare(b.name);
      if (sort === 'plays') return plays(b) - plays(a) || a.name.localeCompare(b.name);
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [entries, tab, q, sort, speeds, lib, stats]);

  const select = (e: BeatEntry) => {
    settingsStore.set((s) => ({ ...s, beatRef: e.ref, bpmOverride: null, lastBeatByCategory: { ...s.lastBeatByCategory, [e.category]: e.ref, all: e.ref } }));
  };

  const shuffle = () => {
    if (!filtered.length) return toast('Nothing to shuffle. Loosen those filters.');
    const pool = filtered.length > 1 ? filtered.filter((e) => e.ref !== settings.beatRef) : filtered;
    const e = pool[Math.floor(Math.random() * pool.length)]!;
    select(e);
    toast(`Shuffled: ${e.name}`);
  };

  const selected = entries.find((e) => e.ref === settings.beatRef);
  const emptyMsg =
    tab === 'fav'
      ? 'No favorites yet. Tap a ⭐ and it lives here.'
      : tab === 'mine'
        ? 'No beats yet. Silence is a beat too, but not a good one.'
        : 'No beats match. Even the metronome is confused.';

  return (
    <main class="screen screen--wide library" id="main">
      <ScreenHeader
        title="Beat Library"
        back="/setup"
        right={
          <button class="btn btn--sm" onClick={shuffle} data-testid="shuffle">
            <Icon name="shuffle" size={18} /> Shuffle beat
          </button>
        }
      />
      <div class="tabs" role="tablist" aria-label="Beat categories">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            class={`tab${tab === t.id ? ' is-on' : ''}`}
            onClick={() => setTab(t.id)}
            data-testid={`tab-${t.id}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div class="libbar">
        <label class="search">
          <Icon name="search" size={18} />
          <span class="sr-only">Search beats</span>
          <input type="search" placeholder="Search name, artist, tag" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} data-testid="search" />
        </label>
        <label class="sortsel">
          <span class="sr-only">Sort by</span>
          <select value={sort} onChange={(e) => setSort((e.target as HTMLSelectElement).value as Sort)} data-testid="sort">
            <option value="name">Name</option>
            <option value="bpm">BPM</option>
            <option value="recent">Recently played</option>
            <option value="plays">Most played</option>
          </select>
        </label>
      </div>
      <div class="chips" role="group" aria-label="Tempo filters">
        {SPEEDS.map((s) => (
          <button
            key={s.id}
            class={`chip${speeds.includes(s.id) ? ' is-on' : ''}`}
            aria-pressed={speeds.includes(s.id)}
            onClick={() => setSpeeds((cur) => (cur.includes(s.id) ? cur.filter((x) => x !== s.id) : [...cur, s.id]))}
            data-testid={`speed-${s.id}`}
          >
            {s.label}
          </button>
        ))}
        <span class="muted libcount" data-testid="count">{filtered.length} beats</span>
      </div>
      {filtered.length ? (
        <VirtualGrid
          items={filtered}
          getKey={(e) => e.ref}
          label="Beats"
          render={(e) => (
            <BeatCard
              entry={e}
              selected={e.ref === settings.beatRef}
              favorite={lib.favorites.includes(e.ref)}
              plays={stats.beatPlays[e.ref]?.count ?? 0}
              playingRef={playingRef}
              onSelect={select}
              onFavorite={(x) => toggleFavorite(x.ref)}
            />
          )}
        />
      ) : (
        <div class="empty">
          <p>{emptyMsg}</p>
          {tab === 'mine' && (
            <button class="btn" onClick={() => navigate('/my-beats')}>
              <Icon name="upload" /> Import beats
            </button>
          )}
        </div>
      )}
      <div class="selbar" role="region" aria-label="Selected beat">
        <div class="selbar__info">
          <span class="muted">Selected</span>
          <strong>{selected?.name ?? 'None'}</strong>
        </div>
        <button class="btn btn--primary" onClick={() => navigate('/setup')} data-testid="use-beat">
          Use beat
        </button>
      </div>
    </main>
  );
}
