import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { ParseResult, SimOptions } from 'shared'
import { defaultSimOptions, fightStyles, type FightStyle } from 'shared/options'
import { createJob, parseSimc } from '../api.ts'
import { titleCase } from '../format.ts'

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

export const Home = () => {
  const [text, setText] = useState('')
  const [options, setOptions] = useState<SimOptions>(defaultSimOptions)
  const navigate = useNavigate()
  const setOption = (patch: Partial<SimOptions>) => setOptions((current) => ({ ...current, ...patch }))

  const parsed = useQuery({
    queryKey: ['parse', text],
    queryFn: () => parseSimc(text),
    enabled: text.trim().length > 0,
    retry: false,
    staleTime: Infinity,
  })

  const run = useMutation({
    mutationFn: () => createJob({ type: 'quick', text, options }),
    onSuccess: ({ id }) => navigate({ to: '/jobs/$jobId', params: { jobId: id } }),
  })

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h1 className="text-lg font-semibold">Quick Sim</h1>
        <p className="text-muted">
          In game, type <code className="text-accent">/simc</code> and paste the export below.
        </p>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder='warrior="Name" ...'
          spellCheck={false}
          className={`${fieldClass} h-48 font-mono text-xs`}
        />
      </section>

      {parsed.isError && <p className="text-red-400">{parsed.error.message}</p>}
      {parsed.data && <CharacterCard {...parsed.data} />}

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
          disabled={!parsed.data || run.isPending}
          onClick={() => run.mutate()}
          className="rounded-md bg-accent px-5 py-2 font-semibold text-bg shadow-[0_0_16px_var(--glow)] disabled:opacity-40"
        >
          {run.isPending ? 'Starting…' : 'Run Quick Sim'}
        </button>
        {run.isError && <p className="text-red-400">{run.error.message}</p>}
      </div>
    </div>
  )
}
