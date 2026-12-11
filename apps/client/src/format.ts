const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

export const formatNumber = (value: number) => integer.format(value)
export const formatCompact = (value: number) => compact.format(value)
export const formatPercent = (share: number) => `${(share * 100).toFixed(1)}%`

// "deathknight" -> "Deathknight", "beast_mastery" -> "Beast Mastery"
export const titleCase = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())

// 75 -> "1:15"
export const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

const oneDecimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
export const formatDecimal = (value: number) => oneDecimal.format(value)

// simc falls back to internal names such as "pick_up_fragment"; show those readably.
export const displayName = (label: string) => (label.includes('_') ? titleCase(label) : label)

// Labels used by more than one row, e.g. three different "Voidfall" buffs.
export const repeatedLabels = (rows: { label: string }[]) => {
  const counts = new Map<string, number>()
  for (const { label } of rows) counts.set(label, (counts.get(label) ?? 0) + 1)
  return new Set([...counts].filter(([, count]) => count > 1).map(([label]) => label))
}
