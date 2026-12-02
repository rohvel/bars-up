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
    <svg class="wordmark__a" viewBox="0 0 66 100" aria-hidden="true" focusable="false">
      <path d="M0 100 L19 0 H47 L66 100 H44 L33 34 L22 100 Z" fill="currentColor" />
      <path d="M20.5 84 L33 65 L45.5 84" fill="none" stroke="var(--rhyme-a)" stroke-width="9" stroke-linejoin="miter" stroke-linecap="butt" />
    </svg>
  );
}
