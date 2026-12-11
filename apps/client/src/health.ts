import { useQuery } from '@tanstack/react-query'
import { getHealth } from './api.ts'

export type HealthTone = 'checking' | 'ok' | 'warning' | 'down'

// The server's health as one line of text and a tone, for the footer and the header's light.
export const useHealth = (): { text: string; tone: HealthTone } => {
  const { data, isError } = useQuery({ queryKey: ['health'], queryFn: getHealth })
  if (isError) return { text: 'Server unreachable', tone: 'down' }
  if (!data) return { text: 'Checking server…', tone: 'checking' }
  if (!data.simc) return { text: 'SimC not available', tone: 'warning' }
  const text = `SimC ${data.simc.simc} · WoW ${data.simc.game} · build ${data.simc.tag}${data.mongo === 'down' ? ' · database down' : ''}`
  return { text, tone: data.status === 'ok' ? 'ok' : 'warning' }
}
