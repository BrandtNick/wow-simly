import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  difficultyLabels,
  dungeonDifficulties,
  raidDifficulties,
  type Difficulty,
} from 'shared/options'
import type { InstanceKind, InstanceSummary } from 'shared'
import { getInstances, getSettings } from '../api.ts'

export type DropChoice = { instanceId: number; difficulty: Difficulty }

type Props = { value: DropChoice | null; onChange: (choice: DropChoice) => void }

const fieldClass = 'w-full rounded-md border border-border bg-bg px-3 py-2 focus:border-accent focus:outline-none'

const difficultiesFor = (instance?: InstanceSummary): readonly Difficulty[] =>
  instance?.kind === 'dungeon' ? dungeonDifficulties : raidDifficulties

const defaultDifficulty: Record<InstanceKind, Difficulty> = { raid: 'heroic', dungeon: 'mythicPlus' }

export const DropPicker = ({ value, onChange }: Props) => {
  const instances = useQuery({ queryKey: ['instances'], queryFn: getInstances })
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings })

  if (instances.error) return <p className="text-red-400">{instances.error.message}</p>
  if (!instances.data) return <p className="text-muted">Loading raids and dungeons…</p>
  if (instances.data.length === 0) {
    return (
      <p className="text-amber-400">
        No raids or dungeons yet. The server loads them from the Blizzard API once its keys are set (see README).
      </p>
    )
  }

  const instance = instances.data.find((item) => item.id === value?.instanceId)
  const pickInstance = (id: number) => {
    const next = instances.data.find((item) => item.id === id)
    const keep = next && value && difficultiesFor(next).includes(value.difficulty)
    const difficulty = keep ? value.difficulty : defaultDifficulty[next?.kind ?? 'raid']
    onChange({ instanceId: id, difficulty })
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-muted">
          Raid or dungeon
          <select
            value={value?.instanceId ?? ''}
            onChange={(event) => pickInstance(Number(event.target.value))}
            className={fieldClass}
          >
            <option value="" disabled>
              Pick one
            </option>
            {(['raid', 'dungeon'] as const).map((kind) => (
              <optgroup key={kind} label={kind === 'raid' ? 'Raids' : 'Dungeons'}>
                {instances.data
                  .filter((item) => item.kind === kind)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-muted">
          Difficulty
          <select
            value={value?.difficulty ?? ''}
            disabled={!value}
            onChange={(event) => value && onChange({ ...value, difficulty: event.target.value as Difficulty })}
            className={fieldClass}
          >
            {difficultiesFor(instance).map((difficulty) => (
              <option key={difficulty} value={difficulty}>
                {difficultyLabels[difficulty]}
                {settings.data && ` · item level ${settings.data.itemLevels[difficulty]}`}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-muted">
        Drops are simmed at the item level for the difficulty, set in{' '}
        <Link to="/settings" className="text-accent hover:underline">
          Settings
        </Link>
        {settings.data && !settings.data.saved && <span className="text-amber-400"> (not checked yet)</span>}. Weapon
        types your class cannot use may show up.
      </p>
    </section>
  )
}
