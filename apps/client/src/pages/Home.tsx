import { useEffect, useState } from 'react'
import { Eraser, RotateCcw } from 'lucide-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import type { Character, SimOptions } from 'shared'
import { countSingleChecks, countTopGear, defaultTopGearSetup, expandItems, maxCombos, maxSingleChecks, type TopGearSetup } from 'shared/gear'
import { defaultSimOptions, jobTypeLabels, jobTypes, type JobType } from 'shared/options'
import { createJob, getCatalog, getSession, parseSimc } from '../api.ts'
import { characterLine, classColor } from '../classes.ts'
import { DropPicker, type DropChoice } from '../components/DropPicker.tsx'
import { GearList, equippedLevels } from '../components/GearList.tsx'
import { ItemPicker } from '../components/ItemPicker.tsx'
import { SimSettings } from '../components/SimSettings.tsx'
import { SimTypeCards, simTypes } from '../components/SimTypeCards.tsx'
import { SimcInput } from '../components/SimcInput.tsx'
import { TopGearOptions } from '../components/TopGearOptions.tsx'
import { formatNumber, plural } from '../format.ts'
import { addToHistory } from '../history.ts'
import { toggled } from '../list.ts'
import { addRecent, readRecent } from '../recent.ts'
import { Button, ErrorText, Panel } from '../ui.tsx'
import { usePersistentState } from '../usePersistentState.ts'

const CharacterPanel = ({ character, warnings, wide }: { character: Character; warnings: string[]; wide: boolean }) => {
  const levels = equippedLevels(character.items)
  return (
    <Panel
      title={
        <span className="text-base" style={{ color: classColor(character.className) }}>
          {character.name}
        </span>
      }
      aside={characterLine(character)}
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

// One line on what Run would do, for the run bar.
const summarize = ({ character, simType, combos, singles, hasDrops }: Summary) => {
  if (!character) return 'Paste or import a character first.'
  if (simType === 'topgear') return `${formatNumber(combos)} ${plural(combos, 'combination')}${singles > 0 ? ' · Smart' : ''}`
  if (simType === 'droptimizer' && !hasDrops) return 'Pick a raid or dungeon.'
  return character.name
}
type Summary = { character?: Character; simType: JobType; combos: number; singles: number; hasDrops: boolean }

// Below xl the settings card is not beside the page, so the run button rides along at the bottom.
const RunBar = ({ summary, error, label, disabled, onRun }: RunBarProps) => (
  <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-4 border-t border-border bg-bg/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 xl:hidden">
    <p className={`min-w-0 truncate ${error ? 'text-danger' : 'text-muted'}`}>{error ?? summary}</p>
    <Button disabled={disabled} onClick={onRun} className="shrink-0">
      {label}
    </Button>
  </div>
)
type RunBarProps = { summary: string; error?: string; label: string; disabled: boolean; onRun: () => void }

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
  const toggleItem = (key: string) => setPicked((current) => toggled(current, key))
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
  const runSummary = summarize({ character, simType, combos, singles, hasDrops: drops !== null })
  // Once a character is in, the input folds to one line. Advanced edits the input, so it stays open.
  const folded = Boolean(parsed.data) && !advanced && !editing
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
          <div className={folded ? '2xl:col-span-2' : undefined}>
            <SimcInput
              text={text}
              onChange={changeText}
              recent={recent}
              folded={folded}
              canFold={Boolean(parsed.data) && !advanced}
              tall={advanced}
              onEditingChange={setEditing}
            />
          </div>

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
            <>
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
              {catalog.data && (
                <div className="2xl:col-span-2">
                  <TopGearOptions catalog={catalog.data} character={parsed.data.character} setup={topGear} onChange={setTopGear} />
                </div>
              )}
            </>
          )}
        </div>

        <aside className="motion-safe:transition-[top] xl:sticky xl:top-[calc(var(--header-height)+1rem)]">
          <Panel title="Settings">
            <div className="flex flex-col gap-4">
              <SimSettings options={options} onChange={setOption} consumables={advanced ? undefined : catalog.data?.consumables} />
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

      <RunBar summary={runSummary} error={run.error?.message} label={runLabel} disabled={!canRun} onRun={() => run.mutate()} />
    </div>
  )
}
