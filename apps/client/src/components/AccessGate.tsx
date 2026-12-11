import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSession, startSession } from '../api.ts'
import { Button, ErrorText, Skeleton, fieldClass } from '../ui.tsx'

// Shows the token form when the server has an ACCESS_TOKEN and this browser has no session.
export const AccessGate = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient()
  const session = useQuery({ queryKey: ['session'], queryFn: getSession })
  const [token, setToken] = useState('')
  const login = useMutation({
    mutationFn: () => startSession({ token }),
    onSuccess: () => queryClient.invalidateQueries(),
  })

  if (session.isError) return <ErrorText>{session.error.message}</ErrorText>
  if (!session.data) return <Skeleton className="mx-auto mt-16 h-48 max-w-sm" />
  if (session.data.authorized) return children

  return (
    <form
      className="mx-auto mt-16 flex max-w-sm flex-col gap-3 rounded-xl border border-border bg-surface p-6"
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
        className={fieldClass}
      />
      <Button type="submit" disabled={login.isPending}>
        {login.isPending ? 'Checking…' : 'Enter'}
      </Button>
      {login.isError && <ErrorText>{login.error.message}</ErrorText>}
    </form>
  )
}
