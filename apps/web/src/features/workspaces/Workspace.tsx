import {
  CalendarDays,
  CircleHelp,
  History as HistoryIcon,
  LayoutDashboard,
  Library,
  Link2,
  PenLine,
  Settings2,
} from 'lucide-react'
import { Calendar } from '../posts/Calendar'
import { Composer } from '../posts/Composer'
import { Posts, Results, History, Overview } from '../posts/Posts'
import { useEffect, useState } from 'react'
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router'
import type { User } from 'firebase/auth'
import { Brand } from '../../Brand'
import { Accounts } from '../accounts/Accounts'
import { api, ApiError } from '../../lib/api'
import { AccountMenu } from './AccountMenu'
import { Settings, type Workspace } from './Settings'
import { Loading } from '../../States'

export function WorkspaceApp({ user }: { user: User }) {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])
  const [workspace, setWorkspace] = useState<Workspace>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    async function load() {
      const profile = await api<{ default_workspace_id: string }>(
        user,
        'auth/bootstrap',
        signal,
        'POST',
      )
      const current = await api<Workspace>(
        user,
        'workspaces/' + profile.default_workspace_id,
        signal,
      )
      if (!signal.aborted) setWorkspace(current)
    }
    void load().catch((cause) => {
      if (signal.aborted) return
      if (cause instanceof ApiError && cause.status === 401) {
        setError('Your session is no longer valid. Sign out and sign in again.')
      } else if (cause instanceof ApiError && cause.status === 503) {
        setError(
          'The workspace service is unavailable. Please try again later.',
        )
      } else {
        setError('Unable to open your workspace. Please try again.')
      }
    })
    return () => controller.abort()
  }, [attempt, user])

  const navigation = [
    { label: 'Overview', to: '/', Icon: LayoutDashboard },
    { label: 'Posts', to: '/posts', Icon: Library },
    { label: 'Calendar', to: '/calendar', Icon: CalendarDays },
    { label: 'Accounts', to: '/accounts', Icon: Link2 },
    { label: 'History', to: '/publications', Icon: HistoryIcon },
    { label: 'Settings', to: '/settings/workspace', Icon: Settings2 },
  ]
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <header className="relative z-10 flex flex-col gap-4 border-b border-border bg-card px-4 pt-5 lg:sticky lg:top-0 lg:h-dvh lg:gap-8 lg:border-r lg:border-b-0 lg:py-7">
        <div className="flex flex-wrap items-center justify-between gap-3 pr-12 lg:px-2">
          <Brand />
          <Link to="/compose" className="button button-primary lg:hidden!">
            <PenLine size={16} />
            Compose
          </Link>
        </div>
        <Link
          to="/compose"
          className="button button-primary hidden! h-11! lg:inline-flex!"
        >
          <PenLine size={17} />
          Compose
        </Link>
        <nav
          className="flex gap-1 overflow-x-auto pb-2 lg:flex-col"
          aria-label="Workspace"
        >
          {navigation.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className="flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-3 text-sm font-medium text-neutral-foreground hover:bg-background aria-[current=page]:bg-primary-tint aria-[current=page]:text-primary"
            >
              <Icon className="hidden lg:block" size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <Link
          to="/support"
          className="mt-auto hidden items-center gap-2 px-3 text-sm text-neutral-foreground hover:text-primary lg:flex"
        >
          <CircleHelp size={18} />
          Help center
        </Link>
        <AccountMenu user={user} workspace={workspace?.name} />
      </header>
      <main className="mx-auto w-full min-w-0 max-w-6xl px-5 py-8 sm:p-10 lg:p-12">
        {error ? (
          <section className="card items-start gap-4 p-6">
            <p role="alert">{error}</p>
            <button
              className="button button-primary"
              onClick={() => {
                setError('')
                setAttempt(attempt + 1)
              }}
            >
              Retry
            </button>
          </section>
        ) : !workspace ? (
          <Loading page label="Opening your workspace…" />
        ) : (
          <Routes>
            <Route
              path="/compose"
              element={
                <Composer key="new" user={user} workspaceId={workspace.id} />
              }
            />
            <Route
              path="/compose/:postId"
              element={
                <Composer key="edit" user={user} workspaceId={workspace.id} />
              }
            />
            <Route
              path="/calendar"
              element={<Calendar user={user} workspaceId={workspace.id} />}
            />
            <Route
              path="/posts"
              element={<Posts user={user} workspaceId={workspace.id} />}
            />
            <Route
              path="/posts/:postId"
              element={<Results user={user} workspaceId={workspace.id} />}
            />
            <Route
              path="/publications"
              element={<History user={user} workspaceId={workspace.id} />}
            />
            <Route
              path="/"
              element={
                <Overview
                  user={user}
                  workspaceId={workspace.id}
                  name={workspace.name}
                />
              }
            />
            <Route
              path="/accounts"
              element={
                <Accounts
                  user={user}
                  workspaceId={workspace.id}
                  choosing={false}
                />
              }
            />
            <Route
              path="/accounts/facebook/select"
              element={
                <Accounts
                  key="select"
                  user={user}
                  workspaceId={workspace.id}
                  choosing
                />
              }
            />
            <Route
              path="/settings/workspace"
              element={
                <Settings
                  workspace={workspace}
                  user={user}
                  onSave={setWorkspace}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>
    </div>
  )
}
