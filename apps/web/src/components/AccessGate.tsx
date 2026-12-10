import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSession, startSession } from '../api.ts'

// Shows the token form when the server has an ACCESS_TOKEN and this browser has no session.
export const AccessGate = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient()
  const session = useQuery({ queryKey: ['session'], queryFn: getSession })
  const [token, setToken] = useState('')
  const login = useMutation({
    mutationFn: () => startSession({ token }),
    onSuccess: () => queryClient.invalidateQueries(),
  })

  if (session.isError) return <p className="text-red-400">{session.error.message}</p>
  if (!session.data) return <p className="text-muted">Loading…</p>
  if (session.data.authorized) return children

  return (
    <form
      className="mx-auto flex max-w-sm flex-col gap-3 rounded-lg border border-border bg-surface p-6"
      onSubmit={(event) => {
        event.preventDefault()
        login.mutate()
      }}
    >
      <label htmlFor="token" className="font-semibold">
        Access token
      </label>
      <p className="text-muted">Ask your guild officer for the token. This browser remembers it.</p>
      <input
        id="token"
        type="password"
        required
        autoFocus
        value={token}
        onChange={(event) => setToken(event.target.value)}
        className="rounded-md border border-border bg-bg px-3 py-2 focus:border-accent focus:outline-none"
      />
      <button
        type="submit"
        disabled={login.isPending}
        className="rounded-md bg-accent px-4 py-2 font-semibold text-bg disabled:opacity-40"
      >
        {login.isPending ? 'Checking…' : 'Enter'}
      </button>
      {login.isError && <p className="text-red-400">{login.error.message}</p>}
    </form>
  )
}
