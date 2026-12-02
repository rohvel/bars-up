/** Rounded-square equalizer logo mark. The 4th bar bounces once on mount; the ball pulses on hover. */
export function LogoMark({ size = 56, animate = true }: { size?: number; animate?: boolean }) {
  return (
    <svg
      class={`logomark${animate ? ' logomark--animate' : ''}`}
      width={size}
      height={size}
      viewBox="0 0 512 512"
      role="img"
      aria-label="BARS UP logo"
    >
      <defs>
        <filter id="lm-glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>
      <rect width="512" height="512" rx="112" fill="#0a0616" />
      <rect x="102" y="294" width="56" height="110" rx="14" fill="#5b3fb8" />
      <rect x="186" y="244" width="56" height="160" rx="14" fill="#7350e0" />
      <rect x="270" y="194" width="56" height="210" rx="14" fill="#8b5cf6" />
      <g class="logomark__bar4">
        <rect x="354" y="144" width="56" height="260" rx="14" fill="#ec4899" />
        <g class="logomark__ball">
          <circle cx="382" cy="92" r="34" fill="#22d3ee" filter="url(#lm-glow)" opacity="0.9" />
          <circle cx="382" cy="92" r="28" fill="#22d3ee" />
          <circle cx="373" cy="83" r="8" fill="#ecfeff" opacity="0.85" />
        </g>
      </g>
    </svg>
  );
}
