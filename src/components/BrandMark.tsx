interface BrandMarkProps {
  size?: number;
  className?: string;
}

/** Starport's compass-star mark, drawn to sit alongside the Origin-inspired type. */
export function BrandMark({ size = 34, className }: BrandMarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="29" stroke="currentColor" strokeOpacity=".28" strokeWidth="1.4" />
      <path d="M32 6 37.2 26.8 58 32 37.2 37.2 32 58 26.8 37.2 6 32 26.8 26.8Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M32 20 35 29 44 32 35 35 32 44 29 35 20 32 29 29Z" fill="currentColor" />
      <circle cx="32" cy="32" r="3" fill="var(--accent)" />
    </svg>
  );
}
