/** Canvas waveform with an optional beat grid, trim/loop shading, playhead, and click-to-seek. */
import { useEffect, useRef } from 'preact/hooks';

export interface WaveformProps {
  peaks?: number[];
  buffer?: AudioBuffer | null;
  duration: number;
  /** visible window in seconds */
  from?: number;
  to?: number;
  bpm?: number;
  downbeat?: number;
  trimStart?: number;
  trimEnd?: number;
  loopStart?: number | null;
  loopEnd?: number | null;
  /** returns the playhead time or -1 */
  playhead?: () => number;
  onSeek?: (t: number) => void;
  height?: number;
  color?: string;
  label: string;
  compact?: boolean;
}

export function Waveform(props: WaveformProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const dirtyRef = useRef(true);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    let raf = 0;
    let lastHead = -2;
    const ro = new ResizeObserver(() => (dirtyRef.current = true));
    ro.observe(canvas);
    const css = getComputedStyle(document.documentElement);
    const draw = () => {
      const p = propsRef.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const from = p.from ?? 0;
      const to = p.to ?? p.duration;
      const span = Math.max(0.001, to - from);
      const x = (t: number) => ((t - from) / span) * w;
      const muted = css.getPropertyValue('--muted').trim() || '#a59fc4';
      const pink = css.getPropertyValue('--rhyme-a').trim() || '#ec4899';
      const cyan = css.getPropertyValue('--rhyme-b').trim() || '#22d3ee';
      // loop + trims
      if (p.loopStart != null && p.loopEnd != null) {
        ctx.fillStyle = 'rgba(34,211,238,0.10)';
        ctx.fillRect(x(p.loopStart), 0, x(p.loopEnd) - x(p.loopStart), h);
      }
      // waveform
      const mid = h / 2;
      ctx.fillStyle = p.color ?? cyan;
      const cols = Math.max(1, Math.floor(w / (p.compact ? 3 : 2)));
      const colW = w / cols;
      const data = p.buffer?.getChannelData(0);
      const sr = p.buffer?.sampleRate ?? 1;
      for (let c = 0; c < cols; c++) {
        const t0 = from + (c / cols) * span;
        const t1 = from + ((c + 1) / cols) * span;
        let v = 0;
        if (data) {
          const i0 = Math.max(0, Math.floor(t0 * sr));
          const i1 = Math.min(data.length, Math.ceil(t1 * sr));
          const stride = Math.max(1, Math.floor((i1 - i0) / 64));
          for (let i = i0; i < i1; i += stride) v = Math.max(v, Math.abs(data[i]!));
        } else if (p.peaks?.length) {
          const n = p.peaks.length;
          const a = Math.floor((t0 / p.duration) * n);
          const b = Math.max(a + 1, Math.ceil((t1 / p.duration) * n));
          for (let i = a; i < b && i < n; i++) v = Math.max(v, p.peaks[i] ?? 0);
        }
        const bh = Math.max(1, v * (h * 0.92));
        ctx.globalAlpha = 0.85;
        ctx.fillRect(c * colW, mid - bh / 2, Math.max(1, colW - 1), bh);
      }
      ctx.globalAlpha = 1;
      // beat grid
      if (p.bpm && p.downbeat !== undefined) {
        const beat = 60 / p.bpm;
        const pxPerBeat = (beat / span) * w;
        if (pxPerBeat > 3) {
          const first = Math.ceil((from - p.downbeat) / beat);
          for (let k = first; ; k++) {
            const t = p.downbeat + k * beat;
            if (t > to) break;
            const isBar = ((k % 4) + 4) % 4 === 0;
            ctx.fillStyle = k === 0 ? pink : isBar ? 'rgba(245,243,255,0.55)' : 'rgba(165,159,196,0.28)';
            ctx.fillRect(Math.round(x(t)), 0, k === 0 ? 2 : 1, h);
          }
        } else {
          ctx.fillStyle = pink;
          ctx.fillRect(Math.round(x(p.downbeat)), 0, 2, h);
        }
      }
      // trims
      ctx.fillStyle = 'rgba(10,6,22,0.62)';
      if (p.trimStart && p.trimStart > from) ctx.fillRect(0, 0, x(p.trimStart), h);
      if (p.trimEnd && p.trimEnd < to) ctx.fillRect(x(p.trimEnd), 0, w - x(p.trimEnd), h);
      // playhead
      const head = p.playhead?.() ?? -1;
      if (head >= from && head <= to) {
        ctx.fillStyle = muted ? '#ffffff' : '#ffffff';
        ctx.fillRect(Math.round(x(head)), 0, 2, h);
      }
      lastHead = head;
    };
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const head = propsRef.current.playhead?.() ?? -1;
      if (dirtyRef.current || head !== lastHead) {
        dirtyRef.current = false;
        draw();
      }
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  // Redraw when props change.
  useEffect(() => {
    dirtyRef.current = true;
  });

  const seek = (e: PointerEvent) => {
    const p = propsRef.current;
    if (!p.onSeek) return;
    const r = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const from = p.from ?? 0;
    const to = p.to ?? p.duration;
    p.onSeek(from + frac * (to - from));
  };

  return (
    <canvas
      ref={ref}
      class={`wave${props.onSeek ? ' wave--seek' : ''}`}
      style={{ height: `${props.height ?? 64}px` }}
      role={props.onSeek ? 'slider' : 'img'}
      aria-label={props.label}
      aria-valuemin={props.onSeek ? 0 : undefined}
      aria-valuemax={props.onSeek ? Math.round(props.duration) : undefined}
      aria-valuenow={props.onSeek ? 0 : undefined}
      tabIndex={props.onSeek ? 0 : undefined}
      onPointerDown={props.onSeek ? seek : undefined}
      onKeyDown={
        props.onSeek
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                props.onSeek?.(props.from ?? 0);
              }
            }
          : undefined
      }
    />
  );
}
