import { useState } from 'react'
import type { StatWeights as Weights } from 'shared'
import { Button, Panel } from '../ui.tsx'

const COPIED_FOR_MS = 2000

const CopyButton = ({ text }: { text: string }) => {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), COPIED_FOR_MS)
  }
  return (
    <Button variant="secondary" onClick={copy} className="shrink-0">
      {copied ? 'Copied' : 'Copy Pawn string'}
    </Button>
  )
}

export const StatWeights = ({ weights, pawn }: Weights) => (
  <Panel title="Stat weights" aside="Relative to your primary stat">
    <div className="flex flex-col gap-4">
      <table className="w-full">
        <thead className="text-faint">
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
              <td className="py-1.5 text-right font-mono font-medium tabular-nums">{weight.normalized.toFixed(2)}</td>
              <td className="py-1.5 text-right font-mono text-muted tabular-nums">{weight.value.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center gap-3">
        <code className="h-9 min-w-0 flex-1 truncate rounded-sm border border-border-strong bg-bg px-3 font-mono text-xs leading-9 text-muted">
          {pawn}
        </code>
        <CopyButton text={pawn} />
      </div>
    </div>
  </Panel>
)
