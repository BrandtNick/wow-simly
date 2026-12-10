import { comboChanges, type Combo } from 'shared/gear'
import type { TopGearCombo } from 'shared'
import { readProfilesets, type SimDps } from './profilesets.ts'

// The profileset for combos[i] is named "c<i>". Combos with no changes are
// the equipped gear, which simc already sims as the baseline player.
export const profilesetLines = (combos: Combo[]): string[] =>
  combos.flatMap((combo, i) =>
    comboChanges(combo).map(({ slot, item }) => `profileset."c${i}"+=${slot}=${item.item}`),
  )

export const profilesetCount = (combos: Combo[]) => combos.filter((combo) => comboChanges(combo).length > 0).length

export type Ranked = SimDps & { combo: Combo }

// Baseline plus every profileset, best first.
export const rankCombos = (json: unknown, combos: Combo[]): Ranked[] => {
  const { baseline, sets } = readProfilesets(json)
  const ranked = sets.flatMap(({ name, ...dps }): Ranked[] => {
    const combo = name.startsWith('c') && combos[Number(name.slice(1))]
    return combo ? [{ combo, ...dps }] : []
  })
  return [{ combo: [], ...baseline }, ...ranked].sort((a, b) => b.dps - a.dps)
}

export const toTopGearCombo = ({ combo, dps, dpsError }: Ranked): TopGearCombo => ({
  dps,
  dpsError,
  changes: comboChanges(combo).map(({ slot, item }) => ({ slot, key: item.key })),
})
