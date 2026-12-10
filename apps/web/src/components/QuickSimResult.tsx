import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Job, QuickSimResult as Result } from 'shared'
import { reportUrl } from '../api.ts'
import { formatCompact, formatNumber, formatPercent } from '../format.ts'
import { Droptimizer } from './Droptimizer.tsx'
import { StatWeights } from './StatWeights.tsx'
import { TopGear } from './TopGear.tsx'

const Card = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
    <h2 className="font-semibold text-muted">{title}</h2>
    {children}
  </section>
)

const DpsChart = ({ timeline }: { timeline: number[] }) => {
  const data = timeline.map((dps, second) => ({ second, dps }))
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="dpsFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis dataKey="second" tick={{ fill: 'var(--muted)' }} stroke="var(--border)" unit="s" minTickGap={40} />
        <YAxis tick={{ fill: 'var(--muted)' }} stroke="var(--border)" tickFormatter={formatCompact} width={48} />
        <Tooltip
          contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6 }}
          labelFormatter={(second) => `${second} s`}
          formatter={(value) => [formatNumber(Number(value)), 'DPS']}
        />
        <Area dataKey="dps" stroke="var(--accent)" strokeWidth={1.5} fill="url(#dpsFill)" isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export const QuickSimResult = ({ job, result }: { job: Job; result: Result }) => {
  const { player, abilities, buffs } = result
  const { options } = job
  // Bars are relative to the top ability, so small differences stay visible.
  const topDps = abilities[0]?.dps ?? 1
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-base font-semibold">{player.name}</p>
          <p className="text-muted">
            {player.spec} · item level {player.itemLevel}
          </p>
        </div>
        <div className="text-right">
          <p className="text-4xl font-bold text-accent [text-shadow:0_0_24px_var(--glow)]">{formatNumber(result.dps)}</p>
          <p className="text-muted">DPS ± {formatNumber(result.dpsError)}</p>
        </div>
      </section>

      <p className="text-muted">
        {options.fightStyle} · {options.maxTime} s · {options.targets} {options.targets === 1 ? 'target' : 'targets'} ·{' '}
        {formatNumber(result.iterations)} iterations · SimC {result.simc.version} ·{' '}
        <a href={reportUrl(job.id)} target="_blank" rel="noreferrer" className="text-accent hover:underline">
          Full SimC report
        </a>
      </p>

      {result.droptimizer && <Droptimizer {...result.droptimizer} baseline={result.dps} />}
      {result.topGear && <TopGear {...result.topGear} items={job.character.items} />}
      {result.statWeights && <StatWeights {...result.statWeights} />}

      <Card title="DPS over time">
        <DpsChart timeline={result.timeline} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card title="Damage breakdown">
          <table className="w-full">
            <tbody>
              {abilities.map((ability) => (
                <tr key={ability.name} className="border-t border-border">
                  <td className="py-1.5 pr-3">{ability.label}</td>
                  <td className="w-1/3 py-1.5 pr-3">
                    <div className="h-1.5 rounded-full bg-bg">
                      <div className="h-full rounded-full bg-accent" style={{ width: formatPercent(ability.dps / topDps) }} />
                    </div>
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{formatNumber(ability.dps)}</td>
                  <td className="py-1.5 text-right text-muted tabular-nums">{formatPercent(ability.share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Buff uptime">
          <table className="w-full">
            <tbody>
              {buffs.map((buff) => (
                <tr key={buff.name} className="border-t border-border">
                  <td className="py-1.5 pr-3">{buff.label}</td>
                  <td className="py-1.5 text-right text-muted tabular-nums">{buff.uptime.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  )
}
