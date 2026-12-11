import { useState } from 'react'

type Theme = 'fel' | 'void'

// swatch: each theme's own accent (index.css), shown whichever theme is active.
const themes: { id: Theme; label: string; swatch: string }[] = [
  { id: 'fel', label: 'Fel', swatch: '#8be36b' },
  { id: 'void', label: 'Void', swatch: '#8fb0ff' },
]

// index.html sets data-theme before first paint; this only reads and changes it.
const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'void' ? 'void' : 'fel')

// The favicon follows the theme too (public/favicon-<theme>.svg).
const applyTheme = (theme: Theme) => {
  document.documentElement.dataset.theme = theme
  document.querySelector<HTMLLinkElement>('#favicon')?.setAttribute('href', `/favicon-${theme}.svg`)
  localStorage.setItem('theme', theme)
}

// Both themes side by side, the active one raised: what each click does is visible.
export const ThemeToggle = () => {
  const [theme, setTheme] = useState(currentTheme)
  return (
    <div role="radiogroup" aria-label="Theme" className="flex gap-1 rounded-lg border border-border bg-bg p-1">
      {themes.map(({ id, label, swatch }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={id === theme}
          onClick={() => {
            applyTheme(id)
            setTheme(id)
          }}
          className={`flex h-7 items-center gap-2 rounded-md px-2.5 transition-colors ${
            id === theme ? 'bg-raised text-text shadow-sm' : 'text-faint hover:text-muted'
          }`}
        >
          <span
            aria-hidden
            className={`size-2.5 rotate-45 ${id === theme ? '' : 'opacity-50'}`}
            style={{ background: swatch }}
          />
          {/* Phones show only the colored diamonds; the name stays for screen readers. */}
          <span className="sr-only sm:not-sr-only">{label}</span>
        </button>
      ))}
    </div>
  )
}
