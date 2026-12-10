import { useState } from 'react'
import type { StatWeights as Weights } from 'shared'

const COPIED_FOR_MS = 2000

const CopyButton = ({ text }: { text: string }) => {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), COPIED_FOR_MS)
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="shrink-0 rounded-md border border-border px-3 py-1.5 text-muted hover:border-accent hover:text-accent"
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

export const StatWeights = ({ weights, pawn }: Weights) => (
  <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
    <h2 className="font-semibold text-muted">Stat weights</h2>
    <table className="w-full">
      <thead className="text-muted">
        <tr>
          <th className="pb-2 text-left font-normal">Stat</th>
          <th className="pb-2 text-right font-normal">Weight</th>
          <th className="pb-2 text-right font-normal">DPS per point</th>
        </tr>
      </thead>
      <tbody>
        {weights.map((weight) => (
          <tr key={weight.stat} className="border-t border-border">
            <td className="py-1.5">{weight.stat}</td>
            <td className="py-1.5 text-right font-semibold text-accent tabular-nums">{weight.normalized.toFixed(2)}</td>
            <td className="py-1.5 text-right text-muted tabular-nums">{weight.value.toFixed(2)}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <div className="flex items-center gap-3">
      <code className="min-w-0 flex-1 truncate rounded-md border border-border bg-bg px-3 py-2 text-xs text-muted">
        {pawn}
      </code>
      <CopyButton text={pawn} />
    </div>
  </section>
)
