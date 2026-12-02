import { useEffect } from 'preact/hooks';
import { useRoute } from './router';
import { useStore } from '../storage/store';
import { settingsStore, prefersReducedMotion } from '../storage/settings';
import { engine } from '../audio/engine';
import { ToastHost } from './components/Toast';
import { Home } from './screens/Home';
import { Setup } from './screens/Setup';
import { Game } from './screens/Game';
import { Results } from './screens/Results';
import { TapMode } from './screens/TapMode';
import { Library } from './screens/Library';
import { MyBeats } from './screens/MyBeats';
import { BeatEditor } from './screens/BeatEditor';

export function App() {
  const route = useRoute();
  const s = useStore(settingsStore);

  useEffect(() => {
    document.documentElement.dataset.theme = s.theme;
    document.documentElement.classList.toggle('reduce-motion', prefersReducedMotion(s));
    engine.setMusicVolume(s.musicVolume);
    engine.setMetronomeVolume(s.metronomeVolume);
  }, [s.theme, s.reducedMotion, s.musicVolume, s.metronomeVolume]);

  useEffect(() => {
    if (route.path !== '/play') window.scrollTo(0, 0);
    const main = document.getElementById('main');
    main?.focus({ preventScroll: true });
  }, [route.path]);

  let screen;
  switch (route.path) {
    case '/setup': screen = <Setup route={route} />; break;
    case '/play': screen = <Game key={route.params.get('r') ?? 'play'} />; break;
    case '/results': screen = <Results />; break;
    case '/tap': screen = <TapMode />; break;
    case '/library': screen = <Library route={route} />; break;
    case '/my-beats': screen = <MyBeats />; break;
    case '/my-beats/edit': screen = <BeatEditor route={route} />; break;
    default: screen = <Home />;
  }
  return (
    <>
      <a class="skip" href="#main">Skip to content</a>
      <div class="bg" aria-hidden="true" />
      {screen}
      <ToastHost />
    </>
  );
}
