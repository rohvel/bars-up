/** "BARS UP" wordmark: Anton, all caps, slight -2deg italic skew, upward chevron in place of the A crossbar. */
export function Wordmark({ size = 'lg' }: { size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  return (
    <span class={`wordmark wordmark--${size}`} role="img" aria-label="BARS UP">
      <span class="wordmark__inner" aria-hidden="true">
        <span>B</span>
        <AGlyph />
        <span>RS&nbsp;UP</span>
      </span>
    </span>
  );
}

export function AGlyph() {
  return (
    <svg class="wordmark__a" viewBox="0 0 60 100" aria-hidden="true" focusable="false">
      <path d="M0 100 L18 0 H42 L60 100 H43 L30 24 L17 100 Z" fill="currentColor" />
      <path d="M17.5 86 L30 68 L42.5 86" fill="none" stroke="var(--rhyme-a)" stroke-width="9" stroke-linejoin="miter" stroke-linecap="butt" />
    </svg>
  );
}
