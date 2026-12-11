// Checks raw SimC input for Advanced mode (PLAN 12). An allowlist cannot cover
// custom action lists, so this is a denylist, and it follows how simc 1210-01
// reads input (each rule below was confirmed against the binary):
// - a line is split on whitespace into options; quotes group text;
// - a token without "=" is a file path, which simc includes;
// - $(name) is expanded anywhere, keys included;
// - a profileset value is itself an option.

// Options that read or write files, use the network, or are set by the server.
const denied = [
  /^(input|output|html|hosted_html|log|proxy|guild|threads|process_priority)$/,
  /^(json|xml)\d*$/,
  /^(save|debug|armory|api|http|cache_|bcp|wowhead|local_|spell_query)/,
  /(_file|_threads|_debug)$/,
]

const keyPattern = /^[A-Za-z0-9_.+-]+$/
const variablePattern = /^\$\(\w+\)$/
const MAX_ERRORS = 5

const isDenied = (key: string) =>
  key
    .toLowerCase() // simc 1210-01 is case-sensitive; this guards later builds
    .replace(/\+$/, '')
    .split('.')
    .some((part) => denied.some((pattern) => pattern.test(part)))

// Returns why one "key=value" token is not allowed, or null.
const tokenError = (token: string): string | null => {
  const eq = token.indexOf('=')
  if (eq < 1) return `"${token}" is not an option (simc would read it as a file)`
  const key = token.slice(0, eq)
  const value = token.slice(eq + 1)
  if (variablePattern.test(key)) return null
  if (!keyPattern.test(key)) return `"${key}" is not a valid option name`
  if (isDenied(key)) return `"${key}" is not allowed: it reads or writes files, uses the network, or is set by the server`
  return key.startsWith('profileset.') ? tokenError(value) : null
}

const lineErrors = (line: string, index: number): string[] =>
  line.split(/\s+/).flatMap((token) => {
    // An odd number of quotes means a quoted part held whitespace.
    if ((token.match(/"/g) ?? []).length % 2 === 1) return [`Line ${index + 1}: quoted text with spaces is not supported`]
    const error = tokenError(token.replaceAll('"', ''))
    return error ? [`Line ${index + 1}: ${error}`] : []
  })

// Returns the problems found, at most MAX_ERRORS; empty means the input may run.
export const checkAdvanced = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .flatMap((line, index) => (line === '' || line.startsWith('#') ? [] : lineErrors(line, index)))
    .slice(0, MAX_ERRORS)
