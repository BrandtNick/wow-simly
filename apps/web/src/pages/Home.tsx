import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { ParseResult, SimOptions } from 'shared'
import { countCombos, maxCombos } from 'shared/gear'
import { defaultSimOptions, fightStyles, jobTypeLabels, type FightStyle, type JobType } from 'shared/options'
import { createJob, getSession, parseSimc } from '../api.ts'
import { classColor, classLabels } from '../classes.ts'
import { ArmoryImport } from '../components/ArmoryImport.tsx'
import { DropPicker, type DropChoice } from '../components/DropPicker.tsx'
import { ItemPicker } from '../components/ItemPicker.tsx'
import { titleCase } from '../format.ts'
import { addToHistory } from '../history.ts'
import { Button, ErrorText, Field, Panel, Segmented, fieldClass } from '../ui.tsx'

const precisions = [
  { label: 'Fast', value: 0.5 },
  { label: 'Normal', value: 0.2 },
  { label: 'High', value: 0.1 },
]

const CharacterSummary = ({ character, warnings }: ParseResult) => (
  <div className="flex flex-col gap-1">
    <p className="text-base font-semibold" style={{ color: classColor(character.className) }}>
      {character.name}
    </p>
    <p className="text-muted">
      {character.level} {titleCase(character.race)} {titleCase(character.spec)}{' '}
      {classLabels[character.className] ?? titleCase(character.className)}
    </p>
    <p className="text-faint">{Object.keys(character.gear).length} items equipped</p>
    {warnings.length > 0 && (
      <ul className="mt-2 flex flex-col gap-1 border-l-2 border-warning pl-3 text-xs text-warning">
        {warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    )}
  </div>
)

const simTypes: { type: JobType; hint: string }[] = [
  { type: 'quick', hint: 'Your DPS with the gear you wear.' },
  { type: 'statweights', hint: 'How much DPS each stat point is worth. About 6× slower than a Quick Sim.' },
  { type: 'topgear', hint: 'The best mix of your equipped, bag and vault items.' },
  { type: 'droptimizer', hint: 'Which drops from a raid or dungeon are upgrades for you.' },
  {
    type: 'advanced',
    hint: 'Your own simc input: add an action list or options. Lines you add override the settings. Options that read or write files, use the network or set threads are refused.',
  },
]

export const Home = () => {
  const [simType, setSimType] = useState<JobType>('quick')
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
    mutationFn: () => createJob({ type: simType, text, options, items: [...selected], drops: drops ?? undefined }),
    onSuccess: ({ id }) => {
      const character = parsed.data?.character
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

  const combos = parsed.data ? countCombos(parsed.data.character.items, selected) : 0
  // The server offers Advanced mode only behind an access token.
  const session = useQuery({ queryKey: ['session'], queryFn: getSession })
  const tabs = simTypes.filter(({ type }) => type !== 'advanced' || session.data?.required)
  const hint = simTypes.find(({ type }) => type === simType)?.hint
  const advanced = simType === 'advanced'
  const ready: Record<JobType, boolean> = {
    quick: true,
    statweights: true,
    topgear: combos > 1 && combos <= maxCombos,
    droptimizer: drops !== null,
    advanced: true,
  }
  const canRun = parsed.data && !run.isPending && ready[simType]

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold tracking-tight">New sim</h1>
        <Segmented
          label="Sim type"
          options={tabs.map(({ type }) => ({ value: type, label: jobTypeLabels[type] }))}
          value={simType}
          onChange={setSimType}
        />
        <p className="max-w-3xl text-muted">{hint}</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-6">
          <Panel
            title="Character"
            aside={
              <>
                In game, type <code className="font-mono text-text">/simc</code> and paste the export
              </>
            }
          >
            <div className="flex flex-col gap-4">
              <textarea
                value={text}
                onChange={(event) => changeText(event.target.value)}
                placeholder='warrior="Name" ...'
                spellCheck={false}
                aria-label="SimC input"
                className={`${fieldClass} ${advanced ? 'h-[32rem]' : 'h-64'} resize-y py-2 font-mono text-xs leading-relaxed`}
              />
              <ArmoryImport onImport={changeText} />
            </div>
          </Panel>

          {parsed.data && simType === 'droptimizer' && <DropPicker value={drops} onChange={setDrops} />}
          {parsed.data && simType === 'topgear' && (
            <ItemPicker items={parsed.data.character.items} selected={selected} onToggle={toggleItem} />
          )}
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-20">
          <Panel title="Settings">
            <div className="flex flex-col gap-4">
              {parsed.isError && <ErrorText>{parsed.error.message}</ErrorText>}
              {parsed.data ? (
                <CharacterSummary
                  character={parsed.data.character}
                  // Advanced input keeps lines the parser skips, so its warnings do not apply.
                  warnings={advanced ? [] : parsed.data.warnings}
                />
              ) : (
                !parsed.isError && <p className="text-faint">Paste or import a character to start.</p>
              )}
              <div className="flex flex-col gap-4 border-t border-border pt-4">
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
                  <Field label="Length (s)">
                    <input
                      type="number"
                      min={30}
                      max={900}
                      value={options.maxTime}
                      onChange={(event) => setOption({ maxTime: Number(event.target.value) })}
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
              </div>
              <Button disabled={!canRun} onClick={() => run.mutate()} className="w-full">
                {run.isPending ? 'Starting…' : `Run ${jobTypeLabels[simType]}`}
              </Button>
              {run.isError && <ErrorText>{run.error.message}</ErrorText>}
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  )
}
