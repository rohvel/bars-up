/**
 * The lyric lane. Rendered imperatively in requestAnimationFrame from the session's audio-derived clock:
 * - rows scroll continuously as a function of the fractional bar position (no per-frame state, no drift)
 * - 8 recycled row nodes (bars current-3 .. current+4)
 * - the ball hops one marker per beat and lands on the rhyme word on beat 4
 * Only transform and opacity change per frame.
 */
import { useEffect, useRef } from 'preact/hooks';
import type { GameSession } from '../../game/session';
import { isWordVisible, type BarSlot } from '../../game/schemes';
import { songPosition, type SongPosition } from '../../game/timing';
import { engine } from '../../audio/engine';

const ROWS = 8;
const testClock = engine.testClock;
/** Marker x positions as fractions of lane width (beats 1-3); the word slot starts at WORD_X. */
const DOT_X = [0.1, 0.22, 0.34];
const WORD_X = 0.44;

interface RowEl {
  root: HTMLDivElement;
  word: HTMLSpanElement;
  glow: HTMLSpanElement;
  hint: HTMLSpanElement;
  dots: HTMLSpanElement[];
  bar: number;
  key: string;
  wordW: number;
  wordH: number;
  fit: number;
  state: string;
}

export interface LaneHandle {
  /** Called every frame with the position (for HUD/progress). */
  onFrame?: (pos: SongPosition) => void;
}

