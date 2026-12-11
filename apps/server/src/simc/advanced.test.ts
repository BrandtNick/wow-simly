import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkAdvanced } from './advanced.ts'

const fixture = readFileSync(new URL('./fixtures/arms.addon.txt', import.meta.url), 'utf8')

describe('checkAdvanced', () => {
  it('accepts a profile with a custom action list, variables and profilesets', () => {
    const text = [
      fixture,
      '  # an indented comment',
      'actions=auto_attack',
      'actions+=/mortal_strike,if=active_enemies=1&$(ms_ready)',
      '$(ms_ready)=cooldown.mortal_strike.ready',
      'actions.execute+=/execute',
      'fight_style=DungeonSlice max_time=240',
      'name="Zirr"',
      'profileset.crit+=gear_crit_rating=500',
      'raid_events+=/adds,count=3,first=30',
    ].join('\n')
    expect(checkAdvanced(text)).toEqual([])
  })

  // Each case below wrote a file in a real simc run before this check existed.
  it.each([
    ['an option after another on one line', 'max_time=10 html=/x.html', '"html" is not allowed'],
    ['a bare file path', '/probe/inc.simc', 'simc would read it as a file'],
    ['a quoted option', '"html=/x.html"', '"html" is not allowed'],
    ['a variable used as a line', '$(a)', 'simc would read it as a file'],
    ['a variable inside a key', 'ht$(x)=/x.html', '"ht$(x)" is not a valid option name'],
    ['a variable value with spaces', '$(a)="10 html=/x.html"', 'quoted text with spaces'],
    ['an option inside a profileset', 'profileset.a+=html=/x.html', '"html" is not allowed'],
    ['a file after a mid-line #', 'max_time=10 # html=/x.html', '"#" is not an option'],
    ['spaces around =', 'html = /x.html', '"html" is not an option'],
  ])('rejects %s', (_label, line, message) => {
    expect(checkAdvanced(line).join('\n')).toContain(message)
  })

  it.each([
    'json2=/x.json',
    'output=/x.txt',
    'input=/etc/passwd',
    'save=/x.simc',
    'save_gear=/x.simc',
    'armory=eu,ragnaros,zirr',
    'apikey=x',
    'local_json=/x.json',
    'reforge_plot_output_file=/x.csv',
    'spell_query_xml_output_file=/x.xml',
    'proxy=http,host,80',
    'threads=64',
    'profileset_work_threads=64',
    'log=1',
    'debug=1',
    'actions.html=/x.html',
    'HTML=/x.html',
  ])('rejects %s', (line) => {
    expect(checkAdvanced(line)).toHaveLength(1)
  })

  it('names the line and stops after five problems', () => {
    const errors = checkAdvanced(['max_time=10', ...Array(8).fill('html=/x.html')].join('\n'))
    expect(errors).toHaveLength(5)
    expect(errors[0]).toMatch(/^Line 2: /)
  })
})
