import { History, Settings, Swords, type LucideIcon } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Link, useRouterState } from '@tanstack/react-router'
import { jobTypeLabels } from 'shared/options'
import { getJobSummaries } from './api.ts'
import { classColor } from './classes.ts'
import { titleCase } from './format.ts'
import { readHistory } from './history.ts'
import { Logo } from './Logo.tsx'
import { readRecent } from './recent.ts'
import { ThemeToggle } from './ThemeToggle.tsx'
import { wowIcon } from './wowhead.ts'

const tabs: { to: '/' | '/history' | '/settings'; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Sim', icon: Swords },
  { to: '/history', label: 'History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
]

// A game-menu tab: the active one gets an accent bar on the header's bottom edge.
const tabClass =
  'group relative flex h-16 items-center gap-2 px-2 text-muted transition-colors hover:text-text sm:px-3 [&.active]:text-text ' +
  'after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent after:opacity-0 after:transition-opacity [&.active]:after:opacity-100'

// The newest sim from this browser that is still queued or running.
// Checked on every page change, and every few seconds while one runs.
const useActiveSim = (pathname: string) => {
  const ids = readHistory()
    .slice(0, 5)
    .map((entry) => entry.id)
  const { data } = useQuery({
    queryKey: ['active-sim', pathname, ids],
    queryFn: () => getJobSummaries(ids),
    enabled: ids.length > 0,
    refetchInterval: (query) =>
      query.state.data?.some((job) => job.status === 'queued' || job.status === 'running') ? 4000 : false,
  })
  return data?.find((job) => job.status === 'queued' || job.status === 'running')
}

const ActiveSim = ({ pathname }: { pathname: string }) => {
  const job = useActiveSim(pathname)
  if (!job || pathname === `/jobs/${job.id}`) return null
  return (
    <Link
      to="/jobs/$jobId"
      params={{ jobId: job.id }}
      className="flex items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-sm text-text transition-colors hover:bg-accent/20"
    >
      <span aria-hidden className="relative flex size-2">
        <span className="absolute inset-0 rounded-full bg-accent motion-safe:animate-ping" />
        <span className="relative size-2 rounded-full bg-accent" />
      </span>
      <span className="hidden sm:inline">
        {job.name} · {jobTypeLabels[job.type]}
      </span>
      <span>{job.status === 'queued' ? 'queued' : 'running'}</span>
    </Link>
  )
}

// The last character simmed here, like a game's player frame: class icon and name.
const PlayerFrame = () => {
  const character = readRecent()[0]
  if (!character) return null
  return (
    <Link to="/" className="hidden items-center gap-2.5 rounded-lg py-1 pr-3 pl-1 transition-colors hover:bg-raised md:flex">
      <img
        src={wowIcon(`classicon_${character.className}`)}
        alt=""
        className="size-8 rounded-md"
        style={{ boxShadow: `0 0 0 1px var(--bg), 0 0 0 2px ${classColor(character.className)}` }}
      />
      <span className="flex flex-col leading-tight">
        <span className="font-display font-semibold" style={{ color: classColor(character.className) }}>
          {character.name}
        </span>
        {character.realm && <span className="text-xs text-faint">{titleCase(character.realm.replaceAll('-', '_'))}</span>}
      </span>
    </Link>
  )
}

export const Header = () => {
  // Re-renders on navigation, so the player frame and running sim stay current.
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  return (
    <header className="sticky top-0 z-10 bg-bg/75 backdrop-blur-md">
      <div className="flex h-16 items-center gap-3 px-4 sm:gap-8 sm:px-6 lg:px-10">
        <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <Logo />
          <span className="hidden font-display text-xl min-[420px]:inline">Simly</span>
        </Link>
        <nav className="flex">
          {tabs.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} className={tabClass} activeOptions={{ exact: to === '/' }}>
              <Icon aria-hidden className="hidden size-4 transition-colors group-hover:text-accent group-[.active]:text-accent sm:block" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 sm:gap-4">
          <ActiveSim pathname={pathname} />
          <PlayerFrame />
          <ThemeToggle />
        </div>
      </div>
      {/* The bottom edge: a hairline that brightens toward the middle in the theme's accent. */}
      <div
        aria-hidden
        className="h-px bg-[linear-gradient(to_right,var(--border),color-mix(in_oklab,var(--accent)_45%,transparent),var(--border))]"
      />
    </header>
  )
}
