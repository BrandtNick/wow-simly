import type { ApiError, CreateJobBody, Health, Job, ParseResult } from 'shared'

const fetchJson = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(url, init)
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new Error((body as ApiError | null)?.error.message ?? `Request failed (${res.status})`)
  return body as T
}

const post = <T>(url: string, body: unknown) =>
  fetchJson<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

// Health answers 503 with a body when degraded, so the body is read either way.
export const getHealth = (): Promise<Health> => fetch('/api/health').then((res) => res.json())

export const parseSimc = (text: string) => post<ParseResult>('/api/parse', { text })

export const createJob = (body: CreateJobBody) => post<{ id: string }>('/api/jobs', body)

export const getJob = (id: string) => fetchJson<Job>(`/api/jobs/${id}`)

export const jobEventsUrl = (id: string) => `/api/jobs/${id}/events`

export const reportUrl = (id: string) => `/api/jobs/${id}/report`
