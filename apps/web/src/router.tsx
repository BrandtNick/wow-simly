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
  const text = isError
    ? 'Server unreachable'
    : !data
      ? 'Checking server…'
      : data.simc
        ? `SimC ${data.simc.simc} · WoW ${data.simc.game} · build ${data.simc.tag}${data.mongo === 'down' ? ' · database down' : ''}`
        : 'SimC not available'
  const healthy = data?.status === 'ok'
  return (
    <footer className="border-t border-border">
      <p className={`mx-auto max-w-6xl px-6 py-4 text-xs ${healthy || !data ? 'text-faint' : 'text-warning'}`}>{text}</p>
    </footer>
  )
}

const navClass = 'flex h-14 items-center border-b-2 border-transparent text-muted hover:text-text [&.active]:border-accent [&.active]:text-text'

const rootRoute = createRootRoute({
  component: () => (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-border bg-bg/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center gap-8 px-6">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span aria-hidden className="size-3 rotate-45 bg-accent" />
            wow-sim
          </Link>
          <nav className="flex gap-6">
            <Link to="/" className={navClass} activeOptions={{ exact: true }}>
              Sim
            </Link>
            <Link to="/history" className={navClass}>
              History
            </Link>
            <Link to="/settings" className={navClass}>
              Settings
            </Link>
          </nav>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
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
