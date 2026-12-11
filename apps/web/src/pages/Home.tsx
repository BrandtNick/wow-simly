import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { ParseResult, SimOptions } from 'shared'
import { countCombos, maxCombos } from 'shared/gear'
import { defaultSimOptions, fightStyles, jobTypeLabels, type FightStyle, type JobType } from 'shared/options'
import { createJob, getSession, parseSimc } from '../api.ts'
import { ArmoryImport } from '../components/ArmoryImport.tsx'
import { DropPicker, type DropChoice } from '../components/DropPicker.tsx'
import { ItemPicker } from '../components/ItemPicker.tsx'
import { titleCase } from '../format.ts'
import { addToHistory } from '../history.ts'

const precisions = [
  { label: 'Fast', value: 0.5 },
  { label: 'Normal', value: 0.2 },
  { label: 'High', value: 0.1 },
]

const fieldClass = 'w-full rounded-md border border-border bg-bg px-3 py-2 focus:border-accent focus:outline-none'

const CharacterCard = ({ character, warnings }: ParseResult) => (
  <div className="rounded-lg border border-border bg-surface p-4">
    <p className="text-base font-semibold text-accent">{character.name}</p>
    <p className="text-muted">
      Level {character.level} {titleCase(character.race)} {titleCase(character.spec)} {titleCase(character.className)}
      {' · '}
      {Object.keys(character.gear).length} items
    </p>
    {warnings.length > 0 && (
      <ul className="mt-3 list-inside list-disc text-amber-400">
        {warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    )}
  </div>
)

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="flex flex-col gap-1 text-muted">
    {label}
    {children}
  </label>
)

const simTypes: { type: JobType; label: string; hint: string }[] = [
  { type: 'quick', label: jobTypeLabels.quick, hint: 'Your DPS with the gear you wear.' },
  { type: 'statweights', label: jobTypeLabels.statweights, hint: 'How much DPS each stat point is worth. About 6× slower.' },
  { type: 'topgear', label: jobTypeLabels.topgear, hint: 'The best mix of your equipped, bag and vault items.' },
  { type: 'droptimizer', label: jobTypeLabels.droptimizer, hint: 'Which drops from a raid or dungeon are upgrades for you.' },
  {
    type: 'advanced',
    label: jobTypeLabels.advanced,
    hint: 'Your own simc input: add an action list or options. Lines you add override the settings below. Options that read or write files, use the network or set threads are refused.',
  },
]

export const Home = () => {
  const [simType, setSimType] = useState(simTypes[0]!)
  const [text, setText] = useState('')
  const [options, setOptions] = useState<SimOptions>(defaultSimOptions)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [drops, setDrops] = useState<DropChoice | null>(null)
  const navigate = useNavigate()
  // A new character makes the Top Gear selection meaningless.
  const changeText = (value: string) => {
    setText(value)
    setSelected(new Set())
  }
  const setOption = (patch: Partial<SimOptions>) => setOptions((current) => ({ ...current, ...patch }))
  const toggleItem = (key: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (!next.delete(key)) next.add(key)
      return next
    })

  const parsed = useQuery({
    queryKey: ['parse', text],
    queryFn: () => parseSimc(text),
    enabled: text.trim().length > 0,
    retry: false,
    staleTime: Infinity,
  })

  const run = useMutation({
    mutationFn: () => createJob({ type: simType.type, text, options, items: [...selected], drops: drops ?? undefined }),
    onSuccess: ({ id }) => {
      const name = parsed.data?.character.name ?? 'Unknown'
      addToHistory({ id, type: simType.type, name, createdAt: new Date().toISOString() })
      return navigate({ to: '/jobs/$jobId', params: { jobId: id } })
    },
  })

  const combos = parsed.data ? countCombos(parsed.data.character.items, selected) : 0
  // The server offers Advanced mode only behind an access token.
  const session = useQuery({ queryKey: ['session'], queryFn: getSession })
  const tabs = simTypes.filter(({ type }) => type !== 'advanced' || session.data?.required)
  const advanced = simType.type === 'advanced'
  const ready: Record<JobType, boolean> = {
    quick: true,
    statweights: true,
    topgear: combos > 1 && combos <= maxCombos,
    droptimizer: drops !== null,
    advanced: true,
  }
  const canRun = parsed.data && !run.isPending && ready[simType.type]

  return (
    <div className="flex flex-col gap-6">
      <nav className="flex gap-2">
        {tabs.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => setSimType(item)}
            className={`rounded-full border px-4 py-1.5 ${
              item === simType ? 'border-accent text-accent' : 'border-border text-muted hover:text-text'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <section className="flex flex-col gap-2">
        <p className="text-muted">
          {simType.hint} In game, type <code className="text-accent">/simc</code> and paste the export below.
        </p>
        <textarea
          value={text}
          onChange={(event) => changeText(event.target.value)}
          placeholder='warrior="Name" ...'
          spellCheck={false}
          className={`${fieldClass} ${advanced ? 'h-96' : 'h-48'} font-mono text-xs`}
        />
        <ArmoryImport onImport={changeText} />
      </section>

      {parsed.isError && <p className="text-red-400">{parsed.error.message}</p>}
      {/* Advanced input keeps lines the parser skips, so its warnings do not apply. */}
      {parsed.data && <CharacterCard character={parsed.data.character} warnings={advanced ? [] : parsed.data.warnings} />}
      {parsed.data && simType.type === 'droptimizer' && <DropPicker value={drops} onChange={setDrops} />}
      {parsed.data && simType.type === 'topgear' && (
        <ItemPicker items={parsed.data.character.items} selected={selected} onToggle={toggleItem} />
      )}

      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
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
        <Field label="Fight length (s)">
          <input
            type="number"
            min={30}
            max={900}
            value={options.maxTime}
            onChange={(event) => setOption({ maxTime: Number(event.target.value) })}
            className={fieldClass}
          />
        </Field>
        <Field label="Targets">
          <input
            type="number"
            min={1}
            max={20}
            value={options.targets}
            onChange={(event) => setOption({ targets: Number(event.target.value) })}
            className={fieldClass}
          />
        </Field>
        <Field label="Precision">
          <select
            value={options.targetError}
            onChange={(event) => setOption({ targetError: Number(event.target.value) })}
            className={fieldClass}
          >
            {precisions.map(({ label, value }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </section>

      <div className="flex items-center gap-4">
        <button
          type="button"
          disabled={!canRun}
          onClick={() => run.mutate()}
          className="rounded-md bg-accent px-5 py-2 font-semibold text-bg shadow-[0_0_16px_var(--glow)] disabled:opacity-40"
        >
          {run.isPending ? 'Starting…' : `Run ${simType.label}`}
        </button>
        {run.isError && <p className="whitespace-pre-line text-red-400">{run.error.message}</p>}
      </div>
    </div>
  )
}
