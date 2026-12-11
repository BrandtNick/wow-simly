import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { ImportBody } from 'shared'
import { regions, type Region } from 'shared/options'
import { importCharacter } from '../api.ts'
import { Button, ErrorText, fieldClass } from '../ui.tsx'

// Guild members share a realm, so region and realm are remembered.
const STORAGE_KEY = 'armory'
const saved = (): Pick<ImportBody, 'region' | 'realm'> => {
  try {
    return { region: 'eu', realm: '', ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') }
  } catch {
    return { region: 'eu', realm: '' }
  }
}

export const ArmoryImport = ({ onImport }: { onImport: (text: string) => void }) => {
  const [form, setForm] = useState<ImportBody>(() => ({ ...saved(), name: '' }))
  const run = useMutation({
    mutationFn: () => importCharacter(form),
    onSuccess: ({ text }) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ region: form.region, realm: form.realm }))
      onImport(text)
      toast.success(`Imported ${form.name}`)
    },
  })

  return (
    <form
      className="flex flex-col gap-2 border-t border-border pt-4"
      onSubmit={(event) => {
        event.preventDefault()
        run.mutate()
      }}
    >
      <span className="text-muted">Or import from the armory</span>
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Region"
          value={form.region}
          onChange={(event) => setForm({ ...form, region: event.target.value as Region })}
          className={`${fieldClass} w-20`}
        >
          {regions.map((region) => (
            <option key={region} value={region}>
              {region.toUpperCase()}
            </option>
          ))}
        </select>
        <input
          aria-label="Realm"
          placeholder="Realm"
          required
          value={form.realm}
          onChange={(event) => setForm({ ...form, realm: event.target.value })}
          className={`${fieldClass} min-w-36 flex-1`}
        />
        <input
          aria-label="Character"
          placeholder="Character"
          required
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
          className={`${fieldClass} min-w-36 flex-1`}
        />
        <Button type="submit" variant="secondary" disabled={run.isPending}>
          {run.isPending ? 'Importing…' : 'Import'}
        </Button>
      </div>
      {run.isError && <ErrorText>{run.error.message}</ErrorText>}
      {run.isSuccess && (
        <p className="text-xs text-faint">Imported. The armory has no bag or vault items, so Top Gear needs the /simc paste.</p>
      )}
    </form>
  )
}
