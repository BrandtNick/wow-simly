import type {
  ApiError,
  Catalog,
  CharacterMedia,
  CreateJobBody,
  Health,
  ImportBody,
  ImportResult,
  InstanceSummary,
  ItemLevels,
  Job,
  JobSummary,
  ParseResult,
  Session,
  SessionBody,
  Settings,
} from 'shared'

const fetchJson = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(url, init)
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new Error((body as ApiError | null)?.error.message ?? `Request failed (${res.status})`)
  return body as T
}

const send = <T>(method: 'POST' | 'PUT', url: string, body: unknown) =>
  fetchJson<T>(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

const post = <T>(url: string, body: unknown) => send<T>('POST', url, body)

// Health answers 503 with a body when degraded, so the body is read either way.
export const getHealth = (): Promise<Health> => fetch('/api/health').then((res) => res.json())

export const parseSimc = (text: string) => post<ParseResult>('/api/parse', { text })

export const createJob = (body: CreateJobBody) => post<{ id: string }>('/api/jobs', body)

export const getJob = (id: string) => fetchJson<Job>(`/api/jobs/${id}`)

export const cancelJob = (id: string) => fetchJson<null>(`/api/jobs/${id}`, { method: 'DELETE' })

export const jobEventsUrl = (id: string) => `/api/jobs/${id}/events`

export const reportUrl = (id: string) => `/api/jobs/${id}/report`

export const getSession = () => fetchJson<Session>('/api/session')

export const startSession = (body: SessionBody) => post<null>('/api/session', body)

export const importCharacter = (body: ImportBody) => post<ImportResult>('/api/import', body)

export const getInstances = () => fetchJson<InstanceSummary[]>('/api/instances')

export const getSettings = () => fetchJson<Settings>('/api/settings')

export const saveSettings = (itemLevels: ItemLevels) => send<Settings>('PUT', '/api/settings', { itemLevels })

export const getCharacterMedia = (query: { region: string; realm: string; name: string }) =>
  fetchJson<CharacterMedia>(`/api/character-media?${new URLSearchParams(query)}`)

export const getJobSummaries = (ids: string[]) =>
  fetchJson<JobSummary[]>(`/api/jobs?${new URLSearchParams({ ids: ids.join(',') })}`)

export const getCatalog = () => fetchJson<Catalog>('/api/catalog')
