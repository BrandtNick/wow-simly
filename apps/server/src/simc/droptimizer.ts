import type { ArmorType, Character, DropCandidate, DropItem, Droptimizer, DroptimizerRequest, Instance } from 'shared'
import { itemOption } from 'shared/gear'
import { readProfilesets } from './profilesets.ts'
import { primaryStat } from './statweights.ts'

const armorByClass: Record<string, ArmorType> = {
  warrior: 'plate', paladin: 'plate', deathknight: 'plate',
  hunter: 'mail', shaman: 'mail', evoker: 'mail',
  rogue: 'leather', druid: 'leather', monk: 'leather', demonhunter: 'leather',
  mage: 'cloth', priest: 'cloth', warlock: 'cloth',
}

// Blizzard inventory types. Back (CLOAK) is cloth for everyone, so it is not here.
const armorTypes = new Set(['HEAD', 'SHOULDER', 'CHEST', 'ROBE', 'WRIST', 'HAND', 'WAIST', 'LEGS', 'FEET'])
const twoHandTypes = new Set(['TWOHWEAPON', 'RANGED', 'RANGEDRIGHT'])

const slotsByType: Record<string, string[]> = {
  HEAD: ['head'], NECK: ['neck'], SHOULDER: ['shoulder'], CLOAK: ['back'], CHEST: ['chest'], ROBE: ['chest'],
  WRIST: ['wrist'], HAND: ['hands'], WAIST: ['waist'], LEGS: ['legs'], FEET: ['feet'],
  FINGER: ['finger1', 'finger2'], TRINKET: ['trinket1', 'trinket2'],
  WEAPON: ['main_hand'], WEAPONMAINHAND: ['main_hand'], TWOHWEAPON: ['main_hand'], RANGED: ['main_hand'], RANGEDRIGHT: ['main_hand'],
  WEAPONOFFHAND: ['off_hand'], HOLDABLE: ['off_hand'], SHIELD: ['off_hand'],
}

// Specs that hold a one-hand weapon in each hand.
const dualWield = new Set([
  'demonhunter:havoc', 'demonhunter:vengeance', 'rogue:assassination', 'rogue:outlaw', 'rogue:subtlety',
  'warrior:fury', 'shaman:enhancement', 'deathknight:frost', 'monk:windwalker', 'monk:brewmaster',
])

// Unique-equipped: the same ring or trinket cannot be worn twice.
const pairedSlot: Record<string, string> = { finger1: 'finger2', finger2: 'finger1', trinket1: 'trinket2', trinket2: 'trinket1' }

const equippedId = (character: Character, slot: string) => itemOption(character.gear[slot] ?? '', 'id')

export const fits = (character: Character, item: DropItem) =>
  (!armorTypes.has(item.inventoryType) || item.armor === armorByClass[character.className]) &&
  (item.primary.length === 0 || item.primary.includes(primaryStat(character)))

const slotsFor = (character: Character, { inventoryType, id }: DropItem): string[] => {
  const dualWields = dualWield.has(`${character.className}:${character.spec}`)
  const slots = inventoryType === 'WEAPON' && dualWields ? ['main_hand', 'off_hand'] : (slotsByType[inventoryType] ?? [])
  // Off-hand drops only for characters who wear one (not with a two-hander).
  return slots.filter(
    (slot) =>
      (slot !== 'off_hand' || Boolean(character.gear.off_hand)) &&
      equippedId(character, pairedSlot[slot] ?? '') !== String(id),
  )
}

// Every drop in the instance that fits the character, once per slot it can go in.
export const dropCandidates = (character: Character, instance: Instance): DropCandidate[] =>
  instance.encounters.flatMap((encounter) =>
    encounter.items
      .filter((item) => fits(character, item))
      .flatMap((item) =>
        slotsFor(character, item).map((slot) => ({
          itemId: item.id,
          name: item.name,
          encounter: encounter.name,
          slot,
          twoHand: twoHandTypes.has(item.inventoryType),
        })),
      ),
  )

// ilevel= scales the item to the difficulty's item level (see Settings).
export const dropProfilesetLines = ({ candidates, itemLevel }: DroptimizerRequest): string[] =>
  candidates.flatMap(({ itemId, slot, twoHand }, i) => [
    `profileset."d${i}"+=${slot}=,id=${itemId},ilevel=${itemLevel}`,
    ...(twoHand ? [`profileset."d${i}"+=off_hand=`] : []),
  ])

export const parseDroptimizer = (
  json: unknown,
  { candidates, ...request }: DroptimizerRequest,
): Omit<Droptimizer, 'skipped'> => {
  const drops = readProfilesets(json)
    .sets.flatMap(({ name, ...dps }) => {
      const candidate = name.startsWith('d') ? candidates[Number(name.slice(1))] : undefined
      if (!candidate) return []
      const { twoHand: _, ...drop } = candidate
      return [{ ...drop, ...dps }]
    })
    .sort((a, b) => b.dps - a.dps)
  return { ...request, drops }
}
