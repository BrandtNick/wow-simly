import type { Consumable, SimOptions } from 'shared'
import { fightStyles, type ConsumableKind, type FightStyle } from 'shared/options'
import { Field, Segmented, fieldClass } from '../ui.tsx'
import { ConsumablePicker } from './ConsumablePicker.tsx'

const precisions = [
  { label: 'Fast', value: 0.5 },
  { label: 'Normal', value: 0.2 },
  { label: 'High', value: 0.1 },
]

type Props = {
  options: SimOptions
  onChange: (patch: Partial<SimOptions>) => void
  consumables?: Record<ConsumableKind, Consumable[]> // offered by the catalog; none for Advanced
}

// Fight style, length, targets, precision and consumables.
export const SimSettings = ({ options, onChange, consumables }: Props) => (
  <>
    <Field label="Fight style">
      <select
        value={options.fightStyle}
        onChange={(event) => onChange({ fightStyle: event.target.value as FightStyle })}
        className={fieldClass}
      >
        {fightStyles.map((style) => (
          <option key={style}>{style}</option>
        ))}
      </select>
    </Field>
    <div className="grid grid-cols-2 gap-3">
      {/* Shown in minutes; the sim takes seconds. */}
      <Field label="Length (min)">
        <input
          type="number"
          min={0.5}
          max={15}
          step={0.5}
          value={options.maxTime / 60}
          onChange={(event) => onChange({ maxTime: Math.round(Number(event.target.value) * 60) })}
          className={`${fieldClass} tabular-nums`}
        />
      </Field>
      <Field label="Targets">
        <input
          type="number"
          min={1}
          max={20}
          value={options.targets}
          onChange={(event) => onChange({ targets: Number(event.target.value) })}
          className={`${fieldClass} tabular-nums`}
        />
      </Field>
    </div>
    <div className="flex flex-col gap-1.5">
      <span className="text-muted">Precision</span>
      <Segmented
        label="Precision"
        options={precisions.map(({ label, value }) => ({ value: String(value), label }))}
        value={String(options.targetError)}
        onChange={(value) => onChange({ targetError: Number(value) })}
      />
    </div>
    {consumables && (
      <ConsumablePicker offered={consumables} chosen={options.consumables} onChange={(chosen) => onChange({ consumables: chosen })} />
    )}
  </>
)
