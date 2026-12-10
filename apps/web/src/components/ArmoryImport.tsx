import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import type { ImportBody } from 'shared'
import { regions, type Region } from 'shared/options'
import { importCharacter } from '../api.ts'

const fieldClass = 'rounded-md border border-border bg-bg px-3 py-2 focus:border-accent focus:outline-none'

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
    },
  })

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        run.mutate()
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted">Or import from the armory:</span>
        <select
          aria-label="Region"
          value={form.region}
          onChange={(event) => setForm({ ...form, region: event.target.value as Region })}
          className={fieldClass}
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
          className={`${fieldClass} w-40`}
        />
        <input
          aria-label="Character"
          placeholder="Character"
          required
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
          className={`${fieldClass} w-40`}
        />
        <button
          type="submit"
          disabled={run.isPending}
          className="rounded-md border border-accent px-4 py-2 text-accent hover:bg-accent hover:text-bg disabled:opacity-40"
        >
          {run.isPending ? 'Importing…' : 'Import'}
        </button>
      </div>
      {run.isError && <p className="text-red-400">{run.error.message}</p>}
      {run.isSuccess && (
        <p className="text-xs text-muted">Imported. The armory has no bag or vault items, so Top Gear needs the /simc paste.</p>
      )}
    </form>
  )
}
