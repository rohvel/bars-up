import { useEffect, useState } from 'preact/hooks';
import type { BeatEntry } from '../beatList';
import { Icon } from './Icon';
import { Waveform } from './Waveform';
import { previewPlayer, builtinWaveform, PREVIEW_SECONDS } from '../../audio/preview';
import { beatById } from '../../audio/beats';

export function usePreviewRef(): string | null {
  const [ref, setRef] = useState(previewPlayer.ref);
  useEffect(() => {
    const off = previewPlayer.subscribe(setRef);
    return () => {
      off();
    };
  }, []);
  return ref;
}

export function BeatCard({
  entry,
  selected,
  favorite,
  plays,
  playingRef,
  onSelect,
  onFavorite,
}: {
  entry: BeatEntry;
  selected: boolean;
  favorite: boolean;
  plays: number;
  playingRef: string | null;
  onSelect: (e: BeatEntry) => void;
  onFavorite: (e: BeatEntry) => void;
}) {
  const playing = playingRef === entry.ref;
  const def = entry.kind === 'builtin' ? beatById(entry.ref.slice(2)) : undefined;
  const peaks = def ? builtinWaveform(def) : entry.peaks;
  const domain = entry.kind === 'track' ? entry.track?.duration ?? PREVIEW_SECONDS : PREVIEW_SECONDS;
  return (
    <article class={`bcard${selected ? ' is-selected' : ''}`} data-testid="beat-card-item" data-ref={entry.ref}>
      <span class="bcard__stripe" style={{ background: entry.color }} aria-hidden="true" />
      <div class="bcard__top">
        <button class="bcard__main" onClick={() => onSelect(entry)} aria-pressed={selected} aria-label={`Select ${entry.name}`}>
          <span class="bcard__cat">{entry.categoryName}</span>
          <span class="bcard__name">{entry.name}</span>
          <span class="bcard__meta">
            {entry.artist && <span class="bcard__artist">{entry.artist}</span>}
            <span>{entry.bpm} BPM</span>
            {entry.key && <span>{entry.key}</span>}
            {plays > 0 && <span>▶ {plays}</span>}
          </span>
        </button>
        <button
          class={`iconbtn iconbtn--sm${favorite ? ' is-fav' : ''}`}
          onClick={() => onFavorite(entry)}
          aria-pressed={favorite}
          aria-label={favorite ? `Unfavorite ${entry.name}` : `Favorite ${entry.name}`}
          data-testid="fav"
        >
          <Icon name="star" filled={favorite} size={20} />
        </button>
      </div>
      <div class="bcard__preview">
        <button
          class="iconbtn iconbtn--sm"
          onClick={() => (playing ? previewPlayer.stop() : void previewPlayer.play(entry.ref, 0))}
          aria-label={playing ? `Stop preview of ${entry.name}` : `Preview ${entry.name}`}
          data-testid="preview"
        >
          <Icon name={playing ? 'pause' : 'play'} size={18} />
        </button>
        <Waveform
          peaks={peaks}
          duration={domain}
          height={40}
          compact
          color={entry.color}
          label={`Waveform of ${entry.name}. Tap to preview from a point.`}
          playhead={() => {
            const p = previewPlayer.progress(entry.ref);
            return p < 0 ? -1 : p * domain;
          }}
          onSeek={(t) => void previewPlayer.play(entry.ref, t / domain)}
        />
      </div>
      {selected && <span class="bcard__sel" aria-hidden="true"><Icon name="check" size={16} /> Selected</span>}
    </article>
  );
}
