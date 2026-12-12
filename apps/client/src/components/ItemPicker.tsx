import type { Catalog, GearItem } from 'shared'
import { canAddSocket, gearGroups, groupItems, maxSingleChecks, tierPiece, upgradeTrack, type TopGearSetup } from 'shared/gear'
import { formatNumber } from '../format.ts'
import { Panel, ToggleChip } from '../ui.tsx'
import { itemId } from '../wowhead.ts'
import { ItemLink } from './ItemLink.tsx'

type Props = {
  items: GearItem[] // the character's own items, without copies
  selected: ReadonlySet<string>
  onToggle: (key: string) => void
  combos: number // every combination Top Gear would run, copies and variants included
  singles: number // single checks Smart Top Gear runs first; 0 when the full run fits
  setup: TopGearSetup
  onSetupChange: (setup: TopGearSetup) => void
  catalog?: Catalog
  characterClass: string // the WoW class, for its tier pieces
}

type ChipProps = { item: GearItem; active: boolean; pieces: number[]; onToggle?: () => void }

// The item name shows Wowhead's tooltip on hover and toggles on click.
const ItemChip = ({ item, active, pieces, onToggle }: ChipProps) => (
  <ToggleChip checked={active} onToggle={onToggle}>
    <span className={`text-xs tabular-nums ${active ? 'text-accent' : 'text-faint'}`}>{item.itemLevel || ''}</span>
    <ItemLink
      item={item.item}
      name={item.name}
      pieces={pieces}
      tabIndex={-1}
      onClick={(event) => {
        event.preventDefault()
        onToggle?.()
      }}
    />
    {item.source !== 'bag' && <span className="text-xs text-faint">{item.source}</span>}
  </ToggleChip>
)

const toggled = (list: string[] = [], key: string) => (list.includes(key) ? list.filter((entry) => entry !== key) : [...list, key])

const controlClass = 'h-7 rounded-md border border-border-strong bg-bg px-2 text-sm text-muted transition-colors hover:text-text'
const toggleClass = (on: boolean) => `${controlClass} ${on ? 'border-accent text-accent' : ''}`

// Raidbots-style extras for one item: try it upgraded, with a socket, or as a tier piece.
type ExtrasProps = {
  item: GearItem
  setup: TopGearSetup
  onSetupChange: (setup: TopGearSetup) => void
  catalog: Catalog
  characterClass: string
}

const ItemExtras = ({ item, setup, onSetupChange, catalog, characterClass }: ExtrasProps) => {
  const track = upgradeTrack(item, catalog)
  const higher = track ? track.ranks.map((_, index) => index + 1).filter((rank) => rank > track.rank) : []
  const socket = canAddSocket(item, catalog)
  const tier = tierPiece(item, characterClass, catalog)
  if (higher.length === 0 && !socket && !tier) return null
  const upgrade = setup.upgrades?.[item.key]
  return (
    <span className="flex items-center gap-1">
      {track && higher.length > 0 && (
        <select
          aria-label={`Upgrade ${item.name}`}
          value={upgrade ?? ''}
          onChange={(event) => {
            const { [item.key]: _, ...rest } = setup.upgrades ?? {}
            onSetupChange({ ...setup, upgrades: event.target.value ? { ...rest, [item.key]: Number(event.target.value) } : rest })
          }}
          className={toggleClass(upgrade !== undefined)}
        >
          <option value="">Upgrade</option>
          {higher.map((rank) => (
            <option key={rank} value={rank}>
              {track.name} {rank}/{track.ranks.length}
            </option>
          ))}
        </select>
      )}
      {socket && (
        <button
          type="button"
          aria-pressed={setup.addSockets?.includes(item.key) ?? false}
          onClick={() => onSetupChange({ ...setup, addSockets: toggled(setup.addSockets, item.key) })}
          className={toggleClass(setup.addSockets?.includes(item.key) ?? false)}
        >
          + Socket
        </button>
      )}
      {tier && (
        <button
          type="button"
          title={`Try as ${tier.name}`}
          aria-pressed={setup.catalyst?.includes(item.key) ?? false}
          onClick={() => onSetupChange({ ...setup, catalyst: toggled(setup.catalyst, item.key) })}
          className={toggleClass(setup.catalyst?.includes(item.key) ?? false)}
        >
          Tier
        </button>
      )}
    </span>
  )
}

export const ItemPicker = ({ items, selected, onToggle, combos, singles, setup, onSetupChange, catalog, characterClass }: Props) => {
  // Every group shows: equipped items can be upgraded, socketed or turned into tier too.
  const groups = gearGroups.map((group) => ({ group, items: groupItems(items, group) })).filter(({ items }) => items.length > 0)
  const pieces = items.filter((item) => item.source === 'equipped').map((item) => itemId(item.item))

  return (
    <Panel
      title="Items to try"
      aside={
        <span className={singles > maxSingleChecks ? 'text-danger' : undefined}>
          {formatNumber(combos)} {combos === 1 ? 'combination' : 'combinations'}
          {singles > 0 && ` · Smart: ${formatNumber(singles)} of max ${formatNumber(maxSingleChecks)} single checks`}
        </span>
      }
    >
      <div className="flex flex-col gap-3">
        {groups.map(({ group, items }) => (
          <div key={group.id} className="grid gap-2 border-b border-border pb-3 sm:grid-cols-[7rem_1fr]">
            <p className="pt-1.5 text-muted">{group.label}</p>
            <div className="flex flex-wrap gap-x-3 gap-y-2">
              {items.map((item) => (
                <span key={item.key} className="flex flex-wrap items-center gap-1.5">
                  {item.source === 'equipped' ? (
                    <ItemChip item={item} pieces={pieces} active />
                  ) : (
                    <ItemChip item={item} pieces={pieces} active={selected.has(item.key)} onToggle={() => onToggle(item.key)} />
                  )}
                  {catalog && (
                    <ItemExtras item={item} setup={setup} onSetupChange={onSetupChange} catalog={catalog} characterClass={characterClass} />
                  )}
                </span>
              ))}
            </div>
          </div>
        ))}
        <p className="text-xs text-faint">
          Equipped items are always included. A two-hander is tried without an off hand. Upgrade, + Socket and Tier try a
          copy of the item next to it.
        </p>
      </div>
    </Panel>
  )
}
