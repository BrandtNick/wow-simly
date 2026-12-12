import { CodeXml, Gem, Layers, Scale, Zap, type LucideIcon } from 'lucide-react'
import { jobTypeLabels, type JobType } from 'shared/options'

// Top Gear first: it is what most people come for.
export const simTypes: { type: JobType; icon: LucideIcon; short: string; hint: string }[] = [
  {
    type: 'topgear',
    icon: Layers,
    short: 'Your best mix of items',
    hint: 'Tries combinations of your equipped, bag and vault items. Paste a /simc export to include bags and vault.',
  },
  { type: 'quick', icon: Zap, short: 'Your DPS in the gear you wear', hint: 'A single sim of your character as it is.' },
  {
    type: 'droptimizer',
    icon: Gem,
    short: 'Upgrades from a raid or dungeon',
    hint: 'Sims every drop that fits you, at the item level of the chosen difficulty.',
  },
  {
    type: 'statweights',
    icon: Scale,
    short: 'What each stat is worth to you',
    hint: 'How much DPS each stat point is worth, with a Pawn string. About 6× slower than a Quick Sim.',
  },
  {
    type: 'advanced',
    icon: CodeXml,
    short: 'Your own SimC input',
    hint: 'Add an action list or options; lines you add override the settings. Options that read or write files, use the network or set threads are refused.',
  },
]

export const SimTypeCards = ({
  types,
  value,
  onChange,
}: {
  types: typeof simTypes
  value: JobType
  onChange: (type: JobType) => void
}) => (
  // Phones get small tiles (icon and name); the hint below says what the chosen one does.
  <div role="radiogroup" aria-label="Sim type" className="grid grid-cols-3 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-5">
    {types.map(({ type, icon: Icon, short }) => {
      const active = type === value
      return (
        <button
          key={type}
          type="button"
          role="radio"
          aria-checked={active}
          onClick={() => onChange(type)}
          className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition active:scale-[0.99] sm:flex-row sm:gap-3 sm:p-3 sm:text-left ${
            active
              ? 'border-accent bg-[color-mix(in_oklab,var(--accent)_8%,var(--surface))]'
              : 'border-border bg-surface hover:border-border-strong hover:bg-raised'
          }`}
        >
          <span
            className={`grid size-9 shrink-0 place-items-center rounded-lg transition-colors sm:size-11 ${
              active ? 'bg-accent text-accent-ink' : 'bg-[color-mix(in_oklab,var(--accent)_12%,transparent)] text-accent'
            }`}
          >
            <Icon aria-hidden className="size-5" strokeWidth={1.75} />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="font-display text-sm leading-tight font-semibold sm:text-base">{jobTypeLabels[type]}</span>
            <span className="hidden text-muted sm:block">{short}</span>
          </span>
        </button>
      )
    })}
  </div>
)
