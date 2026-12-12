import type { Catalog, CatalogEnchant, CatalogGem, Character } from 'shared'
import { buildVariants, type TopGearSetup } from 'shared/gear'
import { enchantSlotLabels, enchantSlots, type EnchantSlot } from 'shared/options'
import { toggled } from '../list.ts'
import { Field, Panel, ToggleChip, fieldClass } from '../ui.tsx'
import { ItemLink } from './ItemLink.tsx'

type Props = { catalog: Catalog; character: Character; setup: TopGearSetup; onChange: (setup: TopGearSetup) => void }

// Enchant slot groups the character wears something in.
const slotsWorn = (character: Character) => {
  const worn = new Set(Object.keys(character.gear))
  const groups: Record<EnchantSlot, string[]> = {
    head: ['head'],
    shoulder: ['shoulder', 'shoulders'],
    chest: ['chest'],
    legs: ['legs'],
    feet: ['feet'],
    finger: ['finger1', 'finger2'],
    weapon: ['main_hand'],
  }
  return enchantSlots.filter((slot) => groups[slot].some((name) => worn.has(name)))
}

const GemChips = ({ gems, chosen, onToggle }: { gems: CatalogGem[]; chosen: number[]; onToggle: (id: number) => void }) => (
  <div className="flex flex-wrap gap-2">
    {gems.map((gem) => (
      <ToggleChip key={gem.id} checked={chosen.includes(gem.id)} onToggle={() => onToggle(gem.id)}>
        <ItemLink
          item={`,id=${gem.id}`}
          name={gem.name.replace(/^Flawless /, '')}
          icon="tiny"
          tabIndex={-1}
          onClick={(event) => {
            event.preventDefault()
            onToggle(gem.id)
          }}
        />
      </ToggleChip>
    ))}
  </div>
)

// An enchant to try, with its scroll's Wowhead tooltip when the server found it. A click toggles
// the chip instead of opening Wowhead.
const EnchantChip = ({ enchant, checked, onToggle }: { enchant: CatalogEnchant; checked: boolean; onToggle: () => void }) => (
  <ToggleChip checked={checked} onToggle={onToggle}>
    {enchant.itemId ? (
      <ItemLink
        item={`,id=${enchant.itemId}`}
        name={enchant.name}
        icon="tiny"
        tabIndex={-1}
        onClick={(event) => {
          event.preventDefault()
          onToggle()
        }}
      />
    ) : (
      enchant.name
    )}
  </ToggleChip>
)

const Section = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-2 border-t border-border pt-4">
    <p className="font-medium">
      {title}
      {hint && <span className="ml-2 font-normal text-faint">{hint}</span>}
    </p>
    {children}
  </div>
)

export const TopGearOptions = ({ catalog, character, setup, onChange }: Props) => {
  const set = (patch: Partial<TopGearSetup>) => onChange({ ...setup, ...patch })
  const epic = catalog.gems.filter((gem) => gem.epic)
  const regular = catalog.gems.filter((gem) => !gem.epic)
  const variants = buildVariants(setup).length
  return (
    <Panel title="Top Gear options" aside={variants > 1 ? `${variants} gem and enchant setups per item combination` : undefined}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={setup.copyEnchants}
              onChange={(event) => set({ copyEnchants: event.target.checked })}
              className="size-4 accent-[var(--accent)]"
            />
            Give new items my enchants
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={setup.copyGems}
              onChange={(event) => set({ copyGems: event.target.checked })}
              className="size-4 accent-[var(--accent)]"
            />
            Fill their sockets with my gems
          </label>
          <div className="w-56">
            <Field label="Upgrade items to item level" hint="Empty: as they are">
              <input
                type="number"
                min={1}
                max={1000}
                placeholder="e.g. 311"
                value={setup.minItemLevel ?? ''}
                onChange={(event) => set({ minItemLevel: event.target.value ? Number(event.target.value) : undefined })}
                className={`${fieldClass} tabular-nums`}
              />
            </Field>
          </div>
        </div>

        {regular.length > 0 && (
          <Section title="Gems to try" hint="in every socket, next to your current gems">
            <GemChips gems={regular} chosen={setup.gems} onToggle={(id) => set({ gems: toggled(setup.gems, id) })} />
          </Section>
        )}
        {epic.length > 0 && (
          <Section title="Epic gems to try" hint="one per character: replaces your epic gem, or one gem if you have none">
            <GemChips gems={epic} chosen={setup.epicGems} onToggle={(id) => set({ epicGems: toggled(setup.epicGems, id) })} />
          </Section>
        )}

        {catalog.enchants.length > 0 && (
          <Section title="Enchants to try" hint="next to your current enchants">
            <div className="flex flex-col gap-3">
              {slotsWorn(character).map((slot) => {
                const chosen = setup.enchants[slot] ?? []
                return (
                  <div key={slot} className="grid gap-2 sm:grid-cols-[6rem_1fr]">
                    <p className="pt-1.5 text-muted">{enchantSlotLabels[slot]}</p>
                    <div className="flex flex-wrap gap-2">
                      {catalog.enchants
                        .filter((enchant) => enchant.slot === slot)
                        .map((enchant) => (
                          <EnchantChip
                            key={enchant.id}
                            enchant={enchant}
                            checked={chosen.includes(enchant.id)}
                            onToggle={() => set({ enchants: { ...setup.enchants, [slot]: toggled(chosen, enchant.id) } })}
                          />
                        ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </Section>
        )}
      </div>
    </Panel>
  )
}
