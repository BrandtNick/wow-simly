import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

// The few building blocks every page shares. Square-ish corners, hairline
// borders, no glows or gradients: the data carries the color.

// Table rows: the header row over a stronger rule, body rows tinted on hover.
export const headRowClass = 'border-b border-border-strong'
export const rowClass = 'border-b border-border transition-colors last:border-b-0 hover:bg-raised/50'

export const fieldClass =
  'h-10 min-w-0 rounded-lg border border-border-strong bg-bg px-3 text-text transition-colors placeholder:text-faint hover:border-faint focus:border-accent focus:outline-none disabled:opacity-50'

// A card. The title sits inside it, above the content, without a ruled header.
export const Panel = ({
  title,
  aside,
  children,
  id,
}: {
  title?: ReactNode
  aside?: ReactNode
  children: ReactNode
  id?: string
}) => (
  <section id={id} className="scroll-mt-32 rounded-xl border border-border bg-surface p-5">
    {title && (
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        {aside && <div className="text-muted">{aside}</div>}
      </header>
    )}
    {children}
  </section>
)

const buttonStyles = {
  primary: 'bg-accent font-semibold text-accent-ink hover:brightness-110 disabled:bg-raised disabled:text-faint disabled:hover:brightness-100',
  secondary: 'border border-border-strong text-text hover:bg-raised disabled:opacity-40',
  danger: 'border border-border-strong text-muted hover:border-danger hover:text-danger disabled:opacity-40',
}

export const Button = ({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof buttonStyles }) => (
  <button
    type="button"
    {...props}
    className={`h-10 rounded-lg px-4 transition enabled:active:scale-[0.98] disabled:cursor-not-allowed ${buttonStyles[variant]} ${className}`}
  />
)

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="flex flex-col gap-1.5">
    <span className="text-muted">{label}</span>
    {children}
    {hint && <span className="text-xs text-faint">{hint}</span>}
  </label>
)

// One choice out of a few: a recessed track with the active option raised.
export const Segmented = <T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  label: string
}) => (
  <div role="radiogroup" aria-label={label} className="flex w-fit flex-wrap gap-1 rounded-lg border border-border bg-bg p-1">
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        role="radio"
        aria-checked={option.value === value}
        onClick={() => onChange(option.value)}
        className={`h-8 rounded-md px-3 transition active:scale-[0.97] ${
          option.value === value ? 'bg-raised font-medium text-text shadow-sm' : 'text-muted hover:text-text'
        }`}
      >
        {option.label}
      </button>
    ))}
  </div>
)

export const ErrorText = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="whitespace-pre-line text-danger">
    {children}
  </p>
)

// The first `limit` items, and a button to show the rest.
export const useShowAll = <T,>(items: T[], limit: number) => {
  const [all, setAll] = useState(false)
  const toggle =
    items.length > limit ? (
      <button type="button" onClick={() => setAll(!all)} className="mt-3 text-accent hover:underline">
        {all ? 'Show fewer' : `Show all ${items.length}`}
      </button>
    ) : null
  return { shown: all ? items : items.slice(0, limit), toggle }
}

// A chip that toggles. The hidden checkbox handles keyboard and screen readers.
export const ToggleChip = ({ checked, onToggle, children }: { checked: boolean; onToggle?: () => void; children: ReactNode }) => (
  <label
    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
      checked ? 'border-accent/35 bg-accent/10' : 'border-border-strong hover:border-text'
    }`}
  >
    <input type="checkbox" className="sr-only" checked={checked} disabled={!onToggle} onChange={onToggle} />
    {children}
  </label>
)

// A thin bar filled to a fraction (0 to 1) in the chart color. The number next to it
// carries the value, so screen readers skip the bar. className sets height and width.
export const Meter = ({ fraction, className = 'h-1.5' }: { fraction: number; className?: string }) => (
  <span aria-hidden className={`block overflow-hidden rounded-full bg-raised ${className}`}>
    <span className="block h-full rounded-full bg-chart" style={{ width: `${Math.min(Math.max(fraction, 0), 1) * 100}%` }} />
  </span>
)

// A placeholder block while something loads. It pulses unless motion is reduced.
export const Skeleton = ({ className = '' }: { className?: string }) => (
  <div aria-hidden className={`rounded-xl bg-raised motion-safe:animate-pulse ${className}`} />
)
