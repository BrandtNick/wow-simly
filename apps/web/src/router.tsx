import { createRootRoute, createRoute, createRouter, lazyRouteComponent, Link, Outlet } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { getHealth } from './api.ts'
import { AccessGate } from './components/AccessGate.tsx'
import { History } from './pages/History.tsx'
import { Home } from './pages/Home.tsx'
import { Settings } from './pages/Settings.tsx'
import { Logo } from './Logo.tsx'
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
      <p className={`px-4 py-4 text-xs sm:px-6 lg:px-10 ${healthy || !data ? 'text-faint' : 'text-warning'}`}>{text}</p>
    </footer>
  )
}

const navClass = 'rounded-lg px-2 py-1.5 sm:px-3 text-muted transition-colors hover:bg-raised hover:text-text [&.active]:bg-raised [&.active]:text-text'

const rootRoute = createRootRoute({
  component: () => (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-border bg-bg/95 backdrop-blur-sm">
        <div className="flex h-16 items-center gap-3 px-4 sm:gap-8 sm:px-6 lg:px-10">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <Logo />
            <span className="hidden font-display text-xl min-[420px]:inline">Simly</span>
          </Link>
          <nav className="flex gap-0.5 sm:gap-1">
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
      <main className="w-full flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        <AccessGate>
          <Outlet />
        </AccessGate>
      </main>
      <Footer />
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: { background: 'var(--raised)', color: 'var(--text)', border: '1px solid var(--border-strong)', fontFamily: 'inherit' },
        }}
      />
    </div>
  ),
})

const routeTree = rootRoute.addChildren([
  createRoute({ getParentRoute: () => rootRoute, path: '/', component: Home }),
  createRoute({ getParentRoute: () => rootRoute, path: '/history', component: History }),
  createRoute({ getParentRoute: () => rootRoute, path: '/settings', component: Settings }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/compare',
    // a and b: the two job ids to compare.
    validateSearch: (search: Record<string, unknown>) => ({ a: String(search.a ?? ''), b: String(search.b ?? '') }),
    component: lazyRouteComponent(() => import('./pages/Compare.tsx'), 'Compare'),
  }),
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
