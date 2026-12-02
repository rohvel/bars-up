import { ScreenHeader } from '../components/ScreenHeader';
import { navigate } from '../router';
import { settingsStore } from '../../storage/settings';

function Demo() {
  return (
    <div class="demo" aria-hidden="true">
      <span class="demo__dot" style={{ left: '12%' }} />
      <span class="demo__dot" style={{ left: '30%' }} />
      <span class="demo__dot" style={{ left: '48%' }} />
      <span class="demo__word">NIGHT</span>
      <span class="demo__ball" />
    </div>
  );
}

const STEPS = [
  { n: '1', title: 'Pick a beat', body: 'Choose from 100 built-in beats or your own. Set the tempo and how hard you want it.' },
  { n: '2', title: 'Wait for 4-3-2-1', body: 'One bar of clicks counts you in. Then the words start rolling up the lane.' },
  { n: '3', title: 'Land it on the four', body: 'The ball hops once per beat. Rap your bar and hit the rhyme word right as the ball lands on it, on beat 4.' },
  { n: '4', title: 'Read the colors', body: 'Pink and cyan show the rhyme scheme. A "?" with a hint like -ight means: bring your own rhyme.' },
];

export function HowTo() {
  return (
    <main class="screen howto" id="main">
      <ScreenHeader title="How to Play" />
      <Demo />
      <ol class="steps">
        {STEPS.map((s) => (
          <li class="step card" key={s.n}>
            <span class="step__n">{s.n}</span>
            <div>
              <h2 class="step__title">{s.title}</h2>
              <p class="desc">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <section class="card">
        <h2 class="label">Keys</h2>
        <ul class="keys">
          <li><kbd>Space</kbd> pause / resume</li>
          <li><kbd>Esc</kbd> quit to menu</li>
          <li><kbd>M</kbd> mute music</li>
          <li><kbd>←</kbd> <kbd>→</kbd> flip beats on setup</li>
        </ul>
      </section>
      <button class="btn btn--primary btn--xl" onClick={() => { settingsStore.set({ seenHowTo: true }); navigate('/setup'); }}>DROP IN</button>
    </main>
  );
}
