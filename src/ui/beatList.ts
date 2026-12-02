/** Unified list of built-in beats + imported tracks for the setup screen and the library. */
import { useEffect, useState } from 'preact/hooks';
import { BEATS } from '../audio/beats';
import { categoryInfo, laneBpmOf } from '../audio/beats/dsl';
import { listTracks, onTracksChanged, type TrackMeta } from '../storage/beatsDb';

export interface BeatEntry {
  ref: string;
  kind: 'builtin' | 'track';
  name: string;
  artist: string;
  category: string;
  categoryName: string;
  color: string;
  bpm: number;
  laneBpm: number;
  halfTime: boolean;
  key: string;
  tags: string[];
  peaks?: number[];
  track?: TrackMeta;
}

export const BUILTIN_ENTRIES: BeatEntry[] = BEATS.map((b) => {
  const c = categoryInfo(b.category)!;
  return {
    ref: `b:${b.id}`,
    kind: 'builtin',
    name: b.name,
    artist: '',
    category: b.category,
    categoryName: c.name,
    color: c.color,
    bpm: b.bpm,
    laneBpm: laneBpmOf(b),
    halfTime: b.halfTime,
    key: b.key,
    tags: [c.short.toLowerCase(), b.key.toLowerCase(), ...(b.halfTime ? ['half-time'] : [])],
  };
});

export function trackEntry(t: TrackMeta): BeatEntry {
  const c = categoryInfo(t.category);
  return {
    ref: `t:${t.id}`,
    kind: 'track',
    name: t.title,
    artist: t.artist,
    category: t.category || 'uncategorized',
    categoryName: c?.name ?? (t.category || 'Uncategorized'),
    color: c?.color ?? '#8b5cf6',
    bpm: Math.round(t.bpm * 10) / 10,
    laneBpm: t.bpm,
    halfTime: false,
    key: '',
    tags: t.tags,
    peaks: t.peaks,
    track: t,
  };
}

export function useTracks(): { tracks: TrackMeta[]; loaded: boolean } {
  const [state, setState] = useState<{ tracks: TrackMeta[]; loaded: boolean }>({ tracks: [], loaded: false });
  useEffect(() => {
    let alive = true;
    const load = () =>
      void listTracks().then((tracks) => {
        if (alive) setState({ tracks: tracks.sort((a, b) => a.addedAt - b.addedAt), loaded: true });
      });
    load();
    const off = onTracksChanged(load);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return state;
}

export function useAllBeats(): { entries: BeatEntry[]; tracks: TrackMeta[]; loaded: boolean } {
  const { tracks, loaded } = useTracks();
  return { entries: [...BUILTIN_ENTRIES, ...tracks.map(trackEntry)], tracks, loaded };
}
