import { classColor } from '../classes.ts'
import type { RecentCharacter } from '../recent.ts'
import { Button, Panel, fieldClass } from '../ui.tsx'
import { ArmoryImport } from './ArmoryImport.tsx'

// Exports and armory imports start with a comment naming the character (and when it was exported).
const inputSummary = (text: string) => {
  const first = text.trimStart().split('\n')[0] ?? ''
  return first.startsWith('#') ? first.replace(/^#\s*/, '') : `${text.trim().split('\n').length} lines`
}

type Props = {
  text: string
  onChange: (text: string) => void
  recent: RecentCharacter[] // characters simmed here, to switch to in one click
  folded: boolean // one line instead of the text box
  canFold: boolean // a character is in, so "Done" can fold it
  tall: boolean // Advanced: a taller box for longer input
  onEditingChange: (editing: boolean) => void
}

// The /simc export: a text box with the armory import, or one line once a character is in.
export const SimcInput = ({ text, onChange, recent, folded, canFold, tall, onEditingChange }: Props) => {
  const chips = recent.length > 0 && (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-muted">Recent</span>
      {recent.map((character) => (
        <button
          key={`${character.name}-${character.realm}`}
          type="button"
          onClick={() => onChange(character.text)}
          aria-pressed={character.text === text}
          title={character.realm ? `${character.name} · ${character.realm}` : character.name}
          className="rounded-lg border border-border-strong px-2.5 py-1 font-medium transition-colors hover:bg-raised aria-pressed:border-accent aria-pressed:bg-raised"
          style={{ color: classColor(character.className) }}
        >
          {character.name}
        </button>
      ))}
    </div>
  )
  if (folded) {
    return (
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-lg font-semibold">SimC input</h2>
            <p className="truncate text-muted">{inputSummary(text)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {chips}
            <Button variant="secondary" onClick={() => onEditingChange(true)}>
              Edit input
            </Button>
          </div>
        </div>
      </Panel>
    )
  }
  return (
    <Panel
      title="SimC input"
      aside={
        canFold ? (
          <Button variant="secondary" className="h-9" onClick={() => onEditingChange(false)}>
            Done
          </Button>
        ) : (
          <>
            In game, type <code className="font-mono text-text">/simc</code> and paste the export
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {chips}
        <textarea
          value={text}
          onChange={(event) => onChange(event.target.value)}
          placeholder='warrior="Name" ...'
          spellCheck={false}
          aria-label="SimC input"
          className={`${fieldClass} ${tall ? 'h-[36rem]' : 'h-80'} resize-y py-2 font-mono text-xs leading-relaxed`}
        />
        <ArmoryImport onImport={onChange} />
      </div>
    </Panel>
  )
}
