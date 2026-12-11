import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatCompact, formatNumber, formatTime } from '../format.ts'

type Props = {
  values: number[] // one per second
  label: string // what a value is, e.g. "DPS"
  average?: number // drawn as a dashed reference line
  height?: number
}

// One series per chart: a 2px line over a faint wash, hairline grid, and a
// crosshair tooltip. Colors come from the theme's chart token.
export const TimelineChart = ({ values, label, average, height = 280 }: Props) => {
  const data = values.map((value, second) => ({ second, value }))
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 12, right: average === undefined ? 12 : 96, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="second"
          tickFormatter={formatTime}
          tick={{ fill: 'var(--faint)', fontSize: 13 }}
          stroke="var(--border)"
          tickLine={false}
          minTickGap={48}
        />
        <YAxis
          tickFormatter={formatCompact}
          tick={{ fill: 'var(--faint)', fontSize: 13 }}
          stroke="var(--border)"
          tickLine={false}
          axisLine={false}
          width={48}
        />
        <Tooltip
          cursor={{ stroke: 'var(--border-strong)' }}
          contentStyle={{ background: 'var(--raised)', border: '1px solid var(--border-strong)', borderRadius: 2 }}
          labelStyle={{ color: 'var(--muted)' }}
          itemStyle={{ color: 'var(--text)' }}
          labelFormatter={(second) => formatTime(Number(second))}
          formatter={(value) => [formatNumber(Number(value)), label]}
        />
        {average !== undefined && (
          <ReferenceLine
            y={average}
            stroke="var(--muted)"
            strokeWidth={1.5}
            strokeDasharray="6 4"
            label={{
              value: `Average ${formatCompact(average)}`,
              position: 'right',
              fill: 'var(--muted)',
              fontSize: 13,
            }}
          />
        )}
        <Area
          dataKey="value"
          type="linear"
          stroke="var(--chart)"
          strokeWidth={2}
          strokeLinejoin="round"
          fill="var(--chart)"
          fillOpacity={0.1}
          isAnimationActive={false}
          activeDot={{ r: 4, stroke: 'var(--surface)', strokeWidth: 2, fill: 'var(--chart)' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
