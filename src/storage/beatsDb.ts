/**
 * "My Beats" storage: imported audio lives ONLY in this browser's IndexedDB (never uploaded).
 * Two stores: track metadata (small, listable) and the raw audio blobs.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { TrackTiming } from '../audio/importer/trackPlayer';

export interface TrackMeta {
  id: string;
  title: string;
  artist: string;
  /** One of the 10 built-in category ids, or a custom category name. */
  category: string;
  bpm: number;
  detectedBpm: number;
  downbeat: number;
  trimStart: number;
  trimEnd: number;
  loopStart: number | null;
  loopEnd: number | null;
  favorite: boolean;
  tags: string[];
  duration: number;
  size: number;
  mime: string;
  fileName: string;
  addedAt: number;
  /** Waveform overview, 0..1 peaks. */
  peaks: number[];
}

interface BeatsSchema extends DBSchema {
  tracks: { key: string; value: TrackMeta; indexes: { addedAt: number } };
  blobs: { key: string; value: Blob };
}

let dbp: Promise<IDBPDatabase<BeatsSchema>> | null = null;
function db() {
  if (!dbp) {
    dbp = openDB<BeatsSchema>('barsup-beats', 1, {
      upgrade(d) {
        const t = d.createObjectStore('tracks', { keyPath: 'id' });
        t.createIndex('addedAt', 'addedAt');
        d.createObjectStore('blobs');
      },
    });
  }
  return dbp;
}

type Listener = () => void;
const listeners = new Set<Listener>();
export function onTracksChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const changed = () => listeners.forEach((fn) => fn());

export async function listTracks(): Promise<TrackMeta[]> {
  try {
    return await (await db()).getAll('tracks');
  } catch {
    return [];
  }
}

export async function getTrack(id: string): Promise<TrackMeta | undefined> {
  return (await db()).get('tracks', id);
}

export async function getBlob(id: string): Promise<Blob | undefined> {
  return (await db()).get('blobs', id);
}

export async function addTrack(meta: TrackMeta, blob: Blob): Promise<void> {
  const d = await db();
  const tx = d.transaction(['tracks', 'blobs'], 'readwrite');
  await Promise.all([tx.objectStore('tracks').put(meta), tx.objectStore('blobs').put(blob, meta.id), tx.done]);
  changed();
}

export async function updateTrack(id: string, patch: Partial<TrackMeta>): Promise<TrackMeta | undefined> {
  const d = await db();
  const cur = await d.get('tracks', id);
  if (!cur) return undefined;
  const next = { ...cur, ...patch, id };
  await d.put('tracks', next);
  decoded.delete(id);
  changed();
  return next;
}

export async function deleteTrack(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(['tracks', 'blobs'], 'readwrite');
  await Promise.all([tx.objectStore('tracks').delete(id), tx.objectStore('blobs').delete(id), tx.done]);
  decoded.delete(id);
  changed();
}

export async function deleteAllTracks(): Promise<void> {
  const d = await db();
  const tx = d.transaction(['tracks', 'blobs'], 'readwrite');
  await Promise.all([tx.objectStore('tracks').clear(), tx.objectStore('blobs').clear(), tx.done]);
  decoded.clear();
  changed();
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    if (!navigator.storage?.estimate) return null;
    const e = await navigator.storage.estimate();
    return { usage: e.usage ?? 0, quota: e.quota ?? 0 };
  } catch {
    return null;
  }
}

export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted?.()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

// ---------- decoding (small in-memory cache) ----------
const decoded = new Map<string, AudioBuffer>();

export async function decodeTrack(ctx: BaseAudioContext, id: string): Promise<AudioBuffer> {
  const hit = decoded.get(id);
  if (hit) return hit;
  const blob = await getBlob(id);
  if (!blob) throw new Error('Track audio missing');
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  decoded.set(id, buf);
  if (decoded.size > 4) decoded.delete(decoded.keys().next().value!);
  return buf;
}

export function timingOf(t: TrackMeta): TrackTiming {
  return { bpm: t.bpm, downbeat: t.downbeat, trimStart: t.trimStart, trimEnd: t.trimEnd, loopStart: t.loopStart, loopEnd: t.loopEnd };
}

// ---------- library JSON export / import (settings only, never audio) ----------
export interface LibraryExport {
  app: 'bars-up';
  version: 1;
  exportedAt: string;
  tracks: Array<Omit<TrackMeta, 'peaks'>>;
}

export async function exportLibrary(): Promise<LibraryExport> {
  const tracks = (await listTracks()).map(({ peaks: _peaks, ...rest }) => rest);
  return { app: 'bars-up', version: 1, exportedAt: new Date().toISOString(), tracks };
}

/** Applies saved settings to tracks already imported (matched by file name + size). Returns matches. */
export async function importLibrary(data: LibraryExport): Promise<number> {
  if (data?.app !== 'bars-up' || !Array.isArray(data.tracks)) throw new Error('Not a BARS UP library file');
  const tracks = await listTracks();
  let n = 0;
  for (const saved of data.tracks) {
    const match = tracks.find((t) => t.fileName === saved.fileName && t.size === saved.size) ?? tracks.find((t) => t.id === saved.id);
    if (!match) continue;
    const { id: _id, peaks: _p, size: _s, mime: _m, duration: _d, ...patch } = { ...saved, peaks: [] } as TrackMeta;
    await updateTrack(match.id, patch);
    n++;
  }
  return n;
}
