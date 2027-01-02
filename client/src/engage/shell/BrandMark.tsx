import { useId } from 'react';

/** Messign's mark, the same drawing as the site icon (`/icon.svg`), without its white square. */
export function BrandMark({ size }: { size: number }): JSX.Element {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="148 158 196 196" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}a`} gradientUnits="userSpaceOnUse" x1="198" y1="352" x2="158" y2="376"><stop stopColor="#0fefdc" /><stop offset="1" stopColor="#14e8bd" /></linearGradient>
        <linearGradient id={`${id}b`} gradientUnits="userSpaceOnUse" x1="196" y1="282" x2="255" y2="358"><stop stopColor="#08fbe0" /><stop offset=".35" stopColor="#0df0f0" /><stop offset="1" stopColor="#41aaff" /></linearGradient>
        <linearGradient id={`${id}c`} gradientUnits="userSpaceOnUse" x1="247" y1="272" x2="318" y2="358"><stop stopColor="#33b9ff" /><stop offset=".45" stopColor="#5f8cff" /><stop offset="1" stopColor="#b03cfc" /></linearGradient>
      </defs>
      <g transform="translate(256 256) translate(-240 -315.5)">
        <path d="M179.5 305l21 48.5a23 23 0 1 1-42 0z" fill={`url(#${id}a)`} />
        <path d="M211.5 276l31 88" stroke={`url(#${id}b)`} strokeWidth="40" strokeLinecap="round" />
        <path d="M269 267.5l35.5 96.5" stroke={`url(#${id}c)`} strokeWidth="40" strokeLinecap="round" />
      </g>
    </svg>
  );
}
