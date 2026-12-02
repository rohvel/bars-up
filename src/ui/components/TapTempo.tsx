import { useEffect, useRef, useState } from 'preact/hooks';
import { bpmFromTaps } from '../../game/timing';

/** Tap-tempo button: BPM = 60 / median interval of the last 8 taps (needs 4+ taps). */
export function useTapTempo(onBpm: (bpm: number) => void) {
  const taps = useRef<number[]>([]);
  const [count, setCount] = useState(0);
  const [bpm, setBpm] = useState<number | null>(null);
  const tap = () => {
    const now = performance.now() / 1000;
    const last = taps.current[taps.current.length - 1];
    if (last !== undefined && now - last > 2.2) taps.current = [];
    taps.current.push(now);
    if (taps.current.length > 16) taps.current.shift();
    setCount(taps.current.length);
    const b = bpmFromTaps(taps.current);
    if (b) {
      setBpm(b);
      onBpm(b);
    }
  };
  const reset = () => {
    taps.current = [];
    setCount(0);
    setBpm(null);
  };
  return { tap, reset, count, bpm };
}

export function TapTempoButton({ onBpm, label = 'TAP THE TEMPO' }: { onBpm: (bpm: number) => void; label?: string }) {
  const { tap, count, bpm } = useTapTempo(onBpm);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!count) return;
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 90);
    return () => clearTimeout(t);
  }, [count]);
  return (
    <button
      type="button"
      class={`btn btn--tap${flash ? ' is-flash' : ''}`}
      onPointerDown={(e) => {
        e.preventDefault();
        tap();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          tap();
        }
      }}
      aria-label={`${label}. ${bpm ? `${Math.round(bpm)} BPM` : count ? `${count} taps, keep going` : 'Tap 4 or more times'}`}
    >
      {label}
      <span class="btn__sub">{bpm ? `${Math.round(bpm)} BPM` : count ? `${count} / 4 taps` : 'tap 4+ times'}</span>
    </button>
  );
}
