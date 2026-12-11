import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

// The few building blocks every page shares. Square-ish corners, hairline
// borders, no glows or gradients: the data carries the color.

export const fieldClass =
  'h-9 min-w-0 rounded-sm border border-border-strong bg-bg px-3 text-text placeholder:text-faint focus:border-accent focus:outline-none disabled:opacity-50'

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
  <section id={id} className="scroll-mt-20 rounded-sm border border-border bg-surface">
    {title && (
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-2.5">
        <h2 className="font-semibold">{title}</h2>
        {aside && <div className="text-muted">{aside}</div>}
      </header>
    )}
    <div className="p-4">{children}</div>
  </section>
)

const buttonStyles = {
  primary: 'bg-accent font-semibold text-accent-ink hover:brightness-110 disabled:bg-raised disabled:text-faint disabled:hover:brightness-100',
  secondary: 'border border-border-strong text-text hover:border-text disabled:opacity-40',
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
    className={`h-9 rounded-sm px-4 disabled:cursor-not-allowed ${buttonStyles[variant]} ${className}`}
  />
)

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="flex flex-col gap-1.5">
    <span className="text-muted">{label}</span>
    {children}
    {hint && <span className="text-xs text-faint">{hint}</span>}
  </label>
)

// One choice out of a few, as connected buttons.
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
  <div role="radiogroup" aria-label={label} className="flex w-fit flex-wrap rounded-sm border border-border-strong">
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        role="radio"
        aria-checked={option.value === value}
        onClick={() => onChange(option.value)}
        className={`h-9 border-r border-border-strong px-4 last:border-r-0 ${
          option.value === value ? 'bg-text font-medium text-bg' : 'text-muted hover:bg-raised hover:text-text'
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
