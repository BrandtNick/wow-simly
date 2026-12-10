// Moves to packages/shared once the server and web share more than this.
export type Health = {
  status: 'ok' | 'degraded'
  mongo: 'ok' | 'down'
  simc: { simc: string; game: string; tag: string } | null
}

// Health answers 503 with a body when degraded, so the body is read either way.
export const getHealth = (): Promise<Health> => fetch('/api/health').then((res) => res.json())
