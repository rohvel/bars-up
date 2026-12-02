import type { ComponentChildren } from 'preact';
import { navigate } from '../router';
import { Icon } from './Icon';

export function ScreenHeader({ title, back = '/', right }: { title: string; back?: string; right?: ComponentChildren }) {
  return (
    <header class="screen-head">
      <button class="iconbtn" onClick={() => navigate(back)} aria-label="Back">
        <Icon name="back" />
      </button>
      <h1 class="screen-head__title">{title}</h1>
      <div class="screen-head__right">{right}</div>
    </header>
  );
}