export function LyricLane({ session, reducedMotion, onFrame }: { session: GameSession; reducedMotion: boolean } & LaneHandle) {
  const laneRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const ballRef = useRef<HTMLDivElement>(null);
  const ballInnerRef = useRef<HTMLDivElement>(null);
  const pulseRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLDivElement>(null);
  const frameCb = useRef(onFrame);
  frameCb.current = onFrame;

  useEffect(() => {
    const lane = laneRef.current!;
    const rowsHost = rowsRef.current!;
    const ball = ballRef.current!;
    const ballInner = ballInnerRef.current!;
    const pulse = pulseRef.current!;
    const count = countRef.current!;

    const rows: RowEl[] = [];
    rowsHost.textContent = '';
    for (let i = 0; i < ROWS; i++) {
      const root = document.createElement('div');
      root.className = 'row';
      const dots: HTMLSpanElement[] = [];
      DOT_X.forEach((x) => {
        const d = document.createElement('span');
        d.className = 'row__dot';
        d.style.left = `${x * 100}%`;
        root.appendChild(d);
        dots.push(d);
      });
      const slot = document.createElement('div');
      slot.className = 'row__slot';
      slot.style.left = `${WORD_X * 100}%`;
      const word = document.createElement('span');
      word.className = 'row__word';
      const glow = document.createElement('span');
      glow.className = 'row__glow';
      glow.setAttribute('aria-hidden', 'true');
      const hint = document.createElement('span');
      hint.className = 'row__hint';
      slot.append(glow, word, hint);
      root.appendChild(slot);
      rowsHost.appendChild(root);
      rows.push({ root, word, glow, hint, dots, bar: NaN, key: '', wordW: 0, wordH: 0, fit: 1, state: '' });
    }

    let W = lane.clientWidth;
    let H = lane.clientHeight;
    let rowH = Math.max(64, Math.min(124, H / 6));
    let hitY = H * 0.36;
    const measure = () => {
      W = lane.clientWidth;
      H = lane.clientHeight;
      rowH = Math.max(64, Math.min(124, H / 6));
      hitY = Math.max(rowH * 1.25, H * 0.36);
      lane.style.setProperty('--row-h', `${rowH}px`);
      lane.style.setProperty('--hit-y', `${hitY}px`);
      for (const r of rows) r.key = '';
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(lane);

    const fill = (r: RowEl, bar: number, currentBar: number) => {
      const slot: BarSlot | undefined = session.slot(bar);
      const visible = slot ? isWordVisible(slot, currentBar) : false;
      const outro = bar >= session.songEndBar;
      const key = `${bar}|${slot?.word ?? ''}|${visible}|${outro}`;
      if (key === r.key) return;
      r.key = key;
      r.bar = bar;
      let text = '';
      let hint = '';
      let cls = 'row';
      if (bar < 0) {
        cls += ' row--empty';
      } else if (!slot) {
        cls += outro ? ' row--outro' : ' row--empty';
        text = outro && bar === session.songEndBar ? 'OUTRO' : '';
      } else {
        cls += slot.letter === 'A' ? ' row--a' : ' row--b';
        if (slot.display === 'word') {
          if (visible) text = slot.word;
          else {
            text = '•••';
            cls += ' row--pending';
          }
        } else if (slot.display === 'hidden') {
          text = '?';
          hint = slot.hint;
          cls += ' row--hidden';
        } else {
          text = '';
          hint = 'build it ↓';
          cls += ' row--blank';
        }
      }
      r.root.className = cls;
      r.root.dataset.bar = String(bar);
      r.word.textContent = text;
      r.glow.textContent = text;
      r.hint.textContent = hint;
      r.state = '\u0000';
      // measure natural size once per content change
      r.word.style.transform = '';
      r.wordW = r.word.offsetWidth;
      r.wordH = r.word.offsetHeight;
      const avail = W * (1 - WORD_X) - 16;
      r.fit = r.wordW > avail && r.wordW > 0 ? avail / r.wordW : 1;
    };

    let raf = 0;
    let lastBeatIdx = -999;
    const render = () => {
      raf = requestAnimationFrame(render);
      const pos = session.position();
      session.update(pos);
      frameCb.current?.(pos);
      lane.dataset.beat = String(pos.beatIndex);
      if (testClock) {
        lane.dataset.beatf = pos.beat.toFixed(6);
        lane.dataset.t = engine.now().toFixed(6);
      }
      const cur = pos.bar;
      // In reduced motion the lane snaps once per bar (no continuous easing).
      const scrollBar = reducedMotion ? Math.floor(pos.barFloat) + 0.75 : pos.barFloat;
      const base = Math.floor(pos.barFloat) - 3;
      for (let b = base; b < base + ROWS; b++) {
        const r = rows[((b % ROWS) + ROWS) % ROWS]!;
        fill(r, b, cur);
        const y = hitY + (b + 0.75 - scrollBar) * rowH - rowH / 2;
        const isCur = b === cur;
        const dist = b - cur;
        let op = 1;
        if (dist < 0) op = Math.max(0, 0.45 - (pos.barFloat - (b + 1)) * 0.35);
        else if (dist > 0) op = dist === 1 ? 0.6 : dist === 2 ? 0.42 : dist === 3 ? 0.26 : 0;
        r.root.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
        r.root.style.opacity = op.toFixed(3);
        const hit = isCur && pos.beatInBar === 3 && pos.bar >= 0;
        const st = `${isCur ? 'c' : ''}${hit ? 'h' : ''}${isCur ? pos.beatInBar : ''}`;
        if (st !== r.state) {
          r.state = st;
          r.root.classList.toggle('is-current', isCur);
          r.root.classList.toggle('is-hit', hit);
          r.dots.forEach((d, i) => d.classList.toggle('is-on', isCur && pos.beatInBar === i && pos.bar >= 0));
          const scale = (isCur ? 1 : 0.62) * r.fit;
          r.word.style.transform = `scale(${scale.toFixed(3)})`;
          r.glow.style.transform = `scale(${scale.toFixed(3)})`;
        }
      }

      // ---- ball ----
      const songBeat = pos.beat - 4; // beats since song bar 0
      if (reducedMotion || pos.bar < -1) {
        ball.style.opacity = '0';
      } else {
        const bar = Math.floor(songBeat / 4);
        const inBar = songBeat - bar * 4;
        const i = Math.min(3, Math.floor(inBar));
        const p = inBar - i;
        const rowCenter = (b: number) => hitY + (b + 0.75 - pos.barFloat) * rowH;
        const markerX = (b: number, m: number) => {
          if (m < 3) return DOT_X[m]! * W;
          const r = rows[((b % ROWS) + ROWS) % ROWS]!;
          const w = r.bar === b ? r.wordW * r.fit : 40;
          return WORD_X * W + Math.max(20, w / 2);
        };
        const landY = (b: number, m: number) => {
          if (m < 3) return rowCenter(b) - 12;
          const r = rows[((b % ROWS) + ROWS) % ROWS]!;
          const h = r.bar === b && r.wordH ? r.wordH * r.fit * 0.36 : 16;
          return rowCenter(b) - Math.max(16, h);
        };
        let x0: number, y0: number, x1: number, y1: number;
        if (i < 3) {
          x0 = markerX(bar, i);
          y0 = landY(bar, i);
          x1 = markerX(bar, i + 1);
          y1 = landY(bar, i + 1);
        } else {
          x0 = markerX(bar, 3);
          y0 = landY(bar, 3);
          x1 = markerX(bar + 1, 0);
          y1 = landY(bar + 1, 0);
        }
        const arc = rowH * (i < 3 ? 0.55 : 0.75);
        const x = x0 + (x1 - x0) * p;
        const y = y0 + (y1 - y0) * p - arc * 4 * p * (1 - p);
        const squash = p < 0.07 || p > 0.95 ? 1 : 0;
        ball.style.opacity = pos.bar < 0 && songBeat < -4 ? '0' : '1';
        ball.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        ballInner.style.transform = squash ? 'scale(1.28, 0.72)' : 'scale(1, 1)';
      }

      // ---- per-beat lane pulse + count-in ----
      const pulseAmt = reducedMotion ? 0 : Math.max(0, 1 - pos.beatFrac * 3.5);
      pulse.style.opacity = (pulseAmt * (pos.beatInBar === 3 ? 0.9 : 0.45)).toFixed(3);
      if (pos.beatIndex !== lastBeatIdx) {
        lastBeatIdx = pos.beatIndex;
        if (pos.beatIndex >= 0 && pos.beatIndex < 4) {
          count.textContent = String(4 - pos.beatIndex);
          count.className = 'countin is-on';
          void count.offsetWidth;
          count.classList.add('pop');
        } else {
          count.className = 'countin';
        }
      }
    };
    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [session, reducedMotion]);

  return (
    <div class={`lane${reducedMotion ? ' lane--still' : ''}`} ref={laneRef} data-testid="lane">
      <div class="lane__pulse" ref={pulseRef} aria-hidden="true" />
      <div class="lane__hit" aria-hidden="true" />
      <div class="lane__rows" ref={rowsRef} aria-hidden="true" />
      <div class="ball" ref={ballRef} aria-hidden="true">
        <div class="ball__inner" ref={ballInnerRef} />
      </div>
      <div class="countin" ref={countRef} aria-hidden="true" />
    </div>
  );
}

export { songPosition };
