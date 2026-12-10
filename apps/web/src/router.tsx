import { createRootRoute, createRoute, createRouter, Link, Outlet } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { getHealth } from './api.ts'

const Footer = () => {
  const { data, isError } = useQuery({ queryKey: ['health'], queryFn: getHealth })
  if (isError) return <footer className="text-red-400">Server unreachable</footer>
  if (!data) return <footer>Checking server…</footer>
  return (
    <footer className={data.status === 'ok' ? 'text-zinc-500' : 'text-amber-400'}>
      {data.simc
        ? `SimC ${data.simc.simc} · WoW ${data.simc.game} · image ${data.simc.tag}`
        : 'SimC not available'}
      {data.mongo === 'down' && ' · database down'}
    </footer>
  )
}

const rootRoute = createRootRoute({
  component: () => (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-8 p-6 text-sm">
      <header>
        <Link to="/" className="text-lg font-semibold">
          wow-sim
        </Link>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  ),
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: () => <p>Paste your /simc export here (Phase 1).</p>,
})

export const router = createRouter({ routeTree: rootRoute.addChildren([indexRoute]) })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
