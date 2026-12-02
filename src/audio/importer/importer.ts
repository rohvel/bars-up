/**
 * MY BEATS importer: decode -> detect BPM (web-audio-beat-detector, 60-180) -> estimate the first downbeat
 * from onsets -> read title/artist tags -> store the original file in IndexedDB. Nothing leaves the device.
 */
import { addTrack, requestPersistence, type TrackMeta } from '../../storage/beatsDb';
import { estimateDownbeat, estimateTempo, overviewPeaks, refineTempo } from './onset';

export const ACCEPT_EXT = ['mp3', 'wav', 'm4a', 'ogg', 'flac', 'aac', 'oga', 'opus', 'webm', 'mp4'];
export const ACCEPT_ATTR = '.mp3,.wav,.m4a,.ogg,.flac,.aac,.opus,audio/*';

export function isAudioFile(f: File): boolean {
  const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
  return ACCEPT_EXT.includes(ext) || f.type.startsWith('audio/');
}

export interface ImportProgress {
  done: number;
  total: number;
  failed: number;
  current: string;
}

export interface ImportResult {
  added: TrackMeta[];
  failed: Array<{ name: string; reason: string }>;
  skipped: number;
}

let decodeCtx: OfflineAudioContext | null = null;
function decoder(): OfflineAudioContext {
  // Decoding through an OfflineAudioContext resamples to 16 kHz: plenty for tempo analysis, a third of the
  // memory. (The rate must be divisible by 4: the beat detector skips sampleRate / 4 samples per peak.)
  if (!decodeCtx) decodeCtx = new OfflineAudioContext(1, 1, 16000);
  return decodeCtx;
}

export function titleFromFileName(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return base || 'Untitled beat';
}

async function readTags(file: File): Promise<{ title?: string; artist?: string }> {
  try {
    const mm = await import('music-metadata');
    const meta = await mm.parseBlob(file, { duration: false, skipCovers: true });
    return { title: meta.common.title?.trim() || undefined, artist: meta.common.artist?.trim() || undefined };
  } catch {
    return {};
  }
}

export async function detectBpm(buffer: AudioBuffer): Promise<{ bpm: number; offset: number }> {
  const { guess } = await import('web-audio-beat-detector');
  const start = buffer.duration > 50 ? Math.min(20, buffer.duration * 0.15) : 0;
  const dur = Math.min(40, buffer.duration - start);
  let raw: { bpm: number; offset: number } | null = null;
  try {
    const r = await guess(buffer, start, dur, { minTempo: 60, maxTempo: 180 });
    raw = { bpm: (r as { tempo?: number }).tempo ?? r.bpm, offset: r.offset + start };
  } catch {
    try {
      const r = await guess(buffer, { minTempo: 60, maxTempo: 180 });
      raw = { bpm: (r as { tempo?: number }).tempo ?? r.bpm, offset: r.offset };
    } catch {
      raw = null;
    }
  }
  if (!raw) return { bpm: estimateTempo(buffer), offset: 0 };
  return { bpm: refineTempo(buffer, raw.bpm), offset: raw.offset };
}

function makeId(): string {
  const a = new Uint8Array(8);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Analyze one file into track metadata (does not store). */
export async function analyzeFile(file: File): Promise<TrackMeta> {
  const bytes = await file.arrayBuffer();
  const buffer = await decoder().decodeAudioData(bytes);
  const [{ bpm, offset }, tags] = await Promise.all([detectBpm(buffer), readTags(file)]);
  const downbeat = estimateDownbeat(buffer, bpm, offset);
  return {
    id: makeId(),
    title: tags.title ?? titleFromFileName(file.name),
    artist: tags.artist ?? '',
    category: '',
    bpm,
    detectedBpm: bpm,
    downbeat,
    trimStart: 0,
    trimEnd: buffer.duration,
    loopStart: null,
    loopEnd: null,
    favorite: false,
    tags: [],
    duration: buffer.duration,
    size: file.size,
    mime: file.type || `audio/${file.name.split('.').pop()?.toLowerCase() ?? 'mpeg'}`,
    fileName: file.name,
    addedAt: Date.now(),
    peaks: overviewPeaks(buffer, 480),
  };
}

/** Imports many files with progress. Processes 2 at a time to keep memory in check on phones. */
export async function importFiles(files: File[], onProgress?: (p: ImportProgress) => void, signal?: AbortSignal): Promise<ImportResult> {
  const audio = files.filter(isAudioFile);
  const skipped = files.length - audio.length;
  const result: ImportResult = { added: [], failed: [], skipped };
  if (!audio.length) return result;
  void requestPersistence();
  let next = 0;
  let done = 0;
  const report = (current: string) => onProgress?.({ done, total: audio.length, failed: result.failed.length, current });
  report(audio[0]!.name);
  const worker = async () => {
    while (next < audio.length) {
      if (signal?.aborted) return;
      const file = audio[next++]!;
      report(file.name);
      try {
        const meta = await analyzeFile(file);
        meta.addedAt = Date.now() + next; // stable order
        await addTrack(meta, file);
        result.added.push(meta);
      } catch (e) {
        result.failed.push({ name: file.name, reason: e instanceof Error ? e.message : 'Could not decode' });
      }
      done++;
      report(file.name);
    }
  };
  await Promise.all([worker(), worker()]);
  return result;
}

/** Suggested category for a tempo (the user confirms). */
export function suggestCategory(bpm: number): string {
  if (bpm < 80) return 'lofi';
  if (bpm < 89) return 'soul';
  if (bpm < 97) return 'boom-bap';
  if (bpm < 112) return 'old-school';
  if (bpm < 125) return 'west-coast';
  if (bpm < 137) return 'phonk';
  if (bpm <= 145) return 'trap';
  return 'drill';
}
