import { barsPerWeek, statsStore } from '../../storage/stats';
import { currentStreak, isDailyDone, last7, longestStreak, streakStore } from '../../storage/streaks';
import { useStore } from '../../storage/store';
import { DIFFICULTIES, DIFFICULTY_INFO } from '../../game/schemes';
import { ScreenHeader } from '../components/ScreenHeader';
import { dailyLaunchOptions, launchSession } from '../launch';
import { toast } from '../components/Toast';
import { StreakFlame } from './Home';

const fmtMin = (s: number) => (s >= 3600 ? `${(s / 3600).toFixed(1)}h` : `${Math.round(s / 60)}m`);

export function Stats() {
  const st = useStore(statsStore);
  const sk = useStore(streakStore);
  const streak = currentStreak(sk.days);
  const best = Math.max(sk.best, longestStreak(sk.days));
  const week = last7(sk.days);
  const weeks = barsPerWeek(st.sessions, 8);
  const maxWeek = Math.max(1, ...weeks.map((w) => w.bars));
  const maxDiff = Math.max(1, ...DIFFICULTIES.map((d) => st.byDifficulty[d] ?? 0));
  const favs = Object.entries(st.beatPlays)
    .filter(([ref]) => ref !== 'tap')
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5);
  const daily = isDailyDone();

  return (
    <main class="screen stats" id="main">
      <ScreenHeader title="Stats" />
      <section class="card streak-hero">
        <StreakFlame days={streak} />
        <div class="week" aria-label="Last 7 days">
          {week.map((d) => (
            <div class={`week__day${d.done ? ' is-done' : ''}${d.today ? ' is-today' : ''}`} key={d.key} title={d.key}>
              <span class="week__dot" aria-hidden="true">{d.done ? '🔥' : ''}</span>
              <span class="week__label">{d.label}</span>
              <span class="sr-only">{d.key}: {d.done ? 'practiced' : 'no session'}</span>
            </div>
          ))}
        </div>
        <p class="hint">A day counts when you finish a session of 8+ bars.</p>
      </section>
      <section class="statgrid" aria-label="Totals">
        <div class="stat"><span class="stat__num" data-testid="stat-streak">{streak}</span><span class="stat__label">current run</span></div>
        <div class="stat"><span class="stat__num" data-testid="stat-best">{best}</span><span class="stat__label">best run</span></div>
        <div class="stat"><span class="stat__num" data-testid="stat-bars">{st.totalBars}</span><span class="stat__label">bars rapped</span></div>
        <div class="stat"><span class="stat__num">{fmtMin(st.totalSeconds)}</span><span class="stat__label">on the mic</span></div>
      </section>
      <section class="card card--row">
        <div>
          <h2 class="label">Daily Challenge</h2>
          <p class="desc">{daily ? '✅ Done today. Same words for everyone, new set tomorrow.' : '16 bars, Intermediate. Same words for everyone today.'}</p>
        </div>
        <button class="btn" onClick={() => void launchSession(dailyLaunchOptions()).catch(() => toast('Rhymes are still loading.'))}>{daily ? 'Again' : 'Go'}</button>
      </section>
      <section class="card">
        <h2 class="label">Bars per week</h2>
        <div class="chart" role="img" aria-label={`Bars per week: ${weeks.map((w) => `${w.label} ${w.bars}`).join(', ')}`}>
          {weeks.map((w) => (
            <div class="chart__col" key={w.label}>
              <span class="chart__val">{w.bars || ''}</span>
              <span class="chart__bar" style={{ transform: `scaleY(${Math.max(0.02, w.bars / maxWeek)})` }} />
              <span class="chart__label">{w.label}</span>
            </div>
          ))}
        </div>
      </section>
      <section class="card">
        <h2 class="label">Sessions by difficulty</h2>
        <ul class="hbars">
          {DIFFICULTIES.map((d) => (
            <li key={d}>
              <span class="hbars__label">{DIFFICULTY_INFO[d].label}</span>
              <span class="hbars__track"><span class="hbars__fill" style={{ transform: `scaleX(${(st.byDifficulty[d] ?? 0) / maxDiff})` }} /></span>
              <span class="hbars__num">{st.byDifficulty[d] ?? 0}</span>
            </li>
          ))}
        </ul>
      </section>
      <section class="card">
        <h2 class="label">Favorite beats</h2>
        {favs.length ? (
          <ol class="favlist">
            {favs.map(([ref, p]) => (
              <li key={ref}><span>{p.name}</span><span class="muted">{p.count} {p.count === 1 ? 'session' : 'sessions'}</span></li>
            ))}
          </ol>
        ) : (
          <p class="muted">No plays yet. The beats are getting lonely.</p>
        )}
      </section>
      <section class="card">
        <h2 class="label">Longest session</h2>
        <p class="bignum">{st.longestBars} <span class="muted" style={{ fontSize: '1rem', fontFamily: 'var(--font-ui)' }}>bars · {fmtMin(st.longestSeconds)}</span></p>
        <p class="hint">{st.sessions.length} sessions total.</p>
      </section>
    </main>
  );
}
