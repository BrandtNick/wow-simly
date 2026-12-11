// Simly's mark: a rising line on a rounded tile, like a sim result going up.
// The tile takes the theme accent; the line is the accent's ink color.
export const Logo = ({ className = 'size-7' }: { className?: string }) => (
  <svg viewBox="0 0 32 32" aria-hidden className={className}>
    <rect x="1" y="1" width="30" height="30" rx="9" fill="var(--accent)" />
    <path
      d="M8 21.5 13 15.5 17.5 19 24 11"
      fill="none"
      stroke="var(--accent-ink)"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="24" cy="11" r="2.6" fill="var(--accent-ink)" />
  </svg>
)
