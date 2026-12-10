import { useState } from 'react'

type Theme = 'fel' | 'void'

const labels: Record<Theme, string> = { fel: 'Fel', void: 'Void' }

// index.html sets data-theme before first paint; this only reads and flips it.
const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'void' ? 'void' : 'fel')

const applyTheme = (theme: Theme) => {
  document.documentElement.dataset.theme = theme
  localStorage.setItem('theme', theme)
}

export const ThemeToggle = () => {
  const [theme, setTheme] = useState(currentTheme)
  const next: Theme = theme === 'fel' ? 'void' : 'fel'
  return (
    <button
      type="button"
      title={`Switch to ${labels[next]} theme`}
      onClick={() => {
        applyTheme(next)
        setTheme(next)
      }}
      className="flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-muted hover:text-text"
    >
      <span className="size-2.5 rounded-full bg-accent shadow-[0_0_8px_var(--accent)]" />
      {labels[theme]}
    </button>
  )
}
