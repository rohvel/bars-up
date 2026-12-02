import { render } from 'preact';
import { App } from './ui/App';
import { engine } from './audio/engine';
import { loadRhymeIndex } from './data/rhymeIndex';
import './ui/styles/base.css';
import './ui/styles/screens.css';
import './ui/styles/game.css';
import './ui/styles/library.css';
import './ui/styles/tools.css';

render(<App />, document.getElementById("app")!);
window.__barsUp = { ...(window.__barsUp ?? {}), engine };
if (window.__BARS_UP_TEST__) {
  void import('./testHooks').then((m) => {
    window.__barsUp = { ...(window.__barsUp ?? {}), ...m };
  });
}

// Unlock the AudioContext on the very first gesture (iOS Safari requirement).
const unlock = () => {
  void engine.unlock();
  window.removeEventListener('pointerdown', unlock, true);
  window.removeEventListener('keydown', unlock, true);
};
window.addEventListener('pointerdown', unlock, true);
window.addEventListener('keydown', unlock, true);

// Lazy-load rhyme data after first paint.
const idle = (cb: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(cb, { timeout: 1500 }) : setTimeout(cb, 200));
requestAnimationFrame(() => idle(() => void loadRhymeIndex().catch(() => {})));

// Service worker (installable PWA, offline after the first visit).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => {});
  });
}
