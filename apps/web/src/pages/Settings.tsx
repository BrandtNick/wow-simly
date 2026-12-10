import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ItemLevels } from 'shared'
import { difficultyLabels, dungeonDifficulties, raidDifficulties, type Difficulty } from 'shared/options'
import { getSettings, saveSettings } from '../api.ts'

const fieldClass = 'w-full rounded-md border border-border bg-bg px-3 py-2 focus:border-accent focus:outline-none'

const groups: { title: string; difficulties: readonly Difficulty[] }[] = [
  { title: 'Raid', difficulties: raidDifficulties },
  { title: 'Mythic+ dungeons', difficulties: dungeonDifficulties },
]

const ItemLevelForm = ({ initial, saved }: { initial: ItemLevels; saved: boolean }) => {
  const [itemLevels, setItemLevels] = useState(initial)
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: () => saveSettings(itemLevels),
    onSuccess: (settings) => queryClient.setQueryData(['settings'], settings),
  })

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate()
      }}
    >
      {!saved && (
        <p className="rounded-md border border-amber-400/40 p-3 text-amber-400">
          These are starting values. Check them against the current season and save.
        </p>
      )}
      {groups.map(({ title, difficulties }) => (
        <fieldset key={title} className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <legend className="mb-2 font-semibold text-muted">{title}</legend>
          {difficulties.map((difficulty) => (
            <label key={difficulty} className="flex flex-col gap-1 text-muted">
              {difficultyLabels[difficulty]}
              <input
                type="number"
                min={1}
                max={1000}
                required
                value={itemLevels[difficulty]}
                onChange={(event) => setItemLevels({ ...itemLevels, [difficulty]: Number(event.target.value) })}
                className={fieldClass}
              />
            </label>
          ))}
        </fieldset>
      ))}
      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={save.isPending}
          className="rounded-md bg-accent px-5 py-2 font-semibold text-bg shadow-[0_0_16px_var(--glow)] disabled:opacity-40"
        >
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
        {save.isSuccess && <p className="text-muted">Saved</p>}
        {save.isError && <p className="text-red-400">{save.error.message}</p>}
      </div>
    </form>
  )
}

export const Settings = () => {
  const { data, error } = useQuery({ queryKey: ['settings'], queryFn: getSettings })
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-base font-semibold">Droptimizer item levels</h1>
        <p className="text-muted">The item level a drop has on each difficulty. They change every season.</p>
      </div>
      {error && <p className="text-red-400">{error.message}</p>}
      {data && <ItemLevelForm initial={data.itemLevels} saved={data.saved} />}
    </div>
  )
}
