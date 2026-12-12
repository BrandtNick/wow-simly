import { spawn } from 'node:child_process'

type RunOptions = {
  simcPath: string
  cwd: string
  args: string[]
  timeoutMs: number
  onOutput?: (text: string) => void
  signal?: AbortSignal // aborting kills simc (cancelled sims)
}

export type RunOutcome = { ok: true } | { ok: false; error: string }

const TAIL_LENGTH = 4000

// simc reports input problems on lines containing "Error". Progress lines
// contain "Error=0.19%" (the current precision), which is not one.
export const findSimcError = (output: string): string | null => {
  const errors = output
    .split(/[\r\n]+/)
    .filter((line) => /error(?!=)/i.test(line))
    .slice(-3)
  return errors.length ? errors.join('\n') : null
}

export const runSimc = ({ simcPath, cwd, args, timeoutMs, onOutput, signal }: RunOptions): Promise<RunOutcome> =>
  new Promise((resolve) => {
    if (signal?.aborted) return resolve({ ok: false, error: 'Cancelled' })
    const child = spawn(simcPath, args, { cwd })
    const kill = () => child.kill('SIGKILL')
    signal?.addEventListener('abort', kill, { once: true })
    let tail = ''
    const onData = (data: Buffer) => {
      const text = data.toString()
      tail = (tail + text).slice(-TAIL_LENGTH)
      onOutput?.(text)
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)

    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs)
    child.on('error', (error) => {
      clearTimeout(timer)
      resolve({ ok: false, error: `Could not start simc: ${error.message}` })
    })
    child.on('close', (code, exitSignal) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', kill)
      if (code === 0) return resolve({ ok: true })
      if (signal?.aborted) return resolve({ ok: false, error: 'Cancelled' })
      if (exitSignal === 'SIGKILL') return resolve({ ok: false, error: `Sim timed out after ${timeoutMs / 1000} s` })
      if (exitSignal) return resolve({ ok: false, error: `simc crashed (${exitSignal})` })
      resolve({ ok: false, error: findSimcError(tail) ?? `simc exited with code ${code}` })
    })
  })
