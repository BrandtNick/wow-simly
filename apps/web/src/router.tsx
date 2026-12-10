import { createRootRoute, createRoute, createRouter, lazyRouteComponent, Link, Outlet } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { getHealth } from './api.ts'
import { AccessGate } from './components/AccessGate.tsx'
import { History } from './pages/History.tsx'
import { Home } from './pages/Home.tsx'
import { Settings } from './pages/Settings.tsx'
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
        <div className="flex items-center gap-4">
          <Link to="/history" className="text-muted hover:text-text [&.active]:text-accent">
            History
          </Link>
          <Link to="/settings" className="text-muted hover:text-text [&.active]:text-accent">
            Settings
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main className="flex-1">
        <AccessGate>
          <Outlet />
        </AccessGate>
      </main>
      <Footer />
    </div>
  ),
})

const routeTree = rootRoute.addChildren([
  createRoute({ getParentRoute: () => rootRoute, path: '/', component: Home }),
  createRoute({ getParentRoute: () => rootRoute, path: '/history', component: History }),
  createRoute({ getParentRoute: () => rootRoute, path: '/settings', component: Settings }),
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
