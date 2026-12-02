/** Window-scrolled virtual grid: only the visible rows of cards are in the DOM, so 200+ cards stay smooth. */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

export function VirtualGrid<T>({
  items,
  minColWidth = 250,
  rowHeight = 172,
  gap = 12,
  render,
  getKey,
  label,
}: {
  items: T[];
  minColWidth?: number;
  rowHeight?: number;
  gap?: number;
  render: (item: T, index: number) => ComponentChildren;
  getKey: (item: T) => string;
  label: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ cols: 1, width: 320, first: 0, last: 12 });

  const compute = () => {
    const el = host.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = el.clientWidth || 320;
    const cols = Math.max(1, Math.floor((width + gap) / (minColWidth + gap)));
    const rowH = rowHeight + gap;
    const top = rect.top; // relative to viewport
    const first = Math.max(0, Math.floor(-top / rowH) - 2);
    const last = Math.max(first, Math.ceil((window.innerHeight - top) / rowH) + 2);
    setView((v) => (v.cols === cols && v.width === width && v.first === first && v.last === last ? v : { cols, width, first, last }));
  };

  useLayoutEffect(compute, [items.length]);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(compute);
    };
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    const ro = new ResizeObserver(on);
    if (host.current) ro.observe(host.current);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      ro.disconnect();
    };
  }, []);

  const { cols, width, first, last } = view;
  const rows = Math.ceil(items.length / cols);
  const rowH = rowHeight + gap;
  const colW = (width - gap * (cols - 1)) / cols;
  const start = first * cols;
  const end = Math.min(items.length, (last + 1) * cols);
  const visible = items.slice(start, end);

  return (
    <div
      ref={host}
      class="vgrid"
      role="list"
      aria-label={label}
      aria-rowcount={rows}
      style={{ position: 'relative', height: `${Math.max(0, rows * rowH - gap)}px` }}
    >
      {visible.map((item, i) => {
        const idx = start + i;
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        return (
          <div
            key={getKey(item)}
            role="listitem"
            class="vgrid__cell"
            style={{ position: 'absolute', top: `${r * rowH}px`, left: `${c * (colW + gap)}px`, width: `${colW}px`, height: `${rowHeight}px` }}
          >
            {render(item, idx)}
          </div>
        );
      })}
    </div>
  );
}
