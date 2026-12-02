import { useEffect, useMemo, useState } from 'preact/hooks';
import { appState, runItBack } from '../launch';
import { navigate } from '../router';
import { DIFFICULTY_INFO } from '../../game/schemes';
import { toast } from '../components/Toast';
import { Icon } from '../components/Icon';
import { StreakFlame } from './Home';

export function headlineFor(bars: number, mode: string, wasFull: boolean): string {
  if (wasFull || (mode === 'endless' && bars >= 100)) return 'Marathon.';
  if (bars >= 64) return 'Certified.';
  if (bars >= 16) return 'Locked in.';
  return 'Clean.';
}

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const SITE_URL = 'https://rohvel.github.io/bars-up/';

export function shareText(bars: number, difficulty: string): string {
  return `Just rapped ${bars} bars on ${difficulty} in BARS UP 🔥 ${SITE_URL}`;
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function Results() {
  const r = appState.result;
  const streak = appState.streak;
  const [rec, setRec] = useState(appState.recording);
  const [streakShown, setStreakShown] = useState(streak?.before ?? 0);
  const videoUrl = useMemo(() => (rec ? URL.createObjectURL(rec.blob) : null), [rec]);

  useEffect(() => {
    if (!r) navigate('/', true);
  }, [r]);
  useEffect(() => {
    if (!streak || streak.after === streak.before) return;
    const t = setTimeout(() => setStreakShown(streak.after), 650);
    return () => clearTimeout(t);
  }, [streak]);
  useEffect(() => () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
  }, [videoUrl]);

  if (!r) return null;
  const last = appState.lastLaunch;
  const wasFull = !!last && last.config.mode === 'normal' && last.config.bars >= 96 && r.completed;
  const headline = headlineFor(r.bars, r.mode, wasFull);
  const diffLabel = DIFFICULTY_INFO[r.difficulty].label;
  const ext = rec?.mime.includes('mp4') ? 'mp4' : 'webm';
  const fileName = `bars-up-${r.bars}-bars.${ext}`;

  const download = () => {
    if (!rec || !videoUrl) return;
    const a = document.createElement('a');
    a.href = videoUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  const share = async () => {
    if (!rec) return;
    const file = new File([rec.blob], fileName, { type: rec.mime });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: 'BARS UP', text: shareText(r.bars, diffLabel) });
        return;
      } catch {
        /* cancelled: fall back */
      }
    }
    download();
  };

  return (
    <main class="screen results" id="main">
      <section class="results__hero">
        <p class="eyebrow">{r.mode === 'daily' ? 'Daily Challenge' : r.mode === 'endless' ? 'Endless' : r.mode === 'tap' ? 'Tap Mode' : 'Session'} {r.completed ? 'complete' : 'ended'}</p>
        <h1 class="results__headline display" data-testid="headline">{headline}</h1>
        <p class="results__sub">
          {r.bars} {r.bars === 1 ? 'bar' : 'bars'} on {diffLabel}
          {r.mode === 'daily' && r.completed ? ' · ✅ Daily done' : ''}
        </p>
      </section>
      <section class="statgrid" aria-label="Session stats">
        <div class="stat"><span class="stat__num" data-testid="bars-done">{r.bars}</span><span class="stat__label">bars</span></div>
        <div class="stat"><span class="stat__num">{fmtTime(r.seconds)}</span><span class="stat__label">time</span></div>
        <div class="stat"><span class="stat__num stat__num--sm">{diffLabel}</span><span class="stat__label">difficulty</span></div>
        <div class="stat"><span class="stat__num stat__num--sm">{r.beatName}</span><span class="stat__label">{Math.round(r.laneBpm)} BPM</span></div>
      </section>
      <section class={`card streakcard${streak && streak.after > streak.before ? ' is-up' : ''}`}>
        <StreakFlame days={streakShown} />
        {streak && !streak.counted && <p class="desc">Finish 8+ bars to count today toward your run.</p>}
        {streak && streak.after > streak.before && <p class="desc">Run extended. See you tomorrow.</p>}
      </section>

      {rec && videoUrl && (
        <section class="card">
          <h2 class="label">Your take</h2>
          <video class="results__video" src={videoUrl} controls playsInline data-testid="rec-video" />
          <div class="row-actions">
            <button class="btn" onClick={download} data-testid="rec-download"><Icon name="download" /> Download</button>
            <button class="btn" onClick={share}><Icon name="share" /> Share</button>
            <button class="btn btn--ghost" onClick={() => { setRec(null); appState.recording = null; }}><Icon name="trash" /> Discard</button>
          </div>
          <p class="hint">Recordings stay on your device. Nothing is uploaded.</p>
        </section>
      )}

      {r.words.length > 0 && (
        <section class="card">
          <h2 class="label">Rhyme words this session ({r.words.length})</h2>
          <ul class="chips" data-testid="words-used">
            {r.words.map((w, i) => (
              <li class={`chip${w.shown ? "" : " chip--ghost"}`} key={`${w.word}-${i}`} title={w.shown ? "On screen" : "A rhyme that fit your ? slot"}>
                {w.word}
              </li>
            ))}
          </ul>
          {r.words.some((w) => !w.shown) && <p class="hint">Dimmed words are rhymes that would have fit your “?” slots.</p>}
        </section>
      )}

      <div class="stack stack--cta">
        <button class="btn btn--primary btn--xl" onClick={runItBack} data-testid="run-it-back">RUN IT BACK</button>
        <button class="btn btn--lg" onClick={() => navigate('/setup')}>SWITCH IT UP</button>
        <button
          class="btn btn--ghost"
          onClick={async () => toast((await copy(shareText(r.bars, diffLabel))) ? 'Copied. Go flex.' : 'Could not copy. Long-press to share instead.')}
          data-testid="share-text"
        >
          <Icon name="copy" /> Copy share text
        </button>
        <button class="btn btn--ghost" onClick={() => navigate('/')}>Home</button>
      </div>
    </main>
  );
}
