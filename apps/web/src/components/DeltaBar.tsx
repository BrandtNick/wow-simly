// A DPS change as a bar from a center line: right in the chart color for a
// gain, left in grey for a loss, scaled to the largest change in the list.
// The number beside it carries the value, so the bar is decoration for screen readers.
export const DeltaBar = ({ delta, max }: { delta: number; max: number }) => {
  const half = max > 0 ? (Math.min(Math.abs(delta) / max, 1) * 100) / 2 : 0
  return (
    <div aria-hidden className="relative h-2 w-full">
      <div className="absolute -inset-y-1 left-1/2 w-px bg-border-strong" />
      {half > 0 && (
        <div
          className={`absolute inset-y-0 ${delta > 0 ? 'left-1/2 rounded-r-full bg-chart' : 'right-1/2 rounded-l-full bg-faint/50'}`}
          style={{ width: `${half}%` }}
        />
      )}
    </div>
  )
}
