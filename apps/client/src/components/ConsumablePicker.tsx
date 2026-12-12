import type { Consumable, SimOptions } from 'shared'
import { consumableKinds, consumableLabels, type ConsumableKind } from 'shared/options'
import { plural } from '../format.ts'
import { Field, fieldClass } from '../ui.tsx'
import { ItemLink, SpellLink } from './ItemLink.tsx'

type Chosen = NonNullable<SimOptions['consumables']>
type Props = { offered: Record<ConsumableKind, Consumable[]>; chosen?: Chosen; onChange: (chosen: Chosen) => void }

// The chosen item's icon, with its Wowhead tooltip. Oils are spells, the rest items.
const Icon = ({ consumable }: { consumable: Consumable }) =>
  consumable.itemId ? (
    <ItemLink item={`,id=${consumable.itemId}`} name="" icon="medium" />
  ) : (
    <SpellLink spellId={consumable.spellId} name="" icon="medium" />
  )

// Flask, potion, food, augment rune and weapon oil. "SimC default" leaves the pick to simc,
// which uses the spec's usual consumables.
export const ConsumablePicker = ({ offered, chosen = {}, onChange }: Props) => {
  const count = Object.keys(chosen).length
  const choose = (kind: ConsumableKind, token: string) =>
    onChange(Object.fromEntries(Object.entries({ ...chosen, [kind]: token }).filter(([, value]) => value)))
  return (
    <details open={count > 0} className="border-t border-border pt-4">
      <summary className="flex items-center justify-between text-muted">
        <span>Consumables</span>
        <span className="text-sm text-faint">{count > 0 ? `${count} ${plural(count, 'choice')}` : 'SimC defaults'}</span>
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        {consumableKinds
          .filter((kind) => offered[kind].length > 0)
          .map((kind) => {
            const current = offered[kind].find((consumable) => consumable.token === chosen[kind])
            return (
              <Field key={kind} label={consumableLabels[kind]}>
                <span className="flex items-center gap-2">
                  <select value={chosen[kind] ?? ''} onChange={(event) => choose(kind, event.target.value)} className={`${fieldClass} flex-1`}>
                    <option value="">SimC default</option>
                    {offered[kind].map((consumable) => (
                      <option key={consumable.token} value={consumable.token}>
                        {consumable.note ? `${consumable.name} · ${consumable.note}` : consumable.name}
                      </option>
                    ))}
                  </select>
                  {current && <Icon consumable={current} />}
                </span>
              </Field>
            )
          })}
      </div>
    </details>
  )
}
