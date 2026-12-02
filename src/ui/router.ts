/** Hash router: #/path?query. Works on GitHub Pages and offline. */
import { useEffect, useState } from 'preact/hooks';

export interface Route { path: string; params: URLSearchParams }

function parse(): Route {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, query] = raw.split('?') as [string, string | undefined];
  return { path: path || '/', params: new URLSearchParams(query ?? '') };
}

export function navigate(to: string, replace = false) {
  const hash = `#${to.startsWith('/') ? to : `/${to}`}`;
  if (replace) history.replaceState(null, '', hash);
  else if (location.hash !== hash) location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parse());
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
