import { createRootRoute, createRoute, createRouter, lazyRouteComponent, Link, Outlet } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { getHealth } from './api.ts'
import { Home } from './pages/Home.tsx'
import { ThemeToggle } from './ThemeToggle.tsx'

const Footer = () => {
  const { data, isError } = useQuery({ queryKey: ['health'], queryFn: getHealth })
  if (isError) return <footer className="text-red-400">Server unreachable</footer>
  if (!data) return <footer className="text-muted">Checking server…</footer>
  return (
    <footer className={data.status === 'ok' ? 'text-muted' : 'text-amber-400'}>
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
      <header className="flex items-center justify-between">
        <Link to="/" className="text-lg font-semibold tracking-wide text-accent">
          wow-sim
        </Link>
        <ThemeToggle />
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  ),
})

const routeTree = rootRoute.addChildren([
  createRoute({ getParentRoute: () => rootRoute, path: '/', component: Home }),
  // Lazy, so the chart library loads only when a sim is opened.
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/jobs/$jobId',
    component: lazyRouteComponent(() => import('./pages/Job.tsx'), 'Job'),
  }),
])

export const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
