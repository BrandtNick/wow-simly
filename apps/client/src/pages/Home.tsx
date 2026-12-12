import { useEffect, useState } from 'react'
import { CodeXml, Eraser, Gem, Layers, RotateCcw, Scale, Zap, type LucideIcon } from 'lucide-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import type { Character, SimOptions } from 'shared'
import { countSingleChecks, countTopGear, defaultTopGearSetup, expandItems, maxCombos, maxSingleChecks, type TopGearSetup } from 'shared/gear'
import { defaultSimOptions, fightStyles, jobTypeLabels, jobTypes, type FightStyle, type JobType } from 'shared/options'
import { createJob, getCatalog, getSession, parseSimc } from '../api.ts'
import { classColor, classLabels } from '../classes.ts'
import { ArmoryImport } from '../components/ArmoryImport.tsx'
import { DropPicker, type DropChoice } from '../components/DropPicker.tsx'
import { GearList } from '../components/GearList.tsx'
import { ItemPicker } from '../components/ItemPicker.tsx'
import { TopGearOptions } from '../components/TopGearOptions.tsx'
import { formatNumber, titleCase } from '../format.ts'
import { addToHistory } from '../history.ts'
import { addRecent, readRecent } from '../recent.ts'
import { Button, ErrorText, Field, Panel, Segmented, fieldClass } from '../ui.tsx'
import { usePersistentState } from '../usePersistentState.ts'

const precisions = [
  { label: 'Fast', value: 0.5 },
  { label: 'Normal', value: 0.2 },
  { label: 'High', value: 0.1 },
]

