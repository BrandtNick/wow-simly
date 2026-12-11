import { Fragment, useState } from 'react'
import type { Ability } from 'shared'
import { displayName, formatCompact, formatNumber, formatPercent } from '../format.ts'
import { SpellLink } from './ItemLink.tsx'

// A thin bar from a square baseline to a rounded end, length relative to the top row.
const ShareBar = ({ share, top }: { share: number; top: number }) => (
  <div className="h-2 w-full">
    <div className="h-full rounded-full bg-chart" style={{ width: formatPercent(share / top) }} />
  </div>
)

const optional = (value: number | undefined, format: (value: number) => string) =>
  value === undefined ? '–' : format(value)

const numberCell = 'px-3 py-2.5 text-right tabular-nums'

const Row = ({ ability, top, depth, open, onToggle }: {
  ability: Ability
  top: number
  depth: number
  open: boolean
  onToggle?: () => void
}) => (
  <tr className={`border-b border-border transition-colors last:border-b-0 hover:bg-raised/50 ${depth > 0 ? 'bg-bg/40 text-muted' : ''}`}>
    <td className="py-2.5 pr-3" style={{ paddingLeft: 20 + depth * 20 }}>
      <span className="flex items-center gap-2">
        {onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-label={`${open ? 'Hide' : 'Show'} parts of ${displayName(ability.label)}`}
            className="w-4 text-faint hover:text-accent"
          >
            <span aria-hidden className={`inline-block transition-transform ${open ? 'rotate-90' : ''}`}>
              ›
            </span>
          </button>
        ) : (
          <span className="w-4" />
        )}
        <SpellLink spellId={ability.spellId} name={displayName(ability.label)} icon="small" />
        {ability.pet && <span className="rounded-md bg-raised px-1.5 text-xs text-muted">pet</span>}
      </span>
    </td>
    <td className="hidden w-40 py-2 pr-3 sm:table-cell">{depth === 0 && <ShareBar share={ability.share} top={top} />}</td>
    <td className={numberCell}>{formatPercent(ability.share)}</td>
    <td className={numberCell}>{formatNumber(ability.dps)}</td>
    <td className={`${numberCell} hidden md:table-cell`}>{optional(ability.casts, (casts) => (casts > 0 ? casts.toFixed(1) : '–'))}</td>
    <td className={`${numberCell} hidden md:table-cell`}>{optional(ability.hits, (hits) => hits.toFixed(1))}</td>
    <td className={`${numberCell} hidden lg:table-cell`}>{optional(ability.critRate, formatPercent)}</td>
    <td className={`${numberCell} hidden lg:table-cell`}>{optional(ability.averageHit, formatCompact)}</td>
  </tr>
)

export const AbilityTable = ({ abilities }: { abilities: Ability[] }) => {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const toggle = (name: string) =>
    setOpen((current) => {
      const next = new Set(current)
      if (!next.delete(name)) next.add(name)
      return next
    })
  const top = abilities[0]?.share ?? 1

  // Child rows render below their parent, indented, when the parent is open.
  const rows = (list: Ability[], depth: number): React.ReactNode =>
    list.map((ability) => {
      const children = ability.children ?? []
      const isOpen = open.has(ability.name)
      return (
        <Fragment key={`${depth}-${ability.name}`}>
          <Row
            ability={ability}
            top={top}
            depth={depth}
            open={isOpen}
            onToggle={children.length > 0 ? () => toggle(ability.name) : undefined}
          />
          {isOpen && rows(children, depth + 1)}
        </Fragment>
      )
    })

  return (
    <div className="-mx-5 -mb-5 overflow-x-auto">
      <table className="w-full">
        <thead className="text-faint">
          <tr className="border-b border-border-strong">
            <th className="py-2 pl-5 pr-3 text-left font-normal">Ability</th>
            <th className="hidden py-2 pr-3 font-normal sm:table-cell" />
            <th className="px-3 py-2 text-right font-normal">Share</th>
            <th className="px-3 py-2 text-right font-normal">DPS</th>
            <th className="hidden px-3 py-2 text-right font-normal md:table-cell">Casts</th>
            <th className="hidden px-3 py-2 text-right font-normal md:table-cell">Hits</th>
            <th className="hidden px-3 py-2 text-right font-normal lg:table-cell">Crit</th>
            <th className="hidden px-3 py-2 pr-5 text-right font-normal lg:table-cell">Avg hit</th>
          </tr>
        </thead>
        <tbody className="[&_td:last-child]:pr-5">{rows(abilities, 0)}</tbody>
      </table>
    </div>
  )
}
