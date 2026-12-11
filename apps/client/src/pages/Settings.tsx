import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { ItemLevels } from 'shared'
import { difficultyLabels, dungeonDifficulties, raidDifficulties, type Difficulty } from 'shared/options'
import { getSettings, saveSettings } from '../api.ts'
import { Button, ErrorText, Field, Panel, fieldClass } from '../ui.tsx'

const groups: { title: string; difficulties: readonly Difficulty[] }[] = [
  { title: 'Raid', difficulties: raidDifficulties },
  { title: 'Mythic+ dungeons', difficulties: dungeonDifficulties },
]

const ItemLevelForm = ({ initial, saved }: { initial: ItemLevels; saved: boolean }) => {
  const [itemLevels, setItemLevels] = useState(initial)
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: () => saveSettings(itemLevels),
    onSuccess: (settings) => {
      queryClient.setQueryData(['settings'], settings)
      toast.success('Item levels saved')
    },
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
        <p className="border-l-2 border-warning pl-3 text-warning">
          These are starting values. Check them against the current season and save.
        </p>
      )}
      {groups.map(({ title, difficulties }) => (
        <Panel key={title} title={title}>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {difficulties.map((difficulty) => (
              <Field key={difficulty} label={difficultyLabels[difficulty]}>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  required
                  value={itemLevels[difficulty]}
                  onChange={(event) => setItemLevels({ ...itemLevels, [difficulty]: Number(event.target.value) })}
                  className={`${fieldClass} tabular-nums`}
                />
              </Field>
            ))}
          </div>
        </Panel>
      ))}
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
        {save.isError && <ErrorText>{save.error.message}</ErrorText>}
      </div>
    </form>
  )
}

export const Settings = () => {
  const { data, error } = useQuery({ queryKey: ['settings'], queryFn: getSettings })
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">Droptimizer item levels</h1>
        <p className="text-muted">The item level a drop has on each difficulty. They change every season.</p>
      </div>
      {error && <ErrorText>{error.message}</ErrorText>}
      {data && <ItemLevelForm initial={data.itemLevels} saved={data.saved} />}
    </div>
  )
}