// Top Gear first: it is what most people come for.
const simTypes: { type: JobType; icon: LucideIcon; short: string; hint: string }[] = [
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

const SimTypeCards = ({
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

// Exports and armory imports start with a comment naming the character (and when it was exported).
const inputSummary = (text: string) => {
  const first = text.trimStart().split('\n')[0] ?? ''
  return first.startsWith('#') ? first.replace(/^#\s*/, '') : `${text.trim().split('\n').length} lines`
}

const CharacterPanel = ({ character, warnings, wide }: { character: Character; warnings: string[]; wide: boolean }) => {
  const levels = Object.fromEntries(
    character.items.filter((item) => item.source === 'equipped').map((item) => [item.slot, item.itemLevel]),
  )
  return (
    <Panel
      title={
        <span className="text-base" style={{ color: classColor(character.className) }}>
          {character.name}
        </span>
      }
      aside={`${character.level} ${titleCase(character.race)} ${titleCase(character.spec)} ${
        classLabels[character.className] ?? titleCase(character.className)
      }`}
    >
      <div className="flex flex-col gap-4">
        <GearList gear={character.gear} levels={levels} columnsClass={wide ? 'sm:grid-cols-2 2xl:grid-cols-4' : 'sm:grid-cols-2'} />
        {warnings.length > 0 && (
          <ul className="flex flex-col gap-1 border-l-2 border-warning pl-3 text-xs text-warning">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  )
}

export const Home = () => {
  // The character, sim type, settings and picks are remembered in this browser,
  // so going back from a sim finds the setup as it was.
  const [simType, setSimType] = usePersistentState<JobType>('sim.type', (stored) =>
    jobTypes.includes(stored as JobType) ? (stored as JobType) : 'topgear',
  )
  const [text, setText] = usePersistentState('sim.text', (stored) => (typeof stored === 'string' ? stored : ''))
  const [options, setOptions] = usePersistentState<SimOptions>('sim.options', (stored) => ({
    ...defaultSimOptions,
    ...(typeof stored === 'object' ? stored : {}),
  }))
  const [picked, setPicked] = usePersistentState<string[]>('sim.selected', (stored) =>
    Array.isArray(stored) ? stored.filter((key) => typeof key === 'string') : [],
  )
  const selected = new Set(picked)
  const [topGear, setTopGear] = usePersistentState<TopGearSetup>('sim.topgear', (stored) => ({
    ...defaultTopGearSetup,
    ...(typeof stored === 'object' ? stored : {}),
  }))
  const [drops, setDrops] = usePersistentState<DropChoice | null>('sim.drops', (stored) =>
    stored && typeof stored === 'object' ? (stored as DropChoice) : null,
  )
  const navigate = useNavigate()
  // Read once: the list only changes when a sim starts, which leaves this page.
  const [recent] = useState(readRecent)
  const [editing, setEditing] = useState(false)
  // A new character makes the Top Gear selection and item copies meaningless.
  const changeText = (value: string) => {
    setText(value)
    setPicked([])
    setTopGear((current) => ({ ...current, upgrades: {}, addSockets: [], catalyst: [] }))
  }
  const setOption = (patch: Partial<SimOptions>) => setOptions((current) => ({ ...current, ...patch }))
  const toggleItem = (key: string) =>
    setPicked((current) => (current.includes(key) ? current.filter((other) => other !== key) : [...current, key]))
  type Setup = { text: string; options: SimOptions; picked: string[]; topGear: TopGearSetup; drops: DropChoice | null }
  const restore = (setup: Setup) => {
    setText(setup.text)
    setOptions(setup.options)
    setPicked(setup.picked)
    setTopGear(setup.topGear)
    setDrops(setup.drops)
  }
  // Applies a reset, with an Undo in the toast.
  const reset = (patch: Partial<Setup>, message: string) => {
    const before = { text, options, picked, topGear, drops }
    restore({ ...before, ...patch })
    setEditing(false)
    toast(message, { action: { label: 'Undo', onClick: () => restore(before) } })
  }
  const gearReset = { picked: [], topGear: defaultTopGearSetup, drops: null }

  const parsed = useQuery({
    queryKey: ['parse', text],
    queryFn: () => parseSimc(text),
    enabled: text.trim().length > 0,
    // Keeps the last character on screen while a new input parses, so the page does not jump.
    placeholderData: (previous) => (text.trim() ? previous : undefined),
    retry: false,
    staleTime: Infinity,
  })

  const run = useMutation({
    mutationFn: () =>
      createJob({
        type: simType,
        text,
        options,
        items: picked,
        drops: drops ?? undefined,
        topGear: simType === 'topgear' ? topGear : undefined,
      }),
    onSuccess: ({ id }) => {
      const character = parsed.data?.character
      if (character) {
        addRecent({ name: character.name, className: character.className, realm: character.fields.server ?? '', text })
      }
      addToHistory({
        id,
        type: simType,
        name: character?.name ?? 'Unknown',
        className: character?.className,
        createdAt: new Date().toISOString(),
      })
      return navigate({ to: '/jobs/$jobId', params: { jobId: id } })
    },
  })

  const catalog = useQuery({ queryKey: ['catalog'], queryFn: getCatalog, staleTime: Infinity })
  const character = parsed.data?.character
  // With Top Gear's copies (upgrades, sockets, tier), as the server will build them.
  const gear = character && catalog.data ? expandItems(character.items, topGear, catalog.data, character.className) : character?.items
  const combos = gear ? countTopGear(gear, selected, topGear) : 0
  // Above maxCombos the server runs Smart Top Gear: each change alone first, then the best together.
  const singles = gear && combos > maxCombos ? countSingleChecks(gear, selected, topGear) : 0
  // The server offers Advanced mode only behind an access token.
  const session = useQuery({ queryKey: ['session'], queryFn: getSession })
  const types = simTypes.filter(({ type }) => type !== 'advanced' || session.data?.required)
  const hint = simTypes.find(({ type }) => type === simType)?.hint
  const advanced = simType === 'advanced'
  const ready: Record<JobType, boolean> = {
    quick: true,
    statweights: true,
    topgear: (combos > 1 || topGear.minItemLevel !== undefined) && singles <= maxSingleChecks,
    droptimizer: drops !== null,
    advanced: true,
  }
  const canRun = parsed.data && !run.isPending && ready[simType]
  const runLabel = run.isPending ? 'Starting…' : `Run ${jobTypeLabels[simType]}`
  const runSummary = !parsed.data
    ? 'Paste or import a character first.'
    : simType === 'topgear'
      ? `${formatNumber(combos)} ${combos === 1 ? 'combination' : 'combinations'}${singles > 0 ? ' · Smart' : ''}`
      : simType === 'droptimizer' && !drops
        ? 'Pick a raid or dungeon.'
        : parsed.data.character.name
  // Once a character is in, the input folds to one line. Advanced edits the input, so it stays open.
  const folded = Boolean(parsed.data) && !advanced && !editing
  const recentChips = recent.length > 0 && (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-muted">Recent</span>
      {recent.map((character) => (
        <button
          key={`${character.name}-${character.realm}`}
          type="button"
          onClick={() => changeText(character.text)}
          aria-pressed={character.text === text}
          title={character.realm ? `${character.name} · ${character.realm}` : character.name}
          className="rounded-lg border border-border-strong px-2.5 py-1 font-medium transition-colors hover:bg-raised aria-pressed:border-accent aria-pressed:bg-raised"
          style={{ color: classColor(character.className) }}
        >
          {character.name}
        </button>
      ))}
    </div>
  )

  // Ctrl+Enter (Cmd+Enter on a Mac) runs from anywhere on the page.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && canRun) run.mutate()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canRun, run.mutate])

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">New sim</h1>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex items-center gap-2" onClick={() => reset(gearReset, 'Gear choices reset')}>
              <RotateCcw size={16} aria-hidden /> Reset gear
            </Button>
            <Button
              variant="secondary"
              className="flex items-center gap-2"
              onClick={() => reset({ ...gearReset, text: '', options: defaultSimOptions }, 'Setup cleared')}
            >
              <Eraser size={16} aria-hidden /> Clear all
            </Button>
          </div>
        </div>
        <SimTypeCards types={types} value={simType} onChange={setSimType} />
        <p className="text-muted">{hint}</p>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid items-start gap-6 2xl:grid-cols-2">
          {folded ? (
            <div className="2xl:col-span-2">
              <Panel>
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <h2 className="text-lg font-semibold">SimC input</h2>
                    <p className="truncate text-muted">{inputSummary(text)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                    {recentChips}
                    <Button variant="secondary" onClick={() => setEditing(true)}>
                      Edit input
                    </Button>
                  </div>
                </div>
              </Panel>
            </div>
          ) : (
            <Panel
              title="SimC input"
              aside={
                parsed.data && !advanced ? (
                  <Button variant="secondary" className="h-9" onClick={() => setEditing(false)}>
                    Done
                  </Button>
                ) : (
                  <>
                    In game, type <code className="font-mono text-text">/simc</code> and paste the export
                  </>
                )
              }
            >
              <div className="flex flex-col gap-4">
                {recentChips}
                <textarea
                  value={text}
                  onChange={(event) => changeText(event.target.value)}
                  placeholder='warrior="Name" ...'
                  spellCheck={false}
                  aria-label="SimC input"
                  className={`${fieldClass} ${advanced ? 'h-[36rem]' : 'h-80'} resize-y py-2 font-mono text-xs leading-relaxed`}
                />
                <ArmoryImport onImport={changeText} />
              </div>
            </Panel>
          )}

          {parsed.isError && <ErrorText>{parsed.error.message}</ErrorText>}
          {parsed.data ? (
            <div className={folded ? '2xl:col-span-2' : undefined}>
              <CharacterPanel
                wide={folded}
                character={parsed.data.character}
                // Advanced input keeps lines the parser skips, so its warnings do not apply.
                warnings={advanced ? [] : parsed.data.warnings}
              />
            </div>
          ) : (
            !parsed.isError && (
              <div className="flex h-full min-h-40 items-center justify-center rounded-xl border border-dashed border-border-strong p-6 text-center text-faint">
                Your character and gear show here once you paste or import them.
              </div>
            )
          )}

          {parsed.data && simType === 'droptimizer' && (
            <div className="2xl:col-span-2">
              <DropPicker value={drops} onChange={setDrops} />
            </div>
          )}
          {parsed.data && simType === 'topgear' && (
            <div className="2xl:col-span-2">
              <ItemPicker
                items={parsed.data.character.items}
                selected={selected}
                onToggle={toggleItem}
                combos={combos}
                singles={singles}
                setup={topGear}
                onSetupChange={setTopGear}
                catalog={catalog.data}
                characterClass={parsed.data.character.className}
              />
            </div>
          )}
          {parsed.data && simType === 'topgear' && catalog.data && (
            <div className="2xl:col-span-2">
              <TopGearOptions catalog={catalog.data} character={parsed.data.character} setup={topGear} onChange={setTopGear} />
            </div>
          )}
        </div>

        <aside className="motion-safe:transition-[top] xl:sticky xl:top-[calc(var(--header-height)+1rem)]">
          <Panel title="Settings">
            <div className="flex flex-col gap-4">
              <Field label="Fight style">
                <select
                  value={options.fightStyle}
                  onChange={(event) => setOption({ fightStyle: event.target.value as FightStyle })}
                  className={fieldClass}
                >
                  {fightStyles.map((style) => (
                    <option key={style}>{style}</option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                {/* Shown in minutes; the sim takes seconds. */}
                <Field label="Length (min)">
                  <input
                    type="number"
                    min={0.5}
                    max={15}
                    step={0.5}
                    value={options.maxTime / 60}
                    onChange={(event) => setOption({ maxTime: Math.round(Number(event.target.value) * 60) })}
                    className={`${fieldClass} tabular-nums`}
                  />
                </Field>
                <Field label="Targets">
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={options.targets}
                    onChange={(event) => setOption({ targets: Number(event.target.value) })}
                    className={`${fieldClass} tabular-nums`}
                  />
                </Field>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-muted">Precision</span>
                <Segmented
                  label="Precision"
                  options={precisions.map(({ label, value }) => ({ value: String(value), label }))}
                  value={String(options.targetError)}
                  onChange={(value) => setOption({ targetError: Number(value) })}
                />
              </div>
              <Button disabled={!canRun} onClick={() => run.mutate()} className="hidden h-11 w-full text-base xl:block">
                {runLabel}
              </Button>
              <p className="hidden text-xs text-faint xl:block">
                {parsed.data ? (
                  <>
                    or press <kbd className="rounded border border-border-strong px-1 font-sans">Ctrl</kbd> +{' '}
                    <kbd className="rounded border border-border-strong px-1 font-sans">Enter</kbd>
                  </>
                ) : (
                  'Paste or import a character first.'
                )}
              </p>
              {run.isError && <ErrorText>{run.error.message}</ErrorText>}
            </div>
          </Panel>
        </aside>
      </div>

      {/* Below xl the settings card is not beside the page, so the run button rides along at the bottom. */}
      <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-4 border-t border-border bg-bg/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 xl:hidden">
        <p className={`min-w-0 truncate ${run.isError ? 'text-danger' : 'text-muted'}`}>
          {run.isError ? run.error.message : runSummary}
        </p>
        <Button disabled={!canRun} onClick={() => run.mutate()} className="shrink-0">
          {runLabel}
        </Button>
      </div>
    </div>
  )
}
