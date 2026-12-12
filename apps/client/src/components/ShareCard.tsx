import { useRef, useState } from 'react'
import { toBlob } from 'html-to-image'
import { toast } from 'sonner'
import type { Job, QuickSimResult } from 'shared'
import { jobTypeLabels } from 'shared/options'
import { classColor } from '../classes.ts'
import { displayName, formatNumber, formatPercent, formatTime, plural } from '../format.ts'
import { Logo } from '../Logo.tsx'
import { Button, Meter } from '../ui.tsx'
import { useCharacterRender } from './CharacterBanner.tsx'

const TOP_ABILITIES = 5
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const formatDate = (iso: string) => dateFormat.format(new Date(iso))

// The best change a Top Gear or Droptimizer result found, as one line.
const highlight = (job: Job, result: QuickSimResult) => {
  const best = result.topGear?.combos[0]
  if (best && (best.changes.length > 0 || best.extras?.length)) {
    const names = best.changes.map(({ key }) => job.character.items.find((item) => item.key === key)?.name ?? 'No off hand')
    return `Best: ${[...names, ...(best.extras ?? [])].join(', ')} (+${formatNumber(best.dps - result.dps)})`
  }
  const drop = result.droptimizer?.drops[0]
  if (drop && drop.dps > result.dps) return `Best drop: ${drop.name} (+${formatNumber(drop.dps - result.dps)})`
  return null
}

// A fixed-size summary drawn off screen and turned into an image. Outside images
// only work when their server allows it (CORS): Blizzard's renders do, Wowhead's icons do not.
const Card = ({ job, result, render }: { job: Job; result: QuickSimResult; render: string | null }) => {
  const top = result.abilities.slice(0, TOP_ABILITIES)
  const fight = result.details ?? job.options
  const line = highlight(job, result)
  return (
    <div className={`flex ${render ? 'w-[780px]' : 'w-[640px]'} flex-col gap-5 rounded-2xl border border-border-strong bg-surface p-7 text-left font-sans text-text`}>
      <div className="flex items-center justify-between text-muted">
        <span className="flex items-center gap-2 font-semibold text-text">
          <Logo className="size-6" /> Simly
        </span>
        <span>
          {jobTypeLabels[job.type]} · {formatDate(job.createdAt)}
        </span>
      </div>
      <div className="flex gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <div className="flex items-end justify-between gap-6">
            <div>
              <p className="text-3xl font-semibold" style={{ color: classColor(job.character.className) }}>
                {result.player.name}
              </p>
              <p className="text-muted">{result.player.spec}</p>
              <p className="text-muted">item level {result.player.itemLevel}</p>
            </div>
            <div className="text-right">
              <p className="font-display text-5xl font-semibold tracking-tight">{formatNumber(result.dps)}</p>
              <p className="text-muted">DPS</p>
            </div>
          </div>
          {line && <p className="rounded-lg bg-raised px-3 py-2">{line}</p>}
          <div className="flex flex-col gap-2">
            {top.map((ability) => (
              <div key={ability.name} className="grid grid-cols-[10rem_1fr_3.5rem] items-center gap-3">
                <span className="truncate">{displayName(ability.label)}</span>
                <Meter fraction={ability.share / top[0]!.share} className="h-2" />
                <span className="text-right text-muted tabular-nums">{formatPercent(ability.share)}</span>
              </div>
            ))}
          </div>
          <p className="text-sm text-faint">
            {fight.fightStyle} · {formatTime(result.fightLength)} · {fight.targets} {plural(fight.targets, 'target')}
          </p>
        </div>
        {/* The character in its transmog, cropped head to knees like the results banner. */}
        {render && (
          <div className="relative w-56 shrink-0 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_15%,black_85%,transparent),linear-gradient(to_bottom,black_80%,transparent)] [mask-composite:intersect]">
            <img
              src={render}
              alt=""
              crossOrigin="anonymous"
              className="absolute top-[-18%] left-1/2 h-[150%] max-w-none -translate-x-1/2"
            />
          </div>
        )}
      </div>
    </div>
  )
}

// Copies the card as an image, ready to paste anywhere; downloads it where the
// clipboard refuses images (plain http other than localhost, older browsers).
export const ShareCard = ({ job, result }: { job: Job; result: QuickSimResult }) => {
  const card = useRef<HTMLDivElement>(null)
  const render = useCharacterRender(job)
  const [busy, setBusy] = useState(false)
  const share = async () => {
    if (!card.current) return
    setBusy(true)
    try {
      const blob = await toBlob(card.current, { pixelRatio: 2 })
      if (!blob) throw new Error('No image')
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
        toast.success('Image copied to your clipboard')
      } catch {
        const link = Object.assign(document.createElement('a'), {
          href: URL.createObjectURL(blob),
          download: `${result.player.name}-${Math.round(result.dps)}.png`,
        })
        link.click()
        URL.revokeObjectURL(link.href)
        toast.success('Image downloaded')
      }
    } catch {
      toast.error('Could not make the image')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Button variant="secondary" onClick={() => void share()} disabled={busy}>
        {busy ? 'Making image…' : 'Share image'}
      </Button>
      <div aria-hidden className="pointer-events-none fixed top-0 -left-[10000px]">
        <div ref={card}>
          <Card job={job} result={result} render={render} />
        </div>
      </div>
    </>
  )
}
