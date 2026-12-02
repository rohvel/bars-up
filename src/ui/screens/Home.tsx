import { LogoMark } from '../../brand/LogoMark';
import { Wordmark } from '../../brand/Wordmark';
import { useStore } from '../../storage/store';
import { streakStore, currentStreak, isDailyDone } from '../../storage/streaks';
import { navigate } from '../router';
import { Icon } from '../components/Icon';
import { dailyLaunchOptions, launchSession } from '../launch';
import { toast } from '../components/Toast';

export function StreakFlame({ days }: { days: number }) {
  if (!days) return <span class="streak streak--cold">No run yet. Today's a great day to start one.</span>;
  return (
    <span class="streak" aria-label={`${days}-day run`}>
      <span aria-hidden="true">🔥</span> {days}-day run
    </span>
  );
}

const TILES: Array<{ to: string; icon: string; label: string; sub: string }> = [
  { to: '/setup?mode=endless', icon: 'infinity', label: 'Endless', sub: 'Runs till you stop' },
  { to: '/tap', icon: 'tap', label: 'Tap Mode', sub: 'Your tempo, just a click' },
  { to: '/library', icon: 'music', label: 'Beat Library', sub: '100 built-in beats' },
  { to: '/my-beats', icon: 'folder', label: 'MY BEATS', sub: 'Bring your own tracks' },
  { to: '/dictionary', icon: 'book', label: 'Dictionary', sub: 'Perfect, near, multi' },
  { to: '/words', icon: 'words', label: 'Word Generator', sub: 'Word-drop drills' },
  { to: '/stats', icon: 'chart', label: 'Stats', sub: 'Streaks and bars' },
  { to: '/settings', icon: 'settings', label: 'Settings', sub: 'Offset, volume, theme' },
  { to: '/how', icon: 'help', label: 'How to Play', sub: '4 steps, 30 seconds' },
];

export function Home() {
  const streaks = useStore(streakStore);
  const days = currentStreak(streaks.days);
  const dailyDone = isDailyDone();
  const startDaily = async () => {
    try {
      await launchSession(dailyLaunchOptions());
    } catch {
      toast('Rhymes are still loading. Try again in a sec.');
    }
  };
  return (
    <main class="screen home" id="main">
      <section class="hero">
        <div class="hero__brand">
          <LogoMark size={84} />
          <h1 class="hero__title" aria-label="BARS UP">
            <Wordmark size="xl" />
          </h1>
        </div>
        <p class="hero__tagline">Land it on the four.</p>
        <p class="hero__sub">Freestyle trainer. Beat drops, words drop, you drop bars.</p>
        <StreakFlame days={days} />
        <button class="btn btn--primary btn--xl btn--drop" onClick={() => navigate('/setup')} data-testid="drop-in">
          DROP IN
        </button>
        <button class={`daily${dailyDone ? ' is-done' : ''}`} onClick={startDaily} data-testid="daily">
          <span class="daily__icon">{dailyDone ? '✅' : <Icon name="calendar" />}</span>
          <span class="daily__text">
            <strong>Daily Challenge</strong>
            <span>{dailyDone ? 'Done for today. Run it again anyway?' : '16 bars · Intermediate · same words for everyone today'}</span>
          </span>
          <Icon name="next" />
        </button>
      </section>
      <nav class="tiles" aria-label="More modes and tools">
        {TILES.map((t) => (
          <button class="tile" key={t.to} onClick={() => navigate(t.to)}>
            <Icon name={t.icon} size={26} />
            <span class="tile__label">{t.label}</span>
            <span class="tile__sub">{t.sub}</span>
          </button>
        ))}
      </nav>
      <footer class="foot">
        <span>Rhymes from the CMU Pronouncing Dictionary. Beats synthesized live in your browser.</span>
        <button class="linkbtn" onClick={() => navigate('/settings?s=about')}>About</button>
      </footer>
    </main>
  );
}
